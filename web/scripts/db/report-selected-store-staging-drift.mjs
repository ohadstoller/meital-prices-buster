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
const PRICE_REFRESH_REASONS = new Set([
  "missing_current_selected_store_price",
  "price_changed",
  "unit_price_changed",
]);

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const input = options.fixturePath
    ? await loadFixtureInput(options.fixturePath)
    : await loadDatabaseInput(options);
  const report = buildDriftReport(input, options);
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
    catalogRows: normalizeCatalogRows(fixture.catalogRows ?? []),
    inputRef: path.relative(REPO_ROOT, fixturePath),
    mode: "fixture",
    snapshot: {
      id: String(fixture.snapshot?.id ?? "fixture"),
      row_counts: fixture.snapshot?.row_counts ?? {},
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
    const [stagingRows, catalogRows] = await Promise.all([
      loadStagingRows(client, snapshot.id),
      loadCatalogRows(client),
    ]);
    return {
      catalogRows,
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
    throw new Error(snapshotId ? `No completed staging snapshot found for id ${snapshotId}.` : "No completed portal staging snapshot found.");
  }
  return result.rows[0];
}

async function loadStagingRows(client, snapshotId) {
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
     ORDER BY chain_key ASC, store_code ASC, item_code ASC`,
    [snapshotId],
  );
  return normalizeStagingRows(result.rows);
}

async function loadCatalogRows(client) {
  const result = await client.query(
    `WITH selected_store_prices AS (
       SELECT store_prices.*
       FROM store_prices
       JOIN stores ON stores.id = store_prices.store_id
       JOIN chains ON chains.id = stores.chain_id
       WHERE
         (chains.chain_code = '7290027600007' AND stores.external_store_id = '179')
         OR (chains.chain_code = '7290058140886' AND stores.external_store_id = '055')
     ),
     latest_prices AS (
       SELECT DISTINCT ON (store_prices.source_product_id, store_prices.store_id)
         store_prices.source_product_id,
         store_prices.canonical_product_id,
         store_prices.store_id,
         store_prices.price::float8 AS price,
         store_prices.unit_price::float8 AS unit_price,
         store_prices.price_update_date::text AS price_update_date,
         store_prices.snapshot_date::text AS snapshot_date
       FROM selected_store_prices AS store_prices
       ORDER BY
         store_prices.source_product_id,
         store_prices.store_id,
         store_prices.snapshot_date DESC,
         store_prices.imported_at DESC
     )
     SELECT
       source_products.id::text AS source_product_id,
       latest_prices.canonical_product_id::text AS canonical_product_id,
       COALESCE(source_products.raw->>'chain_key',
         CASE
           WHEN chains.chain_code = '7290027600007' THEN 'shufersal'
           WHEN chains.chain_code = '7290058140886' THEN 'rami_levy'
           ELSE lower(chains.name)
         END
       ) AS chain_key,
       chains.chain_code,
       stores.external_store_id AS store_code,
       source_products.source_item_code AS item_code,
       source_products.source_item_name AS item_name,
       source_products.normalized_name,
       source_products.manufacturer_name,
       source_products.quantity_value::float8 AS quantity_value,
       source_products.quantity_unit,
       source_products.unit_of_measure,
       source_products.barcode_kind,
       latest_prices.price,
       latest_prices.unit_price,
       latest_prices.price_update_date,
       latest_prices.snapshot_date
     FROM source_products
     JOIN chains ON chains.id = source_products.chain_id
     LEFT JOIN latest_prices ON latest_prices.source_product_id = source_products.id
     LEFT JOIN stores ON stores.id = latest_prices.store_id
     WHERE chains.chain_code IN ('7290027600007', '7290058140886')
     ORDER BY chain_key ASC, store_code ASC NULLS LAST, source_products.source_item_code ASC`,
  );
  return normalizeCatalogRows(result.rows);
}

function buildDriftReport(input, options) {
  const stagingRows = input.stagingRows;
  const catalogRows = input.catalogRows;
  const catalogBySourceKey = groupBy(catalogRows, (row) => sourceKey(row));
  const catalogByStoreKey = new Map(catalogRows.filter((row) => row.store_code).map((row) => [storeKey(row), row]));
  const stagingStoreKeys = new Set(stagingRows.map((row) => storeKey(row)));

  const rowClassifications = [];
  for (const row of stagingRows) {
    const unsupportedReason = unsupportedStagingReason(row);
    const sourceRows = catalogBySourceKey.get(sourceKey(row)) ?? [];
    const currentPriceRow = catalogByStoreKey.get(storeKey(row)) ?? null;
    const classification = {
      chain_key: row.chain_key,
      current_store_price_row: currentPriceRow ? storePriceRefreshCurrentEvidence(currentPriceRow) : null,
      item_code: row.item_code,
      item_name: row.item_name,
      imported_source_rows: sourceRows.map((sourceRow) => importedSourceEvidence(sourceRow)),
      reasons: [],
      source_row_ref: row.source_row_ref,
      staging_row: storePriceRefreshStagingEvidence(row),
      store_code: row.store_code,
    };

    if (unsupportedReason) {
      classification.reasons.push(unsupportedReason);
    } else if (sourceRows.length === 0) {
      classification.reasons.push("missing_imported_source_product");
    } else if (!currentPriceRow) {
      classification.reasons.push("missing_current_selected_store_price");
    } else {
      if (!moneyEqual(row.item_price, currentPriceRow.price)) classification.reasons.push("price_changed");
      if (!moneyEqual(row.unit_price, currentPriceRow.unit_price)) classification.reasons.push("unit_price_changed");
      if (
        row.normalized_name !== null &&
        normalizeComparableText(row.normalized_name) !== normalizeComparableText(currentPriceRow.normalized_name)
      ) {
        classification.reasons.push("normalized_name_changed");
      }
      if (row.quantity_value !== null && !nullableNumberEqual(row.quantity_value, currentPriceRow.quantity_value)) {
        classification.reasons.push("quantity_value_changed");
      }
      if (row.quantity_unit !== null && nullableText(row.quantity_unit) !== nullableText(currentPriceRow.quantity_unit)) {
        classification.reasons.push("quantity_unit_changed");
      }
      if (row.unit_of_measure !== null && nullableText(row.unit_of_measure) !== nullableText(currentPriceRow.unit_of_measure)) {
        classification.reasons.push("unit_of_measure_changed");
      }
    }

    if (classification.reasons.length > 0) rowClassifications.push(classification);
  }

  const removedCatalogRows = catalogRows
    .filter((row) => row.store_code && row.price !== null && !stagingStoreKeys.has(storeKey(row)))
    .map((row) => ({
      canonical_product_id: row.canonical_product_id,
      chain_key: row.chain_key,
      item_code: row.item_code,
      item_name: row.item_name,
      price: row.price,
      price_update_date: row.price_update_date,
      source_product_id: row.source_product_id,
      snapshot_date: row.snapshot_date,
      store_code: row.store_code,
      unit_price: row.unit_price,
    }));

  const reasonCounts = {};
  for (const row of rowClassifications) {
    for (const reason of row.reasons) {
      reasonCounts[reason] = (reasonCounts[reason] ?? 0) + 1;
    }
  }
  const expansionCandidateSummary = buildExpansionCandidateSummary(stagingRows, catalogBySourceKey);
  const storePriceRefreshRows = buildStorePriceRefreshRows(rowClassifications);

  return {
    artifactKind: "selected_store_staging_drift_report",
    artifactVersion: "1.0",
    status: "blocked_review_only_selected_store_staging_drift",
    generatedAt: new Date().toISOString(),
    mode: input.mode,
    inputRefs: {
      inputRef: input.inputRef,
      snapshotId: input.snapshot.id,
      snapshotDate: input.snapshot.snapshot_date,
      source: input.snapshot.source,
      requestedSnapshotId: options.snapshotId,
    },
    counts: {
      catalogCurrentPriceRows: catalogRows.filter((row) => row.store_code && row.price !== null).length,
      catalogSourceRows: new Set(catalogRows.map((row) => sourceKey(row))).size,
      driftRows: rowClassifications.length,
      importedCurrentPriceRowsMissingFromStaging: removedCatalogRows.length,
      stagingRows: stagingRows.length,
      stagingRowsWithImportedSource: stagingRows.filter((row) => catalogBySourceKey.has(sourceKey(row))).length,
      stagingRowsWithCurrentStorePrice: stagingRows.filter((row) => catalogByStoreKey.has(storeKey(row))).length,
    },
    reasonCounts,
    expansionCandidateSummary,
    reviewQueues: {
      sourceExpansionCandidates: expansionCandidateSummary.candidates,
      staleCurrentPriceRows: removedCatalogRows,
      storePriceRefreshRows,
    },
    samples: {
      expansionCandidates: expansionCandidateSummary.candidates.slice(0, SAMPLE_LIMIT),
      driftRows: rowClassifications.slice(0, SAMPLE_LIMIT),
      importedCurrentPriceRowsMissingFromStaging: removedCatalogRows.slice(0, SAMPLE_LIMIT),
    },
    candidateSemantics: {
      missingImportedSourceProduct: "review_only_possible_source_expansion_input",
      missingCurrentSelectedStorePrice: "review_only_possible_store_price_refresh_input",
      priceChanged: "review_only_possible_store_price_refresh_input",
      metadataChanged: "review_only_source_review_required_before_truth_update",
      removedCurrentPrice: "review_only_possible_catalog_retirement_or_stale_price_input",
    },
    capabilityFlags: {
      aliasActivationAllowed: false,
      canonicalWritesAllowed: false,
      fuzzyMatchingAllowed: false,
      liveProofPromoted: false,
      productAliasesWritten: false,
      sourceProductsWritten: false,
      sourceTruthWritesAllowed: false,
      storePricesWritten: false,
    },
    blockers: [
      "read_only_drift_report_not_an_import",
      "source_review_required_before_truth_updates",
      "separate_import_evaluator_slice_required_before_db_writes",
      "alias_activation_not_allowed_by_this_report",
      "fuzzy_matching_not_enabled",
      "live_proof_not_promoted",
    ],
  };
}

function buildStorePriceRefreshRows(rowClassifications) {
  return rowClassifications
    .filter((row) => row.reasons.some((reason) => PRICE_REFRESH_REASONS.has(reason)))
    .map((row) => ({
      chain_key: row.chain_key,
      current_store_price_row: row.current_store_price_row,
      item_code: row.item_code,
      item_name: row.item_name,
      imported_source_rows: row.imported_source_rows,
      reasons: row.reasons.filter((reason) => PRICE_REFRESH_REASONS.has(reason)),
      source_row_ref: row.source_row_ref,
      staging_row: row.staging_row,
      store_code: row.store_code,
    }));
}

function storePriceRefreshStagingEvidence(row) {
  return {
    item_name: row.item_name,
    item_price: row.item_price,
    normalized_name: row.normalized_name,
    price_update_date: row.price_update_date,
    quantity_unit: row.quantity_unit,
    quantity_value: row.quantity_value,
    source_row_ref: row.source_row_ref,
    unit_of_measure: row.unit_of_measure,
    unit_price: row.unit_price,
  };
}

function storePriceRefreshCurrentEvidence(row) {
  return {
    canonical_product_id: row.canonical_product_id,
    item_name: row.item_name,
    normalized_name: row.normalized_name,
    price: row.price,
    price_update_date: row.price_update_date,
    quantity_unit: row.quantity_unit,
    quantity_value: row.quantity_value,
    snapshot_date: row.snapshot_date,
    source_product_id: row.source_product_id,
    unit_of_measure: row.unit_of_measure,
    unit_price: row.unit_price,
  };
}

function importedSourceEvidence(row) {
  return {
    barcode_kind: row.barcode_kind,
    canonical_product_id: row.canonical_product_id,
    item_name: row.item_name,
    normalized_name: row.normalized_name,
    quantity_unit: row.quantity_unit,
    quantity_value: row.quantity_value,
    source_product_id: row.source_product_id,
    unit_of_measure: row.unit_of_measure,
  };
}

function buildExpansionCandidateSummary(stagingRows, catalogBySourceKey) {
  const missingSupportedRows = stagingRows.filter(
    (row) => !unsupportedStagingReason(row) && !catalogBySourceKey.has(sourceKey(row)),
  );
  const rowsByCode = groupBy(missingSupportedRows, (row) => row.item_code);
  const candidates = [];
  let oneStoreMissingRows = 0;

  for (const [itemCode, rows] of [...rowsByCode.entries()].sort(([left], [right]) => left.localeCompare(right))) {
    const rowsByProofStore = new Map(rows.map((row) => [proofStoreKey(row), row]));
    const selectedRows = SELECTED_PROOF_STORES.map((store) =>
      rowsByProofStore.get(proofStoreKey(store)),
    );

    if (selectedRows.some((row) => !row)) {
      oneStoreMissingRows += rows.length;
      continue;
    }

    const sourceRows = selectedRows.map((row) => ({
      chain_key: row.chain_key,
      item_name: row.item_name,
      item_price: row.item_price,
      price_update_date: row.price_update_date,
      quantity_unit: row.quantity_unit,
      quantity_value: row.quantity_value,
      source_row_ref: row.source_row_ref,
      store_code: row.store_code,
    }));
    const identityRisks = candidateIdentityRisks(selectedRows);
    candidates.push({
      item_code: itemCode,
      status:
        identityRisks.length === 0
          ? "review_only_two_store_global_candidate"
          : "review_only_two_store_global_candidate_with_identity_risks",
      identity_risks: identityRisks,
      source_rows: sourceRows,
    });
  }

  const identityRiskCounts = {};
  for (const candidate of candidates) {
    for (const risk of candidate.identity_risks) {
      identityRiskCounts[risk] = (identityRiskCounts[risk] ?? 0) + 1;
    }
  }

  return {
    candidates,
    counts: {
      oneStoreMissingSupportedRows: oneStoreMissingRows,
      twoStoreMissingGlobalCandidates: candidates.length,
      twoStoreMissingGlobalCandidatesWithIdentityRisks: candidates.filter(
        (candidate) => candidate.identity_risks.length > 0,
      ).length,
      twoStoreMissingGlobalCandidatesWithoutIdentityRisks: candidates.filter(
        (candidate) => candidate.identity_risks.length === 0,
      ).length,
    },
    identityRiskCounts,
    semantics:
      "Two-store missing global candidates are review-only inputs for a later controlled import/evaluator slice.",
  };
}

function candidateIdentityRisks(rows) {
  const risks = [];
  if (uniqueNonNull(rows.map((row) => normalizeComparableText(row.normalized_name))).length > 1) {
    risks.push("normalized_name_disagreement");
  }
  if (uniqueNonNull(rows.map((row) => nullableText(row.quantity_unit))).length > 1) {
    risks.push("quantity_unit_disagreement");
  }
  if (uniqueNonNull(rows.map((row) => row.quantity_value)).length > 1) {
    risks.push("quantity_value_disagreement");
  }
  return risks;
}

function normalizeStagingRows(rows) {
  return rows.map((row) => {
    const raw = isRecord(row.raw) ? row.raw : {};
    const codeClassification = isRecord(row.code_classification)
      ? row.code_classification
      : isRecord(raw.code_classification)
        ? raw.code_classification
        : {};
    return {
      chain_code: nullableString(row.chain_code),
      chain_key: stringField(row.chain_key, "chain_key"),
      code_classification: {
        barcodeKind: nullableString(codeClassification.barcodeKind),
        isWeighted: codeClassification.isWeighted === true,
      },
      item_code: stringField(row.item_code, "item_code"),
      item_name: stringField(row.item_name, "item_name"),
      item_price: nullableNumber(row.item_price),
      manufacturer_name: nullableString(row.manufacturer_name),
      normalized_name: nullableString(row.normalized_name) ?? nullableString(raw.normalized_name),
      price_update_date: nullableString(row.price_update_date),
      quantity_unit: nullableString(row.quantity_unit),
      quantity_value: nullableNumber(row.quantity_value),
      source_file: nullableString(row.source_file),
      source_row_ref:
        nullableString(row.source_row_ref) ??
        `${nullableString(row.source_file) ?? "unknown_source_file"}#ItemCode=${stringField(row.item_code, "item_code")}`,
      store_code: nullableString(row.store_code),
      unit_of_measure: nullableString(row.unit_of_measure) ?? nullableString(raw.unit_of_measure),
      unit_price: nullableNumber(row.unit_price),
    };
  });
}

