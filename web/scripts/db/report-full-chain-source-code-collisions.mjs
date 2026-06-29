#!/usr/bin/env node

import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const { Client } = pg;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WEB_ROOT = path.resolve(__dirname, "../..");
const REPO_ROOT = path.resolve(WEB_ROOT, "..");

const CHAIN_CONFIGS = {
  osher_ad: {
    chainCode: "7290103152017",
    chainKey: "osher_ad",
    hebrewName: "אושר עד",
  },
  mahsani_hashuk: {
    chainCode: "7290661400001",
    chainKey: "mahsani_hashuk",
    hebrewName: "מחסני השוק",
  },
  rami_levy: {
    chainCode: "7290058140886",
    chainKey: "rami_levy",
    hebrewName: "רמי לוי",
  },
  tiv_taam: {
    chainCode: "7290873255550",
    chainKey: "tiv_taam",
    hebrewName: "טיב טעם",
  },
  victory: {
    chainCode: "7290696200003",
    chainKey: "victory",
    hebrewName: "ויקטורי",
  },
  yohananof: {
    chainCode: "7290803800003",
    chainKey: "yohananof",
    hebrewName: "יוחננוף",
  },
  zol_vebegadol: {
    chainCode: "7290058173198",
    chainKey: "zol_vebegadol",
    hebrewName: "זול ובגדול",
  },
};

const ACCEPTED_GLOBAL_KINDS = new Set(["global_ean13", "global_upca"]);
const BLOCKED_UNSUPPORTED_KINDS = new Set(["invalid", "unknown"]);
const ALLOWED_LOCAL_COLLISION_REPORT_DATABASES = new Set([
  "meital_combined_catalog_local_20260625",
  "meital_combined_osher_ad_local_20260627",
  "meital_combined_top10_local_20260629",
  "meital_combined_tiv_taam_local_20260628",
  "meital_osher_ad_catalog_local_20260627",
  "meital_prices_buster_test",
]);
const SUMMARY_SAMPLE_LIMIT = 25;
const STRUCTURED_CANONICAL_CONFLICT_FIELDS = new Set([
  "quantity_value",
  "quantity_unit",
  "pack_count",
]);
const CANONICAL_ADVISORY_FIELDS = [
  "normalized_name",
  "manufacturer_name",
  "quantity_value",
  "quantity_unit",
  "pack_count",
];
const DISALLOWED_DATABASE_URL_PARAMS = new Set([
  "host",
  "hostaddr",
  "port",
  "service",
  "ssl",
  "sslcert",
  "sslkey",
  "sslmode",
  "sslrootcert",
]);

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const chainConfig = CHAIN_CONFIGS[options.chainKey];
  const rows = options.stagingImportSnapshotId
    ? await loadStagedRowsFromDatabase(options.databaseUrl, chainConfig, options.stagingImportSnapshotId)
    : await loadFixtureRows(options.fixturePath, options.chainKey);
  const existingCanonical = options.databaseUrl
    ? await loadExistingCanonicalFromDatabase(options.databaseUrl, rows)
    : await loadExistingCanonical(options.existingCanonicalFixturePath);
  const report = buildCollisionReport({
    chainConfig,
    existingCanonical,
    inputRef: options.stagingImportSnapshotId
      ? `local_postgres_import_snapshot:${options.stagingImportSnapshotId}`
      : options.fixturePath,
    reportDetail: options.reportDetail,
    rows,
  });
  console.log(JSON.stringify(report, null, 2));
}

