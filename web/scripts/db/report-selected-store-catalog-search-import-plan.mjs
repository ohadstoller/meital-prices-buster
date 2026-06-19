#!/usr/bin/env node

import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const { Client } = pg;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WEB_ROOT = path.resolve(__dirname, "../..");
const REPO_ROOT = path.resolve(WEB_ROOT, "..");
const SAMPLE_LIMIT = 25;
const SELECTED_PROOF_STORES = [
  { chain_key: "shufersal", store_code: "179" },
  { chain_key: "rami_levy", store_code: "055" },
];
const SEARCHABLE_CODE_KINDS = new Set(["global_ean13", "global_upca", "chain_private"]);
const GLOBAL_CODE_KINDS = new Set(["global_ean13", "global_upca"]);

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const input = options.fixturePath
    ? await loadFixtureInput(options.fixturePath)
    : await loadDatabaseInput(options);
  const report = buildCatalogSearchPlanReport(input);
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
}

function parseArgs(argv) {
  const options = {
    fixturePath: null,
    format: "json",
    snapshotId: null,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--") continue;

    if (arg === "--fixture") {
      options.fixturePath = path.resolve(requireNextArg(argv, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--snapshot-id") {
      options.snapshotId = requireNextArg(argv, index, arg);
      index += 1;
      continue;
    }

    if (arg === "--format=json") {
      options.format = "json";
      continue;
    }

    if (arg === "--format") {
      const value = requireNextArg(argv, index, arg);
      if (value !== "json") throw new Error(`Unsupported --format value: ${value}`);
      options.format = value;
      index += 1;
      continue;
    }

    if (arg === "--help" || arg === "-h") {
      printHelp();
      process.exit(0);
    }

    throw new Error(`Unsupported argument: ${arg}`);
  }

  return options;
}

function requireNextArg(argv, index, flag) {
  const value = argv[index + 1];
  if (!value || value.startsWith("--")) {
    throw new Error(`Missing value for ${flag}`);
  }
  return value;
}

async function loadFixtureInput(fixturePath) {
  const fixture = JSON.parse(await readFile(fixturePath, "utf8"));
  return {
    inputRef: path.relative(REPO_ROOT, fixturePath),
    mode: "fixture",
    snapshot: {
      id: String(fixture.snapshot?.id ?? "fixture"),
      snapshot_date: nullableString(fixture.snapshot?.snapshot_date),
      source: nullableString(fixture.snapshot?.source) ?? "fixture",
    },
    stagingRows: normalizeStagingRows(fixture.stagingRows ?? []),
  };
}

async function loadDatabaseInput(options) {
  const client = createClient();
  await client.connect();
  try {
    await client.query("SET statement_timeout = '2min'");
    const snapshot = await loadSnapshot(client, options.snapshotId);
    const stagingRows = await loadStagingRows(client, snapshot.id);
    return {
      inputRef: "postgres_staging_price_rows",
      mode: "postgres",
      snapshot,
      stagingRows,
    };
  } finally {
    await client.end();
  }
}

async function loadSnapshot(client, snapshotId) {
  const result = snapshotId
    ? await client.query(
        `SELECT id::text, source, snapshot_date::text, row_counts
         FROM import_snapshots
         WHERE id = $1 AND status = 'completed'`,
        [snapshotId],
      )
    : await client.query(
        `SELECT id::text, source, snapshot_date::text, row_counts
         FROM import_snapshots
         WHERE source = 'portal'
           AND status = 'completed'
           AND COALESCE((row_counts->>'staging_rows')::int, 0) > 0
         ORDER BY id DESC
         LIMIT 1`,
      );

  if (result.rows.length !== 1) {
    throw new Error(
      snapshotId
        ? `No completed staging snapshot found for id ${snapshotId}.`
        : "No completed portal staging snapshot found.",
    );
  }
  return result.rows[0];
}

async function loadStagingRows(client, snapshotId) {
  const selectedConditions = SELECTED_PROOF_STORES.map(
    (_, index) => `(chain_key = $${index * 2 + 2} AND store_code = $${index * 2 + 3})`,
  ).join(" OR ");
  const values = [
    snapshotId,
    ...SELECTED_PROOF_STORES.flatMap((store) => [store.chain_key, store.store_code]),
  ];
  const result = await client.query(
    `SELECT
       chain_key,
       chain_code,
       store_code,
       item_code,
       item_name,
       manufacturer_name,
       item_price::float8 AS item_price,
       unit_price::float8 AS unit_price,
       quantity_value::float8 AS quantity_value,
       quantity_unit,
       price_update_date::text AS price_update_date,
       source_file,
       raw,
       raw->>'normalized_name' AS normalized_name,
       raw->>'unit_of_measure' AS unit_of_measure
     FROM staging_price_rows
     WHERE import_snapshot_id = $1
       AND (${selectedConditions})
     ORDER BY chain_key ASC, store_code ASC, item_code ASC`,
    values,
  );
  return normalizeStagingRows(result.rows);
}

function buildCatalogSearchPlanReport(input) {
  const stagingRows = input.stagingRows;
  const byItemCode = groupBy(stagingRows, (row) => row.item_code || "__missing_code__");
  const duplicateStoreKeys = new Set(
    [...groupBy(stagingRows, (row) => `${row.chain_key}:${row.store_code}:${row.item_code}`).entries()]
      .filter(([, rows]) => rows.length > 1)
      .map(([key]) => key),
  );
  const rowPlans = [];
  const groupedGlobalCandidates = [];
  const ambiguousGlobalGroups = [];

  for (const [itemCode, rows] of byItemCode.entries()) {
    if (itemCode === "__missing_code__") {
      rowPlans.push(...rows.map((row) => rowPlan(row, "blocked_unsupported_source_code", ["missing_item_code"])));
      continue;
    }

    const supportedRows = rows.filter(isSearchableRow);
    const unsupportedRows = rows.filter((row) => !isSearchableRow(row));
    rowPlans.push(
      ...unsupportedRows.map((row) =>
        rowPlan(row, "blocked_unsupported_source_code", unsupportedReasons(row)),
      ),
    );

    if (supportedRows.length === 0) continue;

    const kind = supportedRows[0].code_classification.barcodeKind;
    const isGlobalGroup = GLOBAL_CODE_KINDS.has(kind);
    const chainCount = new Set(supportedRows.map((row) => row.chain_key)).size;

    if (isGlobalGroup && chainCount >= 2) {
      const conflicts = identityConflicts(supportedRows);
      if (conflicts.length === 0) {
        groupedGlobalCandidates.push(groupSample(itemCode, supportedRows, []));
        rowPlans.push(
          ...supportedRows.map((row) =>
            rowPlan(row, "grouped_global_canonical_candidate", []),
          ),
        );
      } else {
        ambiguousGlobalGroups.push(groupSample(itemCode, supportedRows, conflicts));
        rowPlans.push(
          ...supportedRows.map((row) =>
            rowPlan(row, "blocked_ambiguous_global_group", conflicts),
          ),
        );
      }
      continue;
    }

    rowPlans.push(
      ...supportedRows.map((row) =>
        rowPlan(row, "single_source_searchable_candidate", []),
      ),
    );
  }

  const dispositionCounts = countBy(rowPlans, (row) => row.disposition);
  const unsupportedRows = rowPlans.filter((row) => row.disposition === "blocked_unsupported_source_code");
  const singleSourceRows = rowPlans.filter(
    (row) => row.disposition === "single_source_searchable_candidate",
  );
  const groupedRows = rowPlans.filter(
    (row) => row.disposition === "grouped_global_canonical_candidate",
  );
  const ambiguousRows = rowPlans.filter((row) => row.disposition === "blocked_ambiguous_global_group");

  return {
    artifactKind: "selected_store_catalog_search_import_plan_report",
    artifactVersion: "1.0",
    status: "dry_run_review_required",
    generatedAt: new Date().toISOString(),
    mode: input.mode,
    inputRef: input.inputRef,
    snapshot: input.snapshot,
    policy: {
      active_aliases_enabled: false,
      customer_facing_cheaper_evidence_requires_strictly_cheaper_price: true,
      fuzzy_matching_enabled: false,
      no_manual_receipt_codes_as_truth: true,
      searchable_catalog_import_only: true,
    },
    counts: {
      ambiguousGlobalCodeGroups: ambiguousGlobalGroups.length,
      duplicateStoreRows: duplicateStoreKeys.size,
      groupedGlobalCodeCandidates: groupedGlobalCandidates.length,
      groupedGlobalSourceRows: groupedRows.length,
      searchableSourceRows: groupedRows.length + singleSourceRows.length,
      singleSourceSearchableRows: singleSourceRows.length,
      stagingRows: stagingRows.length,
      unsupportedRows: unsupportedRows.length,
    },
    dispositionCounts,
    codeKindCounts: countBy(stagingRows, (row) => row.code_classification.barcodeKind ?? "unknown"),
    capabilityFlags: {
      activeAliasesWritten: false,
      aliasActivationAllowed: false,
      canonicalProductsWritten: false,
      fuzzyMatchingAllowed: false,
      liveProofPromoted: false,
      sourceProductsWritten: false,
      storePricesWritten: false,
    },
    blockerSemantics: [
      "dry_run_review_required_before_db_writes",
      "active_aliases_remain_disabled",
      "runtime_fuzzy_matching_remains_disabled",
      "customer_facing_findings_require_strictly_cheaper_price",
    ],
    samples: {
      groupedGlobalCandidates: groupedGlobalCandidates.slice(0, SAMPLE_LIMIT),
      singleSourceSearchableRows: singleSourceRows.slice(0, SAMPLE_LIMIT),
      blockedRows: [...ambiguousRows, ...unsupportedRows].slice(0, SAMPLE_LIMIT),
    },
  };
}

function normalizeStagingRows(rows) {
  return rows.map((row, index) => {
    const raw = isRecord(row.raw) ? row.raw : {};
    const codeClassification = isRecord(row.code_classification)
      ? row.code_classification
      : isRecord(raw.code_classification)
        ? raw.code_classification
        : {};
    const normalizedName = nullableString(row.normalized_name) ?? nullableString(raw.normalized_name);
    return {
      chain_code: nullableString(row.chain_code),
      chain_key: stringField(row.chain_key, `stagingRows[${index}].chain_key`),
      code_classification: {
        barcodeKind: nullableString(codeClassification.barcodeKind) ?? "unknown",
        isGlobalBarcode: codeClassification.isGlobalBarcode === true,
        isWeighted: codeClassification.isWeighted === true,
      },
      item_code: nullableString(row.item_code) ?? "",
      item_name: stringField(row.item_name, `stagingRows[${index}].item_name`),
      item_price: nullableNumber(row.item_price),
      manufacturer_name: nullableString(row.manufacturer_name),
      normalized_name: normalizedName ?? normalizeText(row.item_name),
      price_update_date: nullableString(row.price_update_date),
      quantity_unit: nullableString(row.quantity_unit),
      quantity_value: nullableNumber(row.quantity_value),
      source_file: nullableString(row.source_file),
      source_row_ref: `${row.chain_key ?? "unknown"}:${row.store_code ?? "unknown"}:${row.item_code ?? index}`,
      store_code: stringField(row.store_code, `stagingRows[${index}].store_code`),
      unit_of_measure: nullableString(row.unit_of_measure) ?? nullableString(raw.unit_of_measure),
      unit_price: nullableNumber(row.unit_price),
    };
  });
}

function isSearchableRow(row) {
  const kind = row.code_classification.barcodeKind;
  return Boolean(
    row.item_code &&
      SEARCHABLE_CODE_KINDS.has(kind) &&
      row.code_classification.isWeighted !== true,
  );
}

function unsupportedReasons(row) {
  const reasons = [];
  if (!row.item_code) reasons.push("missing_item_code");
  const kind = row.code_classification.barcodeKind;
  if (!SEARCHABLE_CODE_KINDS.has(kind)) reasons.push(`unsupported_barcode_kind:${kind}`);
  if (row.code_classification.isWeighted) reasons.push("weighted_internal_code");
  return reasons.length > 0 ? reasons : ["unsupported_source_row"];
}

function identityConflicts(rows) {
  const conflicts = [];
  if (uniqueNonNull(rows.map((row) => numericKey(row.quantity_value))).length > 1) {
    conflicts.push("quantity_value_disagreement");
  }
  if (uniqueNonNull(rows.map((row) => normalizeQuantityUnit(row.quantity_unit))).length > 1) {
    conflicts.push("quantity_unit_disagreement");
  }
  return conflicts;
}

function groupSample(itemCode, rows, conflicts) {
  return {
    item_code: itemCode,
    identity_conflicts: conflicts,
    identity_warnings: identityWarnings(rows),
    source_rows: rows.map(sourceRowSample),
  };
}

function identityWarnings(rows) {
  const warnings = [];
  if (uniqueNonNull(rows.map((row) => normalizeText(row.normalized_name))).length > 1) {
    warnings.push("normalized_name_disagreement_report_only");
  }
  return warnings;
}

function rowPlan(row, disposition, blockers) {
  return {
    blockers,
    chain_key: row.chain_key,
    disposition,
    item_code: row.item_code,
    item_name: row.item_name,
    price_update_date: row.price_update_date,
    quantity_unit: row.quantity_unit,
    quantity_value: row.quantity_value,
    source_row_ref: row.source_row_ref,
    store_code: row.store_code,
  };
}

function sourceRowSample(row) {
  return {
    chain_key: row.chain_key,
    item_name: row.item_name,
    price_update_date: row.price_update_date,
    quantity_unit: row.quantity_unit,
    quantity_value: row.quantity_value,
    store_code: row.store_code,
  };
}

function groupBy(values, keyFn) {
  const groups = new Map();
  for (const value of values) {
    const key = keyFn(value);
    const group = groups.get(key) ?? [];
    group.push(value);
    groups.set(key, group);
  }
  return groups;
}

function countBy(values, keyFn) {
  return values.reduce((counts, value) => {
    const key = keyFn(value);
    counts[key] = (counts[key] ?? 0) + 1;
    return counts;
  }, {});
}

function normalizeText(value) {
  return nullableString(value)?.replace(/\s+/gu, " ").trim() ?? null;
}

function normalizeQuantityUnit(value) {
  const normalized = normalizeText(value);
  if (!normalized) return null;
  const compact = normalized.replace(/["׳']/gu, "");
  if (["גרם", "גרמים", "ג", "גר"].includes(compact)) return "גרם";
  if (["קילוגרם", "קילוגרמים", "קג", "ק\"ג"].includes(compact)) return "קילוגרם";
  if (["מיליליטר", "מיליליטרים", "מל", "מ\"ל"].includes(compact)) return "מיליליטר";
  if (["ליטר", "ליטרים"].includes(compact)) return "ליטר";
  if (["יחידה", "יחידות"].includes(compact)) return "יחידה";
  return compact;
}

function numericKey(value) {
  if (value === null || value === undefined) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed.toFixed(3) : null;
}

function uniqueNonNull(values) {
  return [...new Set(values.filter((value) => value !== null && value !== undefined && value !== ""))];
}

function stringField(value, fieldName) {
  if (typeof value !== "string" || value.length === 0) {
    throw new Error(`Missing required string field ${fieldName}.`);
  }
  return value;
}

function nullableString(value) {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function nullableNumber(value) {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function databaseUrl() {
  const url = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      "Set TEST_DATABASE_URL or DATABASE_URL before running selected-store catalog search import plan.",
    );
  }
  return url;
}

function pgSslConfig() {
  const sslMode = process.env.PGSSLMODE;
  const insecure = process.env.DATABASE_SSL_INSECURE === "true";
  const sslRequested =
    insecure ||
    process.env.DATABASE_SSL === "true" ||
    sslMode === "require" ||
    sslMode === "verify-ca" ||
    sslMode === "verify-full";

  if (!sslRequested) return undefined;

  const ca = process.env.DATABASE_SSL_CA?.replace(/\\n/gu, "\n");
  return {
    ...(ca ? { ca } : {}),
    rejectUnauthorized: !insecure,
  };
}

function createClient() {
  return new Client({
    connectionString: databaseUrl(),
    ssl: pgSslConfig(),
  });
}

function printHelp() {
  console.log(`Usage: pnpm --dir web db:report:selected-store-catalog-search-import-plan -- [options]

Options:
  --snapshot-id ID       Completed staging import snapshot to inspect. Defaults to latest portal snapshot.
  --fixture PATH         Run against a fixture with stagingRows instead of Postgres.
  --format json          Output JSON. This is the only supported format.
`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  });
}

export const __testExports = {
  buildCatalogSearchPlanReport,
};