function normalizeCatalogRows(rows) {
  return rows.map((row) => ({
    barcode_kind: nullableString(row.barcode_kind),
    canonical_product_id: nullableString(row.canonical_product_id),
    chain_code: nullableString(row.chain_code),
    chain_key: stringField(row.chain_key, "chain_key"),
    item_code: stringField(row.item_code, "item_code"),
    item_name: stringField(row.item_name, "item_name"),
    manufacturer_name: nullableString(row.manufacturer_name),
    normalized_name: nullableString(row.normalized_name),
    price: nullableNumber(row.price),
    price_update_date: nullableString(row.price_update_date),
    quantity_unit: nullableString(row.quantity_unit),
    quantity_value: nullableNumber(row.quantity_value),
    snapshot_date: nullableString(row.snapshot_date),
    source_product_id: nullableString(row.source_product_id),
    store_code: nullableString(row.store_code),
    unit_of_measure: nullableString(row.unit_of_measure),
    unit_price: nullableNumber(row.unit_price),
  }));
}

function unsupportedStagingReason(row) {
  const kind = row.code_classification.barcodeKind;
  if (kind !== "global_ean13" && kind !== "global_upca") {
    return `unsupported_barcode_kind:${kind ?? "missing"}`;
  }
  if (row.code_classification.isWeighted) return "weighted_internal_code";
  if (row.item_price === null) return "missing_item_price";
  return null;
}