function parseArgs(args) {
  const options = {
    databaseUrl: null,
    chainKey: null,
    existingCanonicalFixturePath: null,
    fixturePath: null,
    reportDetail: "full",
    stagingImportSnapshotId: null,
  };

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--") continue;

    if (arg === "--chain") {
      const value = requireNextArg(args, index, arg);
      assert(CHAIN_CONFIGS[value], `Unsupported --chain value: ${value}`);
      options.chainKey = value;
      index += 1;
      continue;
    }

    if (arg === "--fixture") {
      options.fixturePath = path.resolve(requireNextArg(args, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--existing-canonical-fixture") {
      options.existingCanonicalFixturePath = path.resolve(requireNextArg(args, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--database-url") {
      options.databaseUrl = requireNextArg(args, index, arg);
      index += 1;
      continue;
    }

    if (arg === "--staging-import-snapshot-id") {
      const value = requireNextArg(args, index, arg);
      assert(/^[0-9]+$/u.test(value), `Unsupported --staging-import-snapshot-id value: ${value}`);
      options.stagingImportSnapshotId = value;
      index += 1;
      continue;
    }

    if (arg === "--report-detail") {
      const value = requireNextArg(args, index, arg);
      assert(value === "summary" || value === "full", `Unsupported --report-detail value: ${value}`);
      options.reportDetail = value;
      index += 1;
      continue;
    }

    if (arg === "--help" || arg === "-h") {
      printHelp();
      process.exit(0);
    }

    throw new Error(`Unsupported argument: ${arg}`);
  }

  assert(options.chainKey, "Provide --chain.");
  assert(
    Boolean(options.fixturePath) !== Boolean(options.stagingImportSnapshotId),
    "Provide exactly one of --fixture or --staging-import-snapshot-id.",
  );
  if (options.stagingImportSnapshotId && !options.databaseUrl) {
    throw new Error("--staging-import-snapshot-id requires --database-url.");
  }
  if (options.databaseUrl) {
    assertAllowedLocalCollisionReportDatabase(options.databaseUrl);
  }
  return options;
}

function requireNextArg(args, index, flag) {
  const value = args[index + 1];
  if (!value || value.startsWith("--")) {
    throw new Error(`${flag} requires a value.`);
  }
  return value;
}

async function loadFixtureRows(filePath, chainKey) {
  const fixture = JSON.parse(await readFile(filePath, "utf8"));
  const rows = Array.isArray(fixture?.stagingRows)
    ? fixture.stagingRows
    : Array.isArray(fixture?.staging_rows)
      ? fixture.staging_rows
      : [];
  if (!rows.length) {
    throw new Error("Fixture must include stagingRows[] or staging_rows[].");
  }
  return rows.filter((row) => row.chain_key === chainKey);
}

async function loadStagedRowsFromDatabase(databaseUrl, chainConfig, importSnapshotId) {
  assertAllowedLocalCollisionReportDatabase(databaseUrl);
  const client = new Client({
    connectionString: databaseUrl,
    ssl: pgSslConfig(),
  });
  await client.connect();
  try {
    const result = await client.query(
      `
        SELECT
          chain_code,
          chain_key,
          raw->'code_classification' AS code_classification,
          item_code,
          item_name,
          item_price::float8,
          manufacturer_name,
          raw->>'normalized_name' AS normalized_name,
          COALESCE(raw->>'pack_count', raw->>'packCount', raw->>'PackCount') AS pack_count,
          price_update_date::text,
          quantity_unit,
          quantity_value::float8,
          raw,
          raw->>'snapshot_date' AS snapshot_date,
          source_file,
          source_file || '#row=' || COALESCE(raw->>'row_number', '') || '&ItemCode=' || COALESCE(item_code, '') AS source_row_ref,
          store_code,
          raw->>'sub_chain_id' AS sub_chain_id,
          raw->>'unit_of_measure' AS unit_of_measure,
          unit_price::float8
        FROM staging_price_rows
        WHERE import_snapshot_id = $1::bigint
          AND chain_key = $2
          AND chain_code = $3
        ORDER BY item_code NULLS LAST, source_file NULLS LAST, (raw->>'row_number')::int NULLS LAST
      `,
      [importSnapshotId, chainConfig.chainKey, chainConfig.chainCode],
    );
    if (result.rows.length === 0) {
      throw new Error(
        `No staging_price_rows found for ${chainConfig.chainKey} import_snapshot_id ${importSnapshotId}.`,
      );
    }
    return result.rows;
  } finally {
    await client.end();
  }
}

async function loadExistingCanonical(filePath) {
  if (!filePath) {
    return {
      aliasesByBarcode: new Map(),
      inputRef: null,
    };
  }
  const text = await readFile(filePath, "utf8");
  const fixture = JSON.parse(text);
  const rows = Array.isArray(fixture?.globalBarcodeAliases)
    ? fixture.globalBarcodeAliases
    : Array.isArray(fixture?.aliases)
      ? fixture.aliases
      : [];
  const aliasesByBarcode = new Map();
  for (const row of rows) {
    const normalizedAlias = stringOrNull(row.normalizedAlias ?? row.normalized_alias);
    const canonicalProductId = stringOrNull(row.canonicalProductId ?? row.canonical_product_id);
    if (!normalizedAlias || !canonicalProductId) continue;
    const aliases = aliasesByBarcode.get(normalizedAlias) ?? [];
    aliases.push({
      canonicalProduct: normalizeCanonicalProduct(row.canonicalProduct ?? row.canonical_product ?? row),
      canonicalProductId,
      normalizedAlias,
    });
    aliasesByBarcode.set(normalizedAlias, aliases);
  }
  return {
    aliasesByBarcode,
    inputRef: filePath,
    inputSha256: sha256(text),
  };
}

async function loadExistingCanonicalFromDatabase(databaseUrl, rows) {
  assertAllowedLocalCollisionReportDatabase(databaseUrl);
  const globalCodes = [
    ...new Set(
      rows
        .filter((row) => dominantClassification([row]).isGlobalBarcode)
        .map((row) => stringOrNull(row.item_code))
        .filter(Boolean),
    ),
  ].sort();

  if (globalCodes.length === 0) {
    return {
      aliasesByBarcode: new Map(),
      inputRef: "local_postgres",
    };
  }

  const client = new Client({
    connectionString: databaseUrl,
    ssl: pgSslConfig(),
  });
  await client.connect();
  try {
    const result = await client.query(
      `
        SELECT
          product_aliases.normalized_alias,
          product_aliases.canonical_product_id::text,
          canonical_products.normalized_name,
          canonical_products.manufacturer_name,
          canonical_products.quantity_value::float8,
          canonical_products.quantity_unit,
          canonical_products.pack_count
        FROM product_aliases
        JOIN canonical_products
          ON canonical_products.id = product_aliases.canonical_product_id
        WHERE product_aliases.normalized_alias = ANY($1::text[])
          AND product_aliases.alias_type = 'barcode'
          AND product_aliases.alias_creation_method = 'barcode_global'
      `,
      [globalCodes],
    );
    return existingCanonicalFromRows(result.rows, "local_postgres");
  } finally {
    await client.end();
  }
}

function existingCanonicalFromRows(rows, inputRef) {
  const aliasesByBarcode = new Map();
  for (const row of rows) {
    const normalizedAlias = stringOrNull(row.normalized_alias ?? row.normalizedAlias);
    const canonicalProductId = stringOrNull(row.canonical_product_id ?? row.canonicalProductId);
    if (!normalizedAlias || !canonicalProductId) continue;
    const aliases = aliasesByBarcode.get(normalizedAlias) ?? [];
    aliases.push({
      canonicalProduct: normalizeCanonicalProduct(row),
      canonicalProductId,
      normalizedAlias,
    });
    aliasesByBarcode.set(normalizedAlias, aliases);
  }
  return {
    aliasesByBarcode,
    inputRef,
  };
}

function normalizeCanonicalProduct(value) {
  return {
    manufacturer_name: stringOrNull(value.manufacturer_name ?? value.manufacturerName),
    normalized_name: stringOrNull(value.normalized_name ?? value.normalizedName),
    pack_count: numberOrNull(value.pack_count ?? value.packCount),
    quantity_unit: stringOrNull(value.quantity_unit ?? value.quantityUnit),
    quantity_value: numberOrNull(value.quantity_value ?? value.quantityValue),
    unit_of_measure: stringOrNull(value.unit_of_measure ?? value.unitOfMeasure),
    is_weighted: booleanOrNull(value.is_weighted ?? value.isWeighted),
  };
}

function buildCollisionReport({ chainConfig, existingCanonical, inputRef, reportDetail, rows }) {
  const grouped = new Map();
  for (const row of rows) {
    const itemCode = stringOrNull(row.item_code);
    if (!itemCode) continue;
    const group = grouped.get(itemCode) ?? [];
    group.push(row);
    grouped.set(itemCode, group);
  }

  const acceptedCodes = [];
  const blockedCodes = [];
  const counts = {
    accepted_chain_private: 0,
    accepted_existing_global_canonical: 0,
    accepted_global: 0,
    blocked_conflicting_identity: 0,
    blocked_global_barcode_canonical_conflict: 0,
    blocked_global_barcode_structured_identity_conflict: 0,
    blocked_unsupported_code: 0,
    blocked_weighted_internal: 0,
    needs_review: 0,
  };

  const sortedGroups = [...grouped.entries()].sort(([leftCode, leftRows], [rightCode, rightRows]) => {
    const leftGlobal = dominantClassification(leftRows).isGlobalBarcode ? 0 : 1;
    const rightGlobal = dominantClassification(rightRows).isGlobalBarcode ? 0 : 1;
    return leftGlobal - rightGlobal || leftCode.localeCompare(rightCode);
  });

  for (const [itemCode, groupRows] of sortedGroups) {
    const classification = dominantClassification(groupRows);
    const entry = buildGroupEntry(itemCode, classification, groupRows);

    if (classification.isWeighted || classification.barcodeKind === "weighted_internal") {
      counts.blocked_weighted_internal += 1;
      blockedCodes.push({
        ...entry,
        status: "blocked_weighted_internal",
      });
      continue;
    }

    if (BLOCKED_UNSUPPORTED_KINDS.has(classification.barcodeKind)) {
      counts.blocked_unsupported_code += 1;
      blockedCodes.push({
        ...entry,
        status: "blocked_unsupported_code",
      });
      continue;
    }

    const identityConflicts = intraGroupIdentityConflicts(entry);
    if (identityConflicts.length > 0) {
      counts.blocked_conflicting_identity += 1;
      blockedCodes.push({
        ...entry,
        conflicts: identityConflicts,
        status: "blocked_conflicting_identity",
      });
      continue;
    }

    if (classification.isGlobalBarcode) {
      const canonicalDecision = existingGlobalCanonicalDecision(entry, existingCanonical.aliasesByBarcode);
      if (
        canonicalDecision?.status === "blocked_global_barcode_canonical_conflict" ||
        canonicalDecision?.status === "blocked_global_barcode_structured_identity_conflict"
      ) {
        counts[canonicalDecision.status] += 1;
        blockedCodes.push({
          ...entry,
          ...canonicalDecision.details,
          status: canonicalDecision.status,
        });
        continue;
      }

      if (canonicalDecision?.status === "accepted_existing_global_canonical") {
        counts.accepted_existing_global_canonical += 1;
        acceptedCodes.push({
          ...entry,
          ...canonicalDecision.details,
          status: "accepted_existing_global_canonical",
        });
        continue;
      }

      counts.accepted_global += 1;
      acceptedCodes.push({
        ...entry,
        status: "accepted_global",
      });
      continue;
    }

    counts.accepted_chain_private += 1;
    acceptedCodes.push({
      ...entry,
      status: "accepted_chain_private",
    });
  }

  const fullDetail = reportDetail === "full";
  return {
    artifactKind: "full_chain_source_code_collision_report",
    artifactVersion: "1.0",
    chain: {
      chainCode: chainConfig.chainCode,
      chainKey: chainConfig.chainKey,
      hebrewName: chainConfig.hebrewName,
    },
    counts,
    generatedAt: new Date().toISOString(),
    inputRefs: {
      existing_canonical_ref: existingCanonical.inputRef
        ? repoRelativeOrSanitized(existingCanonical.inputRef)
        : null,
      existing_canonical_sha256: existingCanonical.inputSha256 ?? null,
      input_ref: repoRelativeOrSanitized(inputRef),
      input_type: "official_catalog_staging_report",
    },
    reportDetail,
    ...(fullDetail
      ? {
          acceptedCodes,
          blockedCodes,
        }
      : {
          acceptedCodesOmitted: acceptedCodes.length,
          acceptedCodesSample: acceptedCodes.slice(0, SUMMARY_SAMPLE_LIMIT),
          blockedCodesOmitted: blockedCodes.length,
          blockedCodesSample: blockedCodes.slice(0, SUMMARY_SAMPLE_LIMIT),
        }),
    status: blockedCodes.length > 0 ? "blocked_conflicts_present" : "accepted_no_conflicts",
  };
}

function buildGroupEntry(itemCode, classification, groupRows) {
  const stores = [...new Set(groupRows.map((row) => row.store_code).filter(Boolean))].sort();
  const subChains = [...new Set(groupRows.map((row) => row.sub_chain_id ?? row.raw?.sub_chain_id).filter(Boolean))].sort();
  const names = [...new Set(groupRows.map((row) => row.normalized_name).filter(Boolean))].sort();
  const manufacturers = [...new Set(groupRows.map((row) => row.manufacturer_name).filter(Boolean))].sort();
  const quantityKeys = [
    ...new Set(groupRows.map((row) => quantityKey(row)).filter(Boolean)),
  ].sort();
  const identity = {
    manufacturer_name: singleOrNull(manufacturers),
    normalized_name: singleOrNull(names),
    pack_count: numberOrNull(singleOrNull(groupRows.map((row) => row.pack_count))),
    quantity_unit: singleOrNull(groupRows.map((row) => row.quantity_unit)),
    quantity_value: numberOrNull(singleOrNull(groupRows.map((row) => row.quantity_value))),
    unit_of_measure: singleOrNull(groupRows.map((row) => row.unit_of_measure)),
    is_weighted: classification.isWeighted,
  };

  return {
    barcodeKind: classification.barcodeKind,
    identity,
    identityHash: identityHash({ itemCode, manufacturers, names, quantityKeys }),
    itemCode,
    manufacturers,
    names,
    quantityKeys,
    rowCount: groupRows.length,
    stores,
    subChains,
  };
}

function intraGroupIdentityConflicts(entry) {
  const conflicts = [];
  if (entry.names.length > 1) conflicts.push("normalized_name");
  if (entry.quantityKeys.length > 1) conflicts.push("quantity");
  if (entry.manufacturers.length > 1) conflicts.push("manufacturer_name");
  return conflicts;
}

function existingGlobalCanonicalDecision(entry, aliasesByBarcode) {
  const aliases = aliasesByBarcode.get(entry.itemCode) ?? [];
  if (aliases.length === 0) return null;

  const distinctCanonicalIds = [...new Set(aliases.map((alias) => alias.canonicalProductId))].sort();
  if (distinctCanonicalIds.length > 1) {
    return {
      details: {
        conflicts: ["multiple_existing_canonical_products"],
        existingCanonicalProducts: aliases.map(formatExistingCanonical),
      },
      status: "blocked_global_barcode_canonical_conflict",
    };
  }

  const existing = aliases[0];
  const metadataDifferences = [];
  const structuredIdentityConflicts = [];
  for (const field of CANONICAL_ADVISORY_FIELDS) {
    const candidateValue = comparableValue(entry.identity[field]);
    const existingValue = comparableValue(existing.canonicalProduct[field]);
    if (candidateValue === null || existingValue === null) continue;
    if (candidateValue !== existingValue) {
      metadataDifferences.push(field);
      if (STRUCTURED_CANONICAL_CONFLICT_FIELDS.has(field)) {
        structuredIdentityConflicts.push(field);
      }
    }
  }

  const details = {
    existingCanonicalProductId: existing.canonicalProductId,
    existingCanonicalProducts: [formatExistingCanonical(existing)],
    metadataDifferences,
    structuredIdentityConflicts,
  };

  if (structuredIdentityConflicts.length > 0) {
    return {
      details: {
        ...details,
        conflicts: structuredIdentityConflicts,
      },
      status: "blocked_global_barcode_structured_identity_conflict",
    };
  }

  return {
    details,
    status: "accepted_existing_global_canonical",
  };
}

function formatExistingCanonical(alias) {
  return {
    canonicalProduct: alias.canonicalProduct,
    canonicalProductId: alias.canonicalProductId,
    normalizedAlias: alias.normalizedAlias,
  };
}

function dominantClassification(rows) {
  const classifications = rows
    .map((row) => row.code_classification ?? row.raw?.code_classification)
    .filter(Boolean);
  const barcodeKind =
    classifications.find((classification) => classification.barcodeKind)?.barcodeKind ?? "unknown";
  return {
    barcodeKind,
    isGlobalBarcode:
      classifications.some((classification) => classification.isGlobalBarcode === true) ||
      ACCEPTED_GLOBAL_KINDS.has(barcodeKind),
    isWeighted: classifications.some((classification) => classification.isWeighted === true),
  };
}

function identityHash(value) {
  return sha256(JSON.stringify(value));
}

function quantityKey(row) {
  return [
    stringOrNull(row.quantity_value),
    stringOrNull(row.quantity_unit),
    stringOrNull(row.unit_of_measure),
  ]
    .filter(Boolean)
    .join("|");
}

function singleOrNull(values) {
  const unique = [...new Set(values.map((value) => stringOrNull(value)).filter(Boolean))];
  return unique.length === 1 ? unique[0] : null;
}

function comparableValue(value) {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : null;
  if (typeof value === "boolean") return value ? "true" : "false";
  return String(value).trim();
}

function numberOrNull(value) {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function booleanOrNull(value) {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "boolean") return value;
  const text = String(value).trim().toLowerCase();
  if (text === "true" || text === "1") return true;
  if (text === "false" || text === "0") return false;
  return null;
}

function stringOrNull(value) {
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  return text.length > 0 ? text : null;
}

function repoRelativeOrSanitized(filePath) {
  if (filePath === "local_postgres" || filePath?.startsWith("local_postgres_")) return filePath;
  const absolutePath = path.resolve(filePath);
  const relativePath = path.relative(REPO_ROOT, absolutePath);
  if (!relativePath.startsWith("..") && !path.isAbsolute(relativePath)) {
    return relativePath;
  }
  return "local_sanitized_input";
}

function assertAllowedLocalCollisionReportDatabase(databaseUrl) {
  const target = parsePostgresDatabaseTarget(databaseUrl);
  if (!ALLOWED_LOCAL_COLLISION_REPORT_DATABASES.has(target.database)) {
    throw new Error(
      `Refusing full-chain collision report DB read from database "${target.database}". Allowed local DBs: ${[
        ...ALLOWED_LOCAL_COLLISION_REPORT_DATABASES,
      ].join(", ")}.`,
    );
  }
  if (!isLocalPostgresHost(target.host)) {
    throw new Error(
      `Refusing full-chain collision report DB read from non-local Postgres host "${target.host}". Use local Postgres only.`,
    );
  }
  return { ...target, localOnlyEnforced: true };
}

function parsePostgresDatabaseTarget(databaseUrl) {
  let parsed;
  try {
    parsed = new URL(databaseUrl);
  } catch {
    throw new Error(
      `Unsupported database URL for full-chain collision report. Use a postgresql:///local_db URL, got: ${databaseUrl}`,
    );
  }
  if (parsed.protocol !== "postgresql:" && parsed.protocol !== "postgres:") {
    throw new Error(`Unsupported database protocol for full-chain collision report: ${parsed.protocol}`);
  }
  assertNoDatabaseUrlTargetOverrideParams(parsed);
  const database = decodeURIComponent(parsed.pathname.replace(/^\/+/u, ""));
  if (!database) {
    throw new Error("Full-chain collision report database URL must include a database name.");
  }
  return {
    database,
    host: parsed.hostname || "local-socket",
  };
}

function assertNoDatabaseUrlTargetOverrideParams(parsed) {
  for (const parameter of parsed.searchParams.keys()) {
    const normalized = parameter.toLowerCase();
    if (
      DISALLOWED_DATABASE_URL_PARAMS.has(normalized) ||
      normalized.startsWith("ssl")
    ) {
      throw new Error(
        `Refusing full-chain collision report database URL target override parameter "${parameter}". Use a plain local Postgres URL.`,
      );
    }
  }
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

function isLocalPostgresHost(host) {
  return ["local-socket", "localhost", "127.0.0.1", "::1"].includes(host);
}

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function printHelp() {
  console.log(`Usage: node scripts/db/report-full-chain-source-code-collisions.mjs --chain osher_ad --fixture FILE [options]

Builds a fail-closed pre-import collision report from full-chain staging rows.

Options:
  --chain osher_ad|rami_levy|tiv_taam|yohananof|mahsani_hashuk|victory|zol_vebegadol
  --fixture FILE                       official_catalog_staging_report JSON
  --staging-import-snapshot-id ID      Read staging_price_rows from a local DB snapshot instead of a fixture
  --existing-canonical-fixture FILE    Fixture with globalBarcodeAliases[] for canonical conflict checks
  --database-url URL                   Explicit local Postgres URL for DB-backed barcode_global checks
  --report-detail summary|full          Use summary to omit full accepted/blocked code arrays
`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