function groupBy(rows, keyFn) {
  const grouped = new Map();
  for (const row of rows) {
    const key = keyFn(row);
    const bucket = grouped.get(key) ?? [];
    bucket.push(row);
    grouped.set(key, bucket);
  }
  return grouped;
}

function sourceKey(row) {
  return `${row.chain_key}:${row.item_code}`;
}

function storeKey(row) {
  return `${row.chain_key}:${row.store_code ?? "missing_store"}:${row.item_code}`;
}

function proofStoreKey(row) {
  return `${row.chain_key}:${row.store_code ?? "missing_store"}`;
}

function moneyEqual(left, right) {
  if (left === null && right === null) return true;
  if (left === null || right === null) return false;
  return Math.round(left * 100) === Math.round(right * 100);
}

function nullableNumberEqual(left, right) {
  if (left === null && right === null) return true;
  if (left === null || right === null) return false;
  return Math.abs(left - right) < 0.0001;
}

function nullableText(value) {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : null;
}

function normalizeComparableText(value) {
  return nullableText(value)?.replace(/\s+/gu, " ") ?? null;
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

function uniqueNonNull(values) {
  return [...new Set(values.filter((value) => value !== null && value !== undefined && value !== ""))];
}

function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function databaseUrl() {
  const url = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      "Set TEST_DATABASE_URL or DATABASE_URL before running selected-store staging drift report in DB mode.",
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
  console.log(`Usage: pnpm --dir web db:report:selected-store-staging-drift -- [options]

Options:
  --snapshot-id ID       Completed staging import snapshot to inspect. Defaults to latest portal snapshot.
  --fixture PATH         Run against a fixture with stagingRows/catalogRows instead of Postgres.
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
  buildDriftReport,
};
