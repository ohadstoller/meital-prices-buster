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
    importLockKey: 27,
    importPolicy: "osher_ad_full_catalog_import_2026_06_27",
    name: "osher_ad",
  },
  mahsani_hashuk: {
    chainCode: "7290661400001",
    chainKey: "mahsani_hashuk",
    hebrewName: "מחסני השוק",
    importLockKey: 29_066_140,
    importPolicy: "mahsani_hashuk_full_catalog_import_2026_06_29",
    name: "mahsani_hashuk",
  },
  rami_levy: {
    chainCode: "7290058140886",
    chainKey: "rami_levy",
    hebrewName: "רמי לוי",
    importLockKey: 25,
    importPolicy: "rami_levy_full_catalog_import_2026_06_25",
    name: "rami_levy",
  },
  tiv_taam: {
    chainCode: "7290873255550",
    chainKey: "tiv_taam",
    hebrewName: "טיב טעם",
    importLockKey: 28,
    importPolicy: "tiv_taam_full_catalog_import_2026_06_28",
    name: "tiv_taam",
  },
  victory: {
    chainCode: "7290696200003",
    chainKey: "victory",
    hebrewName: "ויקטורי",
    importLockKey: 29_069_620,
    importPolicy: "victory_full_catalog_import_2026_06_29",
    name: "victory",
  },
  yohananof: {
    chainCode: "7290803800003",
    chainKey: "yohananof",
    hebrewName: "יוחננוף",
    importLockKey: 29_080_380,
    importPolicy: "yohananof_full_catalog_import_2026_06_29",
    name: "yohananof",
  },
  zol_vebegadol: {
    chainCode: "7290058173198",
    chainKey: "zol_vebegadol",
    hebrewName: "זול ובגדול",
    importLockKey: 29_005_817,
    importPolicy: "zol_vebegadol_full_catalog_import_2026_06_29",
    name: "zol_vebegadol",
  },
};

const IMPORT_LOCK_NAMESPACE = 539062602;
const SEED_ALIAS_POLICY = "inactive_candidate_only_until_evaluator_promotion";
const GLOBAL_CODE_KINDS = new Set(["global_ean13", "global_upca"]);
const SAMPLE_LIMIT = 25;
const STORE_PRICE_WRITE_BATCH_SIZE = 5000;
const PROMO_WRITE_BATCH_SIZE = 5000;
const ALLOWED_LOCAL_IMPORT_DATABASES = new Set([
  "meital_combined_catalog_local_20260625",
  "meital_combined_osher_ad_local_20260627",
  "meital_combined_top10_local_20260629",
  "meital_combined_tiv_taam_local_20260628",
  "meital_osher_ad_catalog_local_20260627",
  "meital_prices_buster_test",
]);
const DISALLOWED_WRITE_DATABASE_URL_PARAMS = new Set([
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
  const input = await loadInput(options);
  const plan = buildImportPlan(input);

  if (options.verifyOnly || options.write) {
    const client = createClient(options);
    await client.connect();
    try {
      await configureDatabaseSession(client);
      if (options.verifyOnly) {
        const databaseCounts = await verifyImport(client, input.chainConfig, plan);
        process.stdout.write(
          `${JSON.stringify(buildResult({ databaseCounts, input, mode: "verify-only", options, plan }), null, 2)}\n`,
        );
        return;
      }

      await client.query("BEGIN");
      try {
        await acquireImportLock(client, input.chainConfig);
        const databaseCounts = await runImport(client, input.chainConfig, plan, input);
        await client.query("COMMIT");
        process.stdout.write(
          `${JSON.stringify(buildResult({ databaseCounts, input, mode: "write", options, plan }), null, 2)}\n`,
        );
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      }
    } finally {
      await client.end();
    }
    return;
  }

  process.stdout.write(
    `${JSON.stringify(buildResult({ databaseCounts: null, input, mode: "dry-run", options, plan }), null, 2)}\n`,
  );
}

function parseArgs(args) {
  const options = {
    chainKey: null,
    collisionReportPath: null,
    databaseUrl: null,
    fixturePath: null,
    reportDetail: "summary",
    stagingImportSnapshotId: null,
    verifyOnly: false,
    write: false,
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

    if (arg === "--staging-import-snapshot-id") {
      const value = requireNextArg(args, index, arg);
      assert(/^[0-9]+$/u.test(value), `Unsupported --staging-import-snapshot-id value: ${value}`);
      options.stagingImportSnapshotId = value;
      index += 1;
      continue;
    }

    if (arg === "--collision-report") {
      options.collisionReportPath = path.resolve(requireNextArg(args, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--database-url") {
      options.databaseUrl = requireNextArg(args, index, arg);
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

    if (arg === "--write") {
      options.write = true;
      continue;
    }

    if (arg === "--verify-only") {
      options.verifyOnly = true;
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
  assert(options.collisionReportPath, "Provide --collision-report before importing full-chain catalog rows.");
  assert(!(options.write && options.verifyOnly), "Use either --write or --verify-only, not both.");
  if (options.stagingImportSnapshotId && !options.databaseUrl) {
    throw new Error("--staging-import-snapshot-id requires --database-url.");
  }
  if ((options.write || options.verifyOnly) && !options.databaseUrl) {
    throw new Error(`${options.write ? "--write" : "--verify-only"} requires --database-url.`);
  }
  if (options.write || options.verifyOnly || options.stagingImportSnapshotId) {
    assertAllowedLocalImportDatabase(options.databaseUrl);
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

async function loadInput(options) {
  const collisionFile = await loadJsonWithText(options.collisionReportPath);
  const chainConfig = CHAIN_CONFIGS[options.chainKey];

  if (options.stagingImportSnapshotId) {
    const staged = await loadStagedInputFromDatabase(
      options.databaseUrl,
      chainConfig,
      options.stagingImportSnapshotId,
    );
    const stagingRows = normalizeStagingRows(staged.stagingRows, chainConfig);
    const promoRows = normalizePromoRows(staged.promoRows, chainConfig);
    return {
      chainConfig,
      collisionReport: collisionFile.value,
      collisionReportRef: repoRelativeOrSanitized(options.collisionReportPath),
      collisionReportSha256: sha256(collisionFile.text),
      inputRef: `local_postgres_import_snapshot:${options.stagingImportSnapshotId}`,
      inputSha256: hashLocalStagingInput({
        chainConfig,
        importSnapshotId: options.stagingImportSnapshotId,
        promoRows,
        snapshot: staged.snapshot,
        stagingRows,
      }),
      mode: "local_staging_snapshot",
      snapshot: staged.snapshot,
      promoRows,
      stagingRows,
    };
  }

  const fixtureFile = await loadJsonWithText(options.fixturePath);
  return {
    chainConfig,
    collisionReport: collisionFile.value,
    collisionReportRef: repoRelativeOrSanitized(options.collisionReportPath),
    collisionReportSha256: sha256(collisionFile.text),
    inputRef: repoRelativeOrSanitized(options.fixturePath),
    inputSha256: sha256(fixtureFile.text),
    mode: "fixture",
    snapshot: {
      id: String(fixtureFile.value.snapshot?.id ?? "fixture"),
      snapshot_date: nullableString(fixtureFile.value.snapshot?.snapshot_date),
      source: nullableString(fixtureFile.value.snapshot?.source) ?? "fixture",
    },
    promoRows: normalizePromoRows(fixtureFile.value.promoRows ?? fixtureFile.value.promo_rows ?? [], chainConfig),
    stagingRows: normalizeStagingRows(fixtureFile.value.stagingRows ?? fixtureFile.value.staging_rows ?? [], chainConfig),
  };
}

async function loadStagedInputFromDatabase(databaseUrl, chainConfig, importSnapshotId) {
  assertAllowedLocalImportDatabase(databaseUrl);
  const client = new Client({
    connectionString: databaseUrl,
    ssl: pgSslConfig(),
  });
  await client.connect();
  try {
    await configureDatabaseSession(client);
    const snapshotResult = await client.query(
      `
        SELECT
          id::text,
          snapshot_date::text,
          source
        FROM import_snapshots
        WHERE id = $1::bigint
      `,
      [importSnapshotId],
    );
    assert(snapshotResult.rowCount === 1, `No import_snapshots row found for id ${importSnapshotId}.`);

    const stagingRowsResult = await client.query(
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
        ORDER BY id ASC
      `,
      [importSnapshotId, chainConfig.chainKey, chainConfig.chainCode],
    );
    assert(
      stagingRowsResult.rowCount > 0,
      `No staging_price_rows found for ${chainConfig.chainKey} import_snapshot_id ${importSnapshotId}.`,
    );

    const promoRowsResult = await client.query(
      `
        SELECT
          source_file,
          chain_key,
          chain_code,
          sub_chain_code,
          sub_chain_code AS sub_chain_id,
          store_code,
          promotion_id,
          promotion_description,
          promotion_update_time::text,
          start_date::text,
          end_date::text,
          group_id,
          item_code,
          item_type,
          reward_type,
          discounted_price::float8,
          discounted_price_per_mida::float8,
          min_qty::float8,
          max_qty::float8,
          min_no_of_item_offered::float8,
          club_id,
          is_coupon,
          is_weighted,
          safety_status,
          safety_reasons,
          safe_promo_unit_price::float8,
          safe_promo_min_qty::float8,
          raw
        FROM staging_promo_rows
        WHERE import_snapshot_id = $1::bigint
          AND chain_key = $2
          AND chain_code = $3
        ORDER BY id ASC
      `,
      [importSnapshotId, chainConfig.chainKey, chainConfig.chainCode],
    );

    return {
      promoRows: promoRowsResult.rows,
      snapshot: {
        id: String(snapshotResult.rows[0].id),
        snapshot_date: nullableString(snapshotResult.rows[0].snapshot_date),
        source: nullableString(snapshotResult.rows[0].source) ?? "local_postgres",
      },
      stagingRows: stagingRowsResult.rows,
    };
  } finally {
    await client.end();
  }
}

async function loadJsonWithText(filePath) {
  const text = await readFile(filePath, "utf8");
  return {
    text,
    value: JSON.parse(text),
  };
}

function buildImportPlan(input) {
  assert(
    input.collisionReport?.artifactKind === "full_chain_source_code_collision_report",
    "Collision report must be a full_chain_source_code_collision_report artifact.",
  );
  assert(
    input.collisionReport.chain?.chainCode === input.chainConfig.chainCode &&
      input.collisionReport.chain?.chainKey === input.chainConfig.chainKey,
    "Collision report chain does not match --chain.",
  );
  assert(
    Array.isArray(input.collisionReport.acceptedCodes) && Array.isArray(input.collisionReport.blockedCodes),
    "Full collision report required for import; rerun collision report with --report-detail full.",
  );

  const acceptedCodes = new Map(
    input.collisionReport.acceptedCodes.map((code) => [String(code.itemCode), code]),
  );
  const blockedCodes = input.collisionReport.blockedCodes;
  const chainRows = input.stagingRows.filter(
    (row) => row.chain_key === input.chainConfig.chainKey && row.chain_code === input.chainConfig.chainCode,
  );
  const storeIdStrategy = chooseStoreIdStrategy(chainRows);
  const rowsByCode = groupBy(
    chainRows,
    (row) => row.item_code,
  );
  const acceptedCandidates = [];
  const rejectedReasonCounts = {};

  for (const code of input.collisionReport.acceptedCodes) {
    const itemCode = String(code.itemCode);
    const rows = [];
    for (const row of rowsByCode.get(itemCode) ?? []) {
      const reason = rowRejectReason(row);
      if (reason) {
        rejectedReasonCounts[reason] = (rejectedReasonCounts[reason] ?? 0) + 1;
        continue;
      }
      rows.push(row);
    }
    if (rows.length === 0) {
      rejectedReasonCounts.accepted_code_missing_importable_staging_rows =
        (rejectedReasonCounts.accepted_code_missing_importable_staging_rows ?? 0) + 1;
      continue;
    }
    acceptedCandidates.push(buildCandidate(input.chainConfig, itemCode, code, rows, storeIdStrategy));
  }

  for (const [itemCode, rows] of rowsByCode.entries()) {
    if (acceptedCodes.has(itemCode)) continue;
    for (const row of rows) {
      const reason = rowRejectReason(row) ?? "not_accepted_by_collision_report";
      rejectedReasonCounts[reason] = (rejectedReasonCounts[reason] ?? 0) + 1;
    }
  }

  const acceptedStoreItemSnapshots = new Map();
  for (const candidate of acceptedCandidates) {
    for (const row of candidate.source_rows) {
      const key = storeItemKey(row.external_store_id, row.source_item_code);
      const snapshots = acceptedStoreItemSnapshots.get(key) ?? new Set();
      snapshots.add(row.snapshot_date);
      acceptedStoreItemSnapshots.set(key, snapshots);
    }
  }
  const chainPromoRows = input.promoRows
    .filter((row) => row.chain_key === input.chainConfig.chainKey && row.chain_code === input.chainConfig.chainCode)
    .map((row) => promoRowForImport(input.chainConfig, row, storeIdStrategy));
  const promoRejectedReasonCounts = {};
  const safePromoRows = [];
  for (const row of chainPromoRows) {
    const reason = promoRowRejectReason(row, acceptedStoreItemSnapshots);
    if (reason) {
      promoRejectedReasonCounts[reason] = (promoRejectedReasonCounts[reason] ?? 0) + 1;
      continue;
    }
    safePromoRows.push(row);
  }

  return {
    acceptedCandidates,
    blockedCollisionCodes: blockedCodes,
    blockers: [
      "active_aliases_still_require_manifest_evaluator_gate",
      "runtime_fuzzy_matching_disabled",
      "private_codes_are_chain_scoped_source_identity_only",
    ],
    promoRejectedReasonCounts,
    promoRows: chainPromoRows,
    rejectedReasonCounts,
    safePromoRows,
    storeIdStrategy,
  };
}

function buildCandidate(chainConfig, itemCode, acceptedCode, rows, storeIdStrategy) {
  const orderedRows = rows
    .slice()
    .sort((left, right) => left.store_code.localeCompare(right.store_code) || left.source_row_ref.localeCompare(right.source_row_ref));
  const preferredRow = orderedRows[0];
  const acceptedStatus = String(acceptedCode.status ?? "");
  const existingCanonicalProductId = nullableString(
    acceptedCode.existingCanonicalProductId ?? acceptedCode.existing_canonical_product_id,
  );
  const isGlobal = acceptedStatus === "accepted_global" || GLOBAL_CODE_KINDS.has(preferredRow.code_classification.barcodeKind);
  assert(!existingCanonicalProductId || isGlobal, `Existing canonical reuse is only supported for global barcode ${itemCode}.`);
  const sourceRows = orderedRows.map((row) => sourceRowForCandidate(chainConfig, row, storeIdStrategy));

  return {
    alias_strategy: existingCanonicalProductId
      ? "existing_barcode_global_alias"
      : isGlobal
        ? "inactive_barcode_global_alias"
        : "source_bound_canonical_only",
    barcode_kind: preferredRow.code_classification.barcodeKind,
    canonical_key: existingCanonicalProductId
      ? `cp_existing_global_${itemCode}`
      : isGlobal
        ? `cp_${chainConfig.chainKey}_global_${itemCode}`
        : `cp_${chainConfig.chainKey}_private_${itemCode}`,
    canonical_name: preferredRow.item_name,
    existing_canonical_product_id: existingCanonicalProductId,
    identity_rule: isGlobal
      ? existingCanonicalProductId
        ? `${chainConfig.chainKey}_existing_global_barcode_canonical`
        : `${chainConfig.chainKey}_accepted_global_barcode`
      : `${chainConfig.chainKey}_accepted_chain_private_source_code`,
    is_global_barcode: isGlobal,
    manufacturer_name: commonValue(orderedRows.map((row) => row.manufacturer_name)),
    metadata_differences: Array.isArray(acceptedCode.metadataDifferences) ? acceptedCode.metadataDifferences : [],
    normalized_name: preferredRow.normalized_name,
    quantity_unit: commonValue(orderedRows.map((row) => row.quantity_unit)),
    quantity_value: commonValue(orderedRows.map((row) => row.quantity_value)),
    source_item_code: itemCode,
    source_rows: sourceRows,
    unit_of_measure: commonValue(orderedRows.map((row) => row.unit_of_measure)),
    write_barcode_global_alias: isGlobal && !existingCanonicalProductId,
  };
}

function sourceRowForCandidate(chainConfig, row, storeIdStrategy) {
  const externalStoreId = externalStoreIdFor(row, storeIdStrategy);
  return {
    barcode_kind: row.code_classification.barcodeKind,
    chain_code: row.chain_code,
    chain_key: row.chain_key,
    external_store_id: externalStoreId,
    import_policy: chainConfig.importPolicy,
    item_price: row.item_price,
    manufacturer_name: row.manufacturer_name,
    normalized_source_item_name: row.normalized_name,
    price_update_date: row.price_update_date,
    quantity_unit: row.quantity_unit,
    quantity_value: row.quantity_value,
    source_file: row.source_file,
    source_item_code: row.item_code,
    source_item_name: row.item_name,
    source_row_ref: row.source_row_ref,
    store_metadata: row.raw?.store_metadata ?? null,
    snapshot_date: row.snapshot_date,
    store_code: row.store_code,
    store_ref: nullableString(row.raw?.store_ref) ?? defaultStoreRef(chainConfig, externalStoreId),
    sub_chain_id: row.sub_chain_id,
    unit_of_measure: row.unit_of_measure,
    unit_price: row.unit_price,
  };
}

function promoRowForImport(chainConfig, row, storeIdStrategy) {
  const externalStoreId = externalStoreIdFor(
    {
      store_code: row.store_code,
      sub_chain_id: row.sub_chain_id,
    },
    storeIdStrategy,
  );
  const storeRef = nullableString(row.raw?.store_ref) ?? defaultStoreRef(chainConfig, externalStoreId);
  return {
    ...row,
    external_store_id: externalStoreId,
    raw: {
      ...row.raw,
      external_store_id: externalStoreId,
      import_policy: chainConfig.importPolicy,
      store_ref: storeRef,
    },
    store_ref: storeRef,
    sub_chain_code: row.sub_chain_id,
  };
}

function storeItemKey(storeId, itemCode) {
  return `${storeId}\u0000${itemCode}`;
}

function rowRejectReason(row) {
  if (row.code_classification.isWeighted) return "weighted_internal_code";
  if (!Number.isFinite(Number(row.item_price)) || Number(row.item_price) < 0) return "invalid_item_price";
  if (!row.item_name || !row.normalized_name) return "missing_name";
  if (!row.store_code) return "missing_store_code";
  if (!row.item_code) return "missing_item_code";
  if (!row.snapshot_date) return "missing_snapshot_date";
  return null;
}

function promoRowRejectReason(row, acceptedStoreItemSnapshots) {
  if (row.safety_status !== "safe_effective_price") return row.safety_status ?? "unsafe_promo_row";
  if (!Number.isFinite(Number(row.safe_promo_unit_price))) return "missing_safe_promo_unit_price";
  if (!Number.isFinite(Number(row.safe_promo_min_qty)) || Number(row.safe_promo_min_qty) <= 0) {
    return "invalid_safe_promo_min_qty";
  }
  if (!row.item_code) return "missing_promo_item_code";
  const snapshots = acceptedStoreItemSnapshots.get(storeItemKey(row.external_store_id, row.item_code));
  if (!snapshots) {
    return "promo_item_not_imported";
  }
  if (![...snapshots].some((snapshotDate) => promoActiveForSnapshot(row, snapshotDate))) {
    return "inactive_for_snapshot_policy";
  }
  return null;
}

function promoActiveForSnapshot(row, snapshotDate) {
  if (!snapshotDate) return false;
  if (row.start_date && row.start_date > snapshotDate) return false;
  if (row.end_date && row.end_date < snapshotDate) return false;
  return true;
}

async function runImport(client, chainConfig, plan, input) {
  if (plan.acceptedCandidates.length === 0) {
    return {
      ...(await verifyImport(client, chainConfig, plan)),
      write_strategy: "no_new_candidates_verify_only",
    };
  }

  const chainId = await upsertChain(client, chainConfig);
  const snapshotId = await upsertImportSnapshot(client, chainConfig, plan, input);
  const barcodeGlobalAliases = await loadBarcodeGlobalAliasMap(
    client,
    plan.acceptedCandidates
      .filter((candidate) => candidate.is_global_barcode)
      .map((candidate) => candidate.source_item_code),
  );
  const storeIds = new Map();
  const storePriceRows = [];
  for (const candidate of plan.acceptedCandidates) {
    const canonicalId = await resolveCanonicalProduct(client, candidate, barcodeGlobalAliases);
    const sourceProductId = await upsertSourceProduct(client, chainId, candidate);
    for (const sourceRow of candidate.source_rows) {
      const storeId = await upsertStoreCached(client, storeIds, chainId, chainConfig, sourceRow);
      storePriceRows.push({
        canonicalId,
        importSnapshotId: snapshotId,
        sourceProductId,
        sourceRow,
        storeId,
      });
    }
  }

  const regularEffectiveRows = await upsertStorePricesAndRegularEffectivePrices(
    client,
    chainConfig,
    storePriceRows,
  );
  const promoReplacement = await replaceStagingPromoRows(client, snapshotId, plan.promoRows);
  const safePromosApplied = await applySafePromos(client, snapshotId, chainConfig);

  return {
    ...(await verifyImport(client, chainConfig, plan)),
    promo_effective_rows_reset_before_write: promoReplacement.resetEffectivePromoRows,
    promo_rows_deleted_before_write: promoReplacement.deletedPromoRows,
    promo_rows_written: promoReplacement.writtenPromoRows,
    regular_effective_rows_written: regularEffectiveRows,
    safe_promos_applied: safePromosApplied,
    write_strategy: "batched_store_price_upsert",
  };
}

async function upsertChain(client, chainConfig) {
  const result = await client.query(
    `
      INSERT INTO chains (name, hebrew_name, chain_code)
      VALUES ($1, $2, $3)
      ON CONFLICT (chain_code) DO UPDATE SET
        name = EXCLUDED.name,
        hebrew_name = EXCLUDED.hebrew_name,
        updated_at = now()
      RETURNING id
    `,
    [chainConfig.name, chainConfig.hebrewName, chainConfig.chainCode],
  );
  return result.rows[0].id;
}

async function loadBarcodeGlobalAliasMap(client, itemCodes) {
  const uniqueCodes = [...new Set(itemCodes.filter(Boolean))].sort();
  if (uniqueCodes.length === 0) return new Map();
  const result = await client.query(
    `
      SELECT
        normalized_alias,
        canonical_product_id::text AS canonical_product_id
      FROM product_aliases
      WHERE normalized_alias = ANY($1::text[])
        AND alias_type = 'barcode'
        AND alias_creation_method = 'barcode_global'
      ORDER BY normalized_alias ASC, canonical_product_id ASC
    `,
    [uniqueCodes],
  );
  const aliases = new Map();
  for (const row of result.rows) {
    const normalizedAlias = nullableString(row.normalized_alias);
    const canonicalProductId = nullableString(row.canonical_product_id);
    if (!normalizedAlias || !canonicalProductId) continue;
    const ids = aliases.get(normalizedAlias) ?? [];
    if (!ids.includes(canonicalProductId)) ids.push(canonicalProductId);
    aliases.set(normalizedAlias, ids);
  }
  return aliases;
}

async function resolveCanonicalProduct(client, candidate, barcodeGlobalAliases) {
  const existingBarcodeCanonicalIds = barcodeGlobalAliases.get(candidate.source_item_code) ?? [];
  if (candidate.existing_canonical_product_id) {
    assert(
      existingBarcodeCanonicalIds.length === 1 &&
        existingBarcodeCanonicalIds[0] === candidate.existing_canonical_product_id,
      `Existing barcode alias identity changed for ${candidate.source_item_code}.`,
    );
    return candidate.existing_canonical_product_id;
  }

  if (candidate.write_barcode_global_alias) {
    assert(
      existingBarcodeCanonicalIds.length <= 1,
      `Duplicate barcode alias identity exists for ${candidate.source_item_code}.`,
    );
    if (existingBarcodeCanonicalIds.length === 1) return existingBarcodeCanonicalIds[0];
  } else {
    const existing = await client.query(
      `
        SELECT store_prices.canonical_product_id
        FROM source_products
        JOIN chains ON chains.id = source_products.chain_id
        JOIN store_prices ON store_prices.source_product_id = source_products.id
        WHERE chains.chain_code = $1
          AND source_products.source_item_code = $2
          AND source_products.raw->>'canonical_key' = $3
        ORDER BY store_prices.imported_at DESC, store_prices.id DESC
        LIMIT 1
      `,
      [candidate.source_rows[0].chain_code, candidate.source_item_code, candidate.canonical_key],
    );
    if (existing.rowCount === 1 && existing.rows[0].canonical_product_id) {
      return existing.rows[0].canonical_product_id;
    }
  }

  const inserted = await client.query(
    `
      INSERT INTO canonical_products
        (canonical_name, normalized_name, brand, manufacturer_name, category, quantity_value, quantity_unit, pack_count, review_status)
      VALUES ($1, $2, NULL, $3, NULL, $4, $5, NULL, 'needs_review')
      RETURNING id
    `,
    [
      candidate.canonical_name,
      candidate.normalized_name,
      candidate.manufacturer_name,
      candidate.quantity_value,
      candidate.quantity_unit,
    ],
  );
  const canonicalId = inserted.rows[0].id;

  if (candidate.write_barcode_global_alias) {
    await client.query(
      `
        INSERT INTO product_aliases
          (canonical_product_id, source_product_id, alias_name, normalized_alias, alias_type, alias_creation_method, confidence, active, reasons, reviewed_at)
        VALUES ($1, NULL, $2, $2, 'barcode', 'barcode_global', 0, false, $3::jsonb, NULL)
      `,
      [
        canonicalId,
        candidate.source_item_code,
        JSON.stringify({
          activation_blockers: [
            "active_aliases_require_manifest_evaluator_gate",
            "fuzzy_matching_disabled",
          ],
          barcode_kind: candidate.barcode_kind,
          import_policy: candidate.source_rows[0].import_policy,
          identity_rule: candidate.identity_rule,
          private_code_alias_strategy: "not_applicable_global_barcode",
          seed_policy: SEED_ALIAS_POLICY,
        }),
      ],
    );
    barcodeGlobalAliases.set(candidate.source_item_code, [String(canonicalId)]);
  }

  return canonicalId;
}

async function upsertStore(client, chainId, chainConfig, sourceRow) {
  const storeMetadata = normalizeStoreMetadataForWrite(sourceRow.store_metadata);
  const result = await client.query(
    `
      INSERT INTO stores
        (chain_id, external_store_id, name, address, city, store_type, raw)
      VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)
      ON CONFLICT (chain_id, external_store_id) DO UPDATE SET
        name = COALESCE(EXCLUDED.name, stores.name),
        address = COALESCE(EXCLUDED.address, stores.address),
        city = COALESCE(EXCLUDED.city, stores.city),
        store_type = COALESCE(EXCLUDED.store_type, stores.store_type),
        raw = stores.raw || EXCLUDED.raw,
        updated_at = now()
      RETURNING id
    `,
    [
      chainId,
      sourceRow.external_store_id,
      storeMetadata.storeName,
      storeMetadata.address,
      storeMetadata.city,
      storeMetadata.storeType,
      JSON.stringify({
        import_policy: chainConfig.importPolicy,
        metadata_status: storeMetadata.present ? "official_metadata_present" : "official_metadata_missing",
        store_ref: sourceRow.store_ref,
        store_metadata: storeMetadata.raw,
        sub_chain_id: sourceRow.sub_chain_id,
      }),
    ],
  );
  return result.rows[0].id;
}

function normalizeStoreMetadataForWrite(value) {
  const metadata = value && typeof value === "object" ? value : null;
  const raw = metadata?.raw && typeof metadata.raw === "object" ? metadata.raw : metadata;
  return {
    address: nullableString(metadata?.address),
    city: nullableString(metadata?.city),
    present: Boolean(metadata),
    raw: metadata ?? null,
    storeName: nullableString(metadata?.store_name ?? metadata?.storeName),
    storeType: nullableString(metadata?.store_type ?? metadata?.storeType),
    rawFields: raw ?? null,
  };
}

async function upsertStoreCached(client, cache, chainId, chainConfig, sourceRow) {
  const key = sourceRow.external_store_id;
  const cached = cache.get(key);
  if (cached) return cached;
  const storeId = await upsertStore(client, chainId, chainConfig, sourceRow);
  cache.set(key, storeId);
  return storeId;
}

async function upsertSourceProduct(client, chainId, candidate) {
  const sourceRow = candidate.source_rows[0];
  const snapshotDates = candidate.source_rows.map((row) => row.snapshot_date).filter(Boolean).sort();
  const firstSnapshotDate = snapshotDates[0] ?? sourceRow.snapshot_date;
  const lastSnapshotDate = snapshotDates.at(-1) ?? sourceRow.snapshot_date;
  const result = await client.query(
    `
      INSERT INTO source_products
        (
          chain_id,
          source_item_code,
          source_item_name,
          normalized_name,
          manufacturer_name,
          brand,
          category,
          quantity_value,
          quantity_unit,
          unit_of_measure,
          pack_count,
          barcode_kind,
          is_weighted,
          first_snapshot_date,
          last_snapshot_date,
          raw
        )
      VALUES
        ($1, $2, $3, $4, $5, NULL, NULL, $6, $7, $8, NULL, $9, false, $10, $11, $12::jsonb)
      ON CONFLICT (chain_id, source_item_code) DO UPDATE SET
        source_item_name = EXCLUDED.source_item_name,
        normalized_name = EXCLUDED.normalized_name,
        manufacturer_name = EXCLUDED.manufacturer_name,
        quantity_value = EXCLUDED.quantity_value,
        quantity_unit = EXCLUDED.quantity_unit,
        unit_of_measure = EXCLUDED.unit_of_measure,
        barcode_kind = EXCLUDED.barcode_kind,
        is_weighted = false,
        first_snapshot_date = LEAST(source_products.first_snapshot_date, EXCLUDED.first_snapshot_date),
        last_snapshot_date = GREATEST(source_products.last_snapshot_date, EXCLUDED.last_snapshot_date),
        raw = EXCLUDED.raw,
        updated_at = now()
      RETURNING id
    `,
    [
      chainId,
      sourceRow.source_item_code,
      sourceRow.source_item_name,
      sourceRow.normalized_source_item_name,
      sourceRow.manufacturer_name,
      sourceRow.quantity_value,
      sourceRow.quantity_unit,
      sourceRow.unit_of_measure,
      sourceRow.barcode_kind,
      firstSnapshotDate,
      lastSnapshotDate,
      JSON.stringify({
        canonical_key: candidate.canonical_key,
        canonical_resolution: candidate.existing_canonical_product_id
          ? "existing_barcode_global_alias"
          : candidate.write_barcode_global_alias
            ? "new_or_reused_inactive_barcode_global_alias"
            : "source_bound_canonical",
        existing_canonical_product_id: candidate.existing_canonical_product_id,
        import_policy: sourceRow.import_policy,
        identity_rule: candidate.identity_rule,
        metadata_differences: candidate.metadata_differences,
        private_code_alias_strategy: candidate.is_global_barcode
          ? "not_applicable_global_barcode"
          : "source_bound_canonical_no_barcode_global_alias",
        price_update_date: sourceRow.price_update_date,
        source_file: sourceRow.source_file,
        source_row_ref: sourceRow.source_row_ref,
        sub_chain_id: sourceRow.sub_chain_id,
      }),
    ],
  );
  return result.rows[0].id;
}

async function upsertStorePricesAndRegularEffectivePrices(client, chainConfig, rows) {
  let written = 0;
  for (let offset = 0; offset < rows.length; offset += STORE_PRICE_WRITE_BATCH_SIZE) {
    const batch = rows.slice(offset, offset + STORE_PRICE_WRITE_BATCH_SIZE).map(dbStorePriceRow);
    const result = await client.query(
      `
        WITH input_rows AS (
          SELECT *
          FROM jsonb_to_recordset($1::jsonb) AS row(
            store_id int,
            source_product_id bigint,
            canonical_product_id bigint,
            import_snapshot_id bigint,
            price numeric,
            unit_price numeric,
            price_update_date date,
            snapshot_date date
          )
        ),
        upserted_prices AS (
          INSERT INTO store_prices
            (store_id, source_product_id, canonical_product_id, import_snapshot_id, price, unit_price, price_update_date, snapshot_date, source)
          SELECT
            store_id,
            source_product_id,
            canonical_product_id,
            import_snapshot_id,
            price,
            unit_price,
            price_update_date,
            snapshot_date,
            'portal'
          FROM input_rows
          ON CONFLICT (store_id, source_product_id, snapshot_date) DO UPDATE SET
            canonical_product_id = EXCLUDED.canonical_product_id,
            import_snapshot_id = EXCLUDED.import_snapshot_id,
            price = EXCLUDED.price,
            unit_price = EXCLUDED.unit_price,
            price_update_date = EXCLUDED.price_update_date,
            source = 'portal',
            imported_at = now()
          RETURNING
            id,
            store_id,
            source_product_id,
            canonical_product_id,
            import_snapshot_id,
            price,
            snapshot_date
        )
        INSERT INTO effective_store_prices
          (
            store_price_id,
            store_id,
            source_product_id,
            canonical_product_id,
            price_import_snapshot_id,
            promo_import_snapshot_id,
            promo_staging_row_id,
            snapshot_date,
            regular_price,
            safe_promo_unit_price,
            safe_promo_min_qty,
            effective_price,
            effective_price_source,
            promo_status,
            reasons
          )
        SELECT
          id,
          store_id,
          source_product_id,
          canonical_product_id,
          import_snapshot_id,
          import_snapshot_id,
          NULL,
          snapshot_date,
          price,
          NULL,
          NULL,
          price,
          'regular_price',
          'regular_price',
          jsonb_build_object(
            'import_policy', $2::text,
            'promo_materialization', 'regular_price_only',
            'safe_effective_price', false
          )
        FROM upserted_prices
        ON CONFLICT (store_price_id, promo_import_snapshot_id) DO UPDATE SET
          store_id = EXCLUDED.store_id,
          source_product_id = EXCLUDED.source_product_id,
          canonical_product_id = EXCLUDED.canonical_product_id,
          price_import_snapshot_id = EXCLUDED.price_import_snapshot_id,
          promo_staging_row_id = NULL,
          snapshot_date = EXCLUDED.snapshot_date,
          regular_price = EXCLUDED.regular_price,
          safe_promo_unit_price = NULL,
          safe_promo_min_qty = NULL,
          effective_price = EXCLUDED.effective_price,
          effective_price_source = 'regular_price',
          promo_status = 'regular_price',
          reasons = EXCLUDED.reasons,
          updated_at = now()
      `,
      [JSON.stringify(batch), chainConfig.importPolicy],
    );
    written += result.rowCount ?? 0;
  }
  return written;
}

function dbStorePriceRow(row) {
  return {
    canonical_product_id: row.canonicalId,
    import_snapshot_id: row.importSnapshotId,
    price: nonNegativeNumberOrNull(row.sourceRow.item_price),
    price_update_date: row.sourceRow.price_update_date,
    snapshot_date: row.sourceRow.snapshot_date,
    source_product_id: row.sourceProductId,
    store_id: row.storeId,
    unit_price: nonNegativeNumberOrNull(row.sourceRow.unit_price),
  };
}

async function replaceStagingPromoRows(client, importSnapshotId, rows) {
  const resetEffective = await client.query(
    `
      UPDATE effective_store_prices
      SET
        promo_staging_row_id = NULL,
        safe_promo_unit_price = NULL,
        safe_promo_min_qty = NULL,
        effective_price = regular_price,
        effective_price_source = 'regular_price',
        promo_status = 'regular_price',
        reasons = coalesce(reasons, '{}'::jsonb) || $2::jsonb,
        updated_at = now()
      WHERE promo_import_snapshot_id = $1
        AND promo_staging_row_id IS NOT NULL
    `,
    [
      importSnapshotId,
      JSON.stringify({
        promo_materialization: "regular_price_only",
        safe_effective_price: false,
        stale_promo_snapshot_replaced: true,
      }),
    ],
  );
  const deletedPromos = await client.query(
    "DELETE FROM staging_promo_rows WHERE import_snapshot_id = $1",
    [importSnapshotId],
  );
  return {
    deletedPromoRows: deletedPromos.rowCount ?? 0,
    resetEffectivePromoRows: resetEffective.rowCount ?? 0,
    writtenPromoRows: await insertStagingPromoRows(client, importSnapshotId, rows),
  };
}

async function insertStagingPromoRows(client, importSnapshotId, rows) {
  if (rows.length === 0) return 0;
  let written = 0;
  for (let offset = 0; offset < rows.length; offset += PROMO_WRITE_BATCH_SIZE) {
    const batch = rows.slice(offset, offset + PROMO_WRITE_BATCH_SIZE);
    const result = await client.query(
      `
        INSERT INTO staging_promo_rows
          (import_snapshot_id, source_file, chain_key, chain_code, sub_chain_code, store_code,
           promotion_id, promotion_description, promotion_update_time, start_date, end_date,
           group_id, item_code, item_type, reward_type, discounted_price, discounted_price_per_mida,
           min_qty, max_qty, min_no_of_item_offered, club_id, is_coupon, is_weighted,
           safety_status, safety_reasons, safe_promo_unit_price, safe_promo_min_qty, raw)
        SELECT
          $1::bigint,
          row.source_file,
          row.chain_key,
          row.chain_code,
          row.sub_chain_code,
          row.store_code,
          row.promotion_id,
          row.promotion_description,
          row.promotion_update_time,
          row.start_date,
          row.end_date,
          row.group_id,
          row.item_code,
          row.item_type,
          row.reward_type,
          row.discounted_price,
          row.discounted_price_per_mida,
          row.min_qty,
          row.max_qty,
          row.min_no_of_item_offered,
          row.club_id,
          row.is_coupon,
          row.is_weighted,
          row.safety_status,
          row.safety_reasons,
          row.safe_promo_unit_price,
          row.safe_promo_min_qty,
          row.raw
        FROM jsonb_to_recordset($2::jsonb) AS row(
          source_file text,
          chain_key text,
          chain_code text,
          sub_chain_code text,
          store_code text,
          promotion_id text,
          promotion_description text,
          promotion_update_time timestamptz,
          start_date date,
          end_date date,
          group_id text,
          item_code text,
          item_type text,
          reward_type text,
          discounted_price numeric,
          discounted_price_per_mida numeric,
          min_qty numeric,
          max_qty numeric,
          min_no_of_item_offered numeric,
          club_id text,
          is_coupon boolean,
          is_weighted boolean,
          safety_status text,
          safety_reasons jsonb,
          safe_promo_unit_price numeric,
          safe_promo_min_qty numeric,
          raw jsonb
        )
      `,
      [importSnapshotId, JSON.stringify(batch.map(dbPromoRow))],
    );
    written += result.rowCount ?? 0;
  }
  return written;
}

async function applySafePromos(client, importSnapshotId, chainConfig) {
  const result = await client.query(
    `
      WITH safe_promos AS (
        SELECT DISTINCT ON (store_prices.id)
          staging_promo_rows.id AS promo_staging_row_id,
          staging_promo_rows.safe_promo_unit_price,
          staging_promo_rows.safe_promo_min_qty,
          store_prices.id AS store_price_id,
          store_prices.store_id,
          store_prices.source_product_id,
          store_prices.canonical_product_id,
          store_prices.import_snapshot_id,
          store_prices.snapshot_date,
          store_prices.price AS regular_price
        FROM staging_promo_rows
        JOIN chains ON chains.chain_code = staging_promo_rows.chain_code
        JOIN stores
          ON stores.chain_id = chains.id
         AND stores.external_store_id = COALESCE(staging_promo_rows.raw->>'external_store_id', staging_promo_rows.store_code)
        JOIN source_products
          ON source_products.chain_id = chains.id
         AND source_products.source_item_code = staging_promo_rows.item_code
        JOIN store_prices
          ON store_prices.store_id = stores.id
         AND store_prices.source_product_id = source_products.id
         AND store_prices.import_snapshot_id = $1
        WHERE staging_promo_rows.import_snapshot_id = $1
          AND staging_promo_rows.chain_code = $2
          AND staging_promo_rows.safety_status = 'safe_effective_price'
          AND staging_promo_rows.safe_promo_unit_price IS NOT NULL
          AND staging_promo_rows.safe_promo_min_qty IS NOT NULL
          AND store_prices.price IS NOT NULL
          AND (staging_promo_rows.start_date IS NULL OR staging_promo_rows.start_date <= store_prices.snapshot_date)
          AND (staging_promo_rows.end_date IS NULL OR staging_promo_rows.end_date >= store_prices.snapshot_date)
        ORDER BY store_prices.id, staging_promo_rows.safe_promo_unit_price ASC, staging_promo_rows.id ASC
      )
      INSERT INTO effective_store_prices
        (store_price_id, store_id, source_product_id, canonical_product_id,
         price_import_snapshot_id, promo_import_snapshot_id, promo_staging_row_id,
         snapshot_date, regular_price, safe_promo_unit_price, safe_promo_min_qty,
         effective_price, effective_price_source, promo_status, reasons)
      SELECT
        store_price_id,
        store_id,
        source_product_id,
        canonical_product_id,
        import_snapshot_id,
        $1,
        promo_staging_row_id,
        snapshot_date,
        regular_price,
        safe_promo_unit_price,
        safe_promo_min_qty,
        LEAST(regular_price, safe_promo_unit_price),
        CASE
          WHEN safe_promo_unit_price < regular_price THEN 'safe_promo'
          ELSE 'regular_price'
        END,
        'safe_effective_price',
        jsonb_build_object(
          'import_policy', $3::text,
          'promo_materialization', 'safe_single_item_promos_only'
        )
      FROM safe_promos
      ON CONFLICT (store_price_id, promo_import_snapshot_id) DO UPDATE SET
        promo_staging_row_id = EXCLUDED.promo_staging_row_id,
        regular_price = EXCLUDED.regular_price,
        safe_promo_unit_price = EXCLUDED.safe_promo_unit_price,
        safe_promo_min_qty = EXCLUDED.safe_promo_min_qty,
        effective_price = EXCLUDED.effective_price,
        effective_price_source = EXCLUDED.effective_price_source,
        promo_status = EXCLUDED.promo_status,
        reasons = EXCLUDED.reasons,
        updated_at = now()
    `,
    [importSnapshotId, chainConfig.chainCode, chainConfig.importPolicy],
  );
  return result.rowCount ?? 0;
}

async function upsertImportSnapshot(client, chainConfig, plan, input) {
  const snapshotDate = maxDate(plan.acceptedCandidates.flatMap((candidate) => candidate.source_rows.map((row) => row.snapshot_date)));
  const importIdentifier = importId(chainConfig, input);
  const rowCounts = {
    accepted_candidates: plan.acceptedCandidates.length,
    accepted_source_rows: sourceRowCount(plan.acceptedCandidates),
    accepted_store_prices: sourceRowCount(plan.acceptedCandidates),
    blocked_collision_codes: plan.blockedCollisionCodes.length,
    promo_rows_seen: plan.promoRows.length,
    safe_promo_rows: plan.safePromoRows.length,
    unsafe_promo_rows: plan.promoRows.length - plan.safePromoRows.length,
  };
  const sourceMetadata = {
    collision_report_ref: input.collisionReportRef,
    collision_report_sha256: input.collisionReportSha256,
    full_chain_catalog_import_id: importIdentifier,
    import_policy: chainConfig.importPolicy,
    input_ref: input.inputRef,
    input_sha256: input.inputSha256,
  };

  const existing = await client.query(
    `
      SELECT id
      FROM import_snapshots
      WHERE source = 'portal'
        AND source_metadata->>'full_chain_catalog_import_id' = $1
      ORDER BY id ASC
    `,
    [importIdentifier],
  );
  assert(existing.rowCount <= 1, "Duplicate full-chain catalog import snapshot found.");

  if (existing.rowCount === 0) {
    const inserted = await client.query(
      `
        INSERT INTO import_snapshots
          (source, snapshot_date, completed_at, status, chains, row_counts, warnings, source_metadata)
        VALUES ('portal', $1, now(), 'completed', $2, $3::jsonb, $4::jsonb, $5::jsonb)
        RETURNING id
      `,
      [
        snapshotDate,
        [chainConfig.chainKey],
        JSON.stringify(rowCounts),
        JSON.stringify(plan.blockers),
        JSON.stringify(sourceMetadata),
      ],
    );
    return inserted.rows[0].id;
  }

  const id = existing.rows[0].id;
  await client.query(
    `
      UPDATE import_snapshots
      SET
        snapshot_date = $1,
        completed_at = now(),
        status = 'completed',
        chains = $2,
        row_counts = $3::jsonb,
        warnings = $4::jsonb,
        source_metadata = $5::jsonb
      WHERE id = $6
    `,
    [
      snapshotDate,
      [chainConfig.chainKey],
      JSON.stringify(rowCounts),
      JSON.stringify(plan.blockers),
      JSON.stringify(sourceMetadata),
      id,
    ],
  );
  return id;
}

async function verifyImport(client, chainConfig, plan) {
  const sourceTargets = plan.acceptedCandidates.flatMap((candidate) =>
    candidate.source_rows.map((row) => ({
      canonical_key: candidate.canonical_key,
      external_store_id: row.external_store_id,
      source_item_code: row.source_item_code,
      snapshot_date: row.snapshot_date,
      store_code: row.store_code,
      store_ref: row.store_ref,
    })),
  );
  if (sourceTargets.length === 0) {
    return {
      global_barcode_aliases: 0,
      existing_global_barcode_aliases: 0,
      private_barcode_global_aliases: 0,
      regular_effective_store_prices: 0,
      safe_effective_store_prices: 0,
      effective_store_prices: 0,
      distinct_source_products: 0,
      resolved_source_product_rows: 0,
      source_products: 0,
      store_prices: 0,
    };
  }

  const result = await client.query(
    `
      WITH source_targets AS (
        SELECT *
        FROM jsonb_to_recordset($1::jsonb) AS target(
          canonical_key text,
          external_store_id text,
          source_item_code text,
          snapshot_date date,
          store_code text,
          store_ref text
        )
      ),
      resolved AS (
        SELECT
          source_targets.snapshot_date,
          source_targets.source_item_code,
          source_targets.store_code,
          source_targets.store_ref,
          source_products.id AS source_product_id,
          store_prices.id AS store_price_id,
          effective_store_prices.id AS effective_store_price_id,
          effective_store_prices.promo_status AS effective_promo_status
        FROM source_targets
        JOIN chains ON chains.chain_code = $2
        LEFT JOIN source_products
          ON source_products.chain_id = chains.id
         AND source_products.source_item_code = source_targets.source_item_code
         AND source_products.raw->>'canonical_key' = source_targets.canonical_key
        LEFT JOIN stores
          ON stores.chain_id = chains.id
         AND stores.external_store_id = source_targets.external_store_id
         AND stores.raw->>'store_ref' = source_targets.store_ref
        LEFT JOIN store_prices
          ON store_prices.source_product_id = source_products.id
         AND store_prices.store_id = stores.id
         AND store_prices.snapshot_date = source_targets.snapshot_date
        LEFT JOIN effective_store_prices
          ON effective_store_prices.store_price_id = store_prices.id
         AND effective_store_prices.promo_import_snapshot_id = store_prices.import_snapshot_id
      )
      SELECT
        count(source_product_id)::int AS source_products,
        count(source_product_id)::int AS resolved_source_product_rows,
        count(DISTINCT source_product_id)::int AS distinct_source_products,
        count(store_price_id)::int AS store_prices,
        count(effective_store_price_id)::int AS effective_store_prices,
        count(effective_store_price_id) FILTER (WHERE effective_promo_status = 'regular_price')::int AS regular_effective_store_prices,
        count(effective_store_price_id) FILTER (WHERE effective_promo_status = 'safe_effective_price')::int AS safe_effective_store_prices,
        coalesce(jsonb_agg(concat(store_ref, ':', snapshot_date::text, ':', source_item_code)) FILTER (WHERE source_product_id IS NULL), '[]'::jsonb) AS missing_sources,
        coalesce(jsonb_agg(concat(store_ref, ':', snapshot_date::text, ':', source_item_code)) FILTER (WHERE store_price_id IS NULL), '[]'::jsonb) AS missing_prices,
        coalesce(jsonb_agg(concat(store_ref, ':', snapshot_date::text, ':', source_item_code)) FILTER (WHERE effective_store_price_id IS NULL), '[]'::jsonb) AS missing_effective_prices
      FROM resolved
    `,
    [JSON.stringify(sourceTargets), chainConfig.chainCode],
  );
  const counts = result.rows[0];
  assert((counts.missing_sources ?? []).length === 0, `Missing source rows: ${(counts.missing_sources ?? []).join(", ")}.`);
  assert((counts.missing_prices ?? []).length === 0, `Missing store prices: ${(counts.missing_prices ?? []).join(", ")}.`);
  assert(
    (counts.missing_effective_prices ?? []).length === 0,
    `Missing effective prices: ${(counts.missing_effective_prices ?? []).join(", ")}.`,
  );

  const aliasTargets = plan.acceptedCandidates
    .filter((candidate) => candidate.write_barcode_global_alias)
    .map((candidate) => candidate.source_item_code);
  const existingAliasTargets = plan.acceptedCandidates
    .filter((candidate) => candidate.existing_canonical_product_id)
    .map((candidate) => candidate.source_item_code);
  const privateAliasTargets = plan.acceptedCandidates
    .filter((candidate) => !candidate.is_global_barcode)
    .map((candidate) => candidate.source_item_code);
  const aliasResult = await client.query(
    `
      SELECT
        count(DISTINCT normalized_alias) FILTER (WHERE normalized_alias = ANY($1::text[]) AND active = true)::int AS active_new_global_aliases,
        count(DISTINCT normalized_alias) FILTER (WHERE normalized_alias = ANY($1::text[]))::int AS global_aliases,
        count(DISTINCT normalized_alias) FILTER (WHERE normalized_alias = ANY($2::text[]))::int AS private_barcode_global_aliases,
        count(DISTINCT normalized_alias) FILTER (WHERE normalized_alias = ANY($3::text[]))::int AS existing_global_aliases
      FROM product_aliases
      WHERE alias_type = 'barcode'
        AND alias_creation_method = 'barcode_global'
    `,
    [aliasTargets, privateAliasTargets, existingAliasTargets],
  );
  const aliasCounts = aliasResult.rows[0];
  assert(
    aliasCounts.private_barcode_global_aliases === 0,
    `${chainConfig.chainKey} private source codes must not be written as barcode_global aliases.`,
  );
  assert(
    aliasCounts.existing_global_aliases === existingAliasTargets.length,
    `${chainConfig.chainKey} existing global barcode aliases must still point at canonical products.`,
  );
  assert(
    aliasCounts.active_new_global_aliases === 0,
    `${chainConfig.chainKey} import must not activate new barcode_global aliases.`,
  );

  return {
    active_new_global_barcode_aliases: aliasCounts.active_new_global_aliases,
    effective_store_prices: counts.effective_store_prices,
    distinct_source_products: counts.distinct_source_products,
    existing_global_barcode_aliases: aliasCounts.existing_global_aliases,
    global_barcode_aliases: aliasCounts.global_aliases,
    private_barcode_global_aliases: aliasCounts.private_barcode_global_aliases,
    regular_effective_store_prices: counts.regular_effective_store_prices,
    resolved_source_product_rows: counts.resolved_source_product_rows,
    safe_effective_store_prices: counts.safe_effective_store_prices,
    source_products: counts.distinct_source_products,
    store_prices: counts.store_prices,
  };
}

function buildResult({ databaseCounts, input, mode, options, plan }) {
  const fullDetail = options.reportDetail === "full";
  const wroteTruthRows =
    mode === "write" &&
    ["batched_store_price_upsert", "row_by_row_upsert"].includes(databaseCounts?.write_strategy);
  const acceptedExistingGlobalCanonical = plan.acceptedCandidates.filter((candidate) => candidate.existing_canonical_product_id).length;
  const acceptedGlobal = plan.acceptedCandidates.filter((candidate) => candidate.is_global_barcode).length;
  const acceptedPrivate = plan.acceptedCandidates.length - acceptedGlobal;

  return {
    artifactKind: "full_chain_catalog_import_report",
    artifactVersion: "1.0",
    capabilityFlags: {
      activeAliasesWritten: false,
      aliasActivationAllowed: false,
      canonicalProductsWritten: wroteTruthRows,
      fuzzyMatchingAllowed: false,
      liveProofPromoted: false,
      privateCodesWrittenAsBarcodeGlobalAliases: false,
      runtimePriceComparisonEligibleRows: wroteTruthRows,
      sourceProductsWritten: wroteTruthRows,
      storePricesWritten: wroteTruthRows,
    },
    counts: {
      accepted_candidates: plan.acceptedCandidates.length,
      accepted_chain_private_codes: acceptedPrivate,
      accepted_existing_global_canonical_codes: acceptedExistingGlobalCanonical,
      accepted_global_codes: acceptedGlobal,
      accepted_source_rows: sourceRowCount(plan.acceptedCandidates),
      accepted_store_prices: sourceRowCount(plan.acceptedCandidates),
      blocked_collision_codes: plan.blockedCollisionCodes.length,
      promo_rows_seen: plan.promoRows.length,
      safe_promo_rows: plan.safePromoRows.length,
      unsafe_promo_rows: plan.promoRows.length - plan.safePromoRows.length,
      rejected_rows: rejectedRowCount(plan.rejectedReasonCounts),
    },
    databaseCounts,
    generatedAt: new Date().toISOString(),
    inputRefs: {
      collision_report_ref: input.collisionReportRef,
      input_ref: input.inputRef,
      input_type: input.mode,
    },
    mode,
    policy: {
      chain_key: input.chainConfig.chainKey,
      customer_facing_cheaper_claims_enabled: true,
      customer_facing_cheaper_claims_policy:
        "accepted_exact_source_rows_are_runtime_price_comparison_eligible",
      fuzzy_matching_enabled: false,
      import_policy: input.chainConfig.importPolicy,
      private_code_alias_strategy: "source_bound_canonical_no_barcode_global_alias",
      promo_effective_price_strategy: "safe_single_item_promos_only",
      promo_status_for_regular_rows: "regular_price",
      store_id_strategy: plan.storeIdStrategy,
    },
    promoRejectedReasonCounts: plan.promoRejectedReasonCounts,
    rejectedReasonCounts: plan.rejectedReasonCounts,
    reportDetail: options.reportDetail,
    ...(fullDetail
      ? {
          acceptedCandidates: plan.acceptedCandidates,
          blockedCollisionCodes: plan.blockedCollisionCodes,
          safePromoRows: plan.safePromoRows,
        }
      : {
          acceptedCandidatesSample: plan.acceptedCandidates.slice(0, SAMPLE_LIMIT),
          blockedCollisionCodesSample: plan.blockedCollisionCodes.slice(0, SAMPLE_LIMIT),
          safePromoRowsSample: plan.safePromoRows.slice(0, SAMPLE_LIMIT),
        }),
    status:
      mode === "dry-run"
        ? "dry_run_valid"
        : mode === "verify-only"
          ? "verification_completed"
          : "write_completed",
  };
}

function normalizeStagingRows(rows, chainConfig) {
  return rows.map((row, index) => {
    const raw = isRecord(row.raw) ? row.raw : {};
    const sourceFile = nullableString(row.source_file);
    const sourceFileSnapshotDate = snapshotDateFromPriceFullFileName(sourceFile);
    const codeClassification = isRecord(row.code_classification)
      ? row.code_classification
      : isRecord(raw.code_classification)
        ? raw.code_classification
        : {};
    return {
      chain_code: nullableString(row.chain_code) ?? chainConfig.chainCode,
      chain_key: nullableString(row.chain_key) ?? chainConfig.chainKey,
      code_classification: {
        barcodeKind: nullableString(codeClassification.barcodeKind) ?? "unknown",
        isGlobalBarcode: codeClassification.isGlobalBarcode === true,
        isWeighted: codeClassification.isWeighted === true,
      },
      item_code: nullableString(row.item_code) ?? "",
      item_name: nullableString(row.item_name) ?? "",
      item_price: nullableNumber(row.item_price),
      manufacturer_name: nullableString(row.manufacturer_name),
      normalized_name: nullableString(row.normalized_name) ?? nullableString(raw.normalized_name) ?? nullableString(row.item_name) ?? "",
      price_update_date: nullableString(row.price_update_date),
      quantity_unit: nullableString(row.quantity_unit),
      quantity_value: nullableNumber(row.quantity_value),
      raw,
      snapshot_date:
        nullableString(row.snapshot_date) ??
        sourceFileSnapshotDate ??
        nullableString(raw.snapshot_date) ??
        null,
      source_file: sourceFile,
      source_row_ref:
        nullableString(row.source_row_ref) ??
        `${sourceFile ?? "staging_price_rows"}#${nullableString(row.store_code) ?? "unknown"}:${nullableString(row.item_code) ?? index}`,
      store_code: nullableString(row.store_code) ?? "",
      sub_chain_id: nullableString(row.sub_chain_id) ?? nullableString(raw.sub_chain_id),
      unit_of_measure: nullableString(row.unit_of_measure) ?? nullableString(raw.unit_of_measure),
      unit_price: nullableNumber(row.unit_price),
    };
  });
}

function normalizePromoRows(rows, chainConfig) {
  return rows.map((row) => {
    const raw = isRecord(row.raw) ? row.raw : {};
    const sourceFile = nullableString(row.source_file);
    const subChainId = nullableString(row.sub_chain_id) ?? nullableString(row.sub_chain_code) ?? nullableString(raw.sub_chain_id);
    return {
      chain_code: nullableString(row.chain_code) ?? chainConfig.chainCode,
      chain_key: nullableString(row.chain_key) ?? chainConfig.chainKey,
      club_id: nullableString(row.club_id),
      discounted_price: nullableNumber(row.discounted_price),
      discounted_price_per_mida: nullableNumber(row.discounted_price_per_mida),
      end_date: nullableString(row.end_date),
      group_id: nullableString(row.group_id),
      is_coupon: row.is_coupon === true,
      is_weighted: row.is_weighted === true,
      item_code: nullableString(row.item_code),
      item_type: nullableString(row.item_type),
      max_qty: nullableNumber(row.max_qty),
      min_no_of_item_offered: nullableNumber(row.min_no_of_item_offered),
      min_qty: nullableNumber(row.min_qty),
      promotion_description: nullableString(row.promotion_description),
      promotion_id: nullableString(row.promotion_id),
      promotion_update_time: nullableString(row.promotion_update_time),
      raw,
      reward_type: nullableString(row.reward_type),
      safe_promo_min_qty: nullableNumber(row.safe_promo_min_qty),
      safe_promo_unit_price: nullableNumber(row.safe_promo_unit_price),
      safety_reasons: Array.isArray(row.safety_reasons) ? row.safety_reasons.map(String) : [],
      safety_status: nullableString(row.safety_status) ?? "unclassified",
      source_file: sourceFile,
      start_date: nullableString(row.start_date),
      store_code: nullableString(row.store_code) ?? "",
      sub_chain_id: subChainId,
      sub_chain_code: subChainId,
    };
  });
}

function dbPromoRow(row) {
  return {
    chain_code: row.chain_code,
    chain_key: row.chain_key,
    club_id: row.club_id,
    discounted_price: nonNegativeNumberOrNull(row.discounted_price),
    discounted_price_per_mida: nonNegativeNumberOrNull(row.discounted_price_per_mida),
    end_date: row.end_date,
    group_id: row.group_id,
    is_coupon: row.is_coupon,
    is_weighted: row.is_weighted,
    item_code: row.item_code,
    item_type: row.item_type,
    max_qty: positiveNumberOrNull(row.max_qty),
    min_no_of_item_offered: nonNegativeNumberOrNull(row.min_no_of_item_offered),
    min_qty: positiveNumberOrNull(row.min_qty),
    promotion_description: row.promotion_description,
    promotion_id: row.promotion_id,
    promotion_update_time: row.promotion_update_time,
    raw: row.raw,
    reward_type: row.reward_type,
    safe_promo_min_qty: positiveNumberOrNull(row.safe_promo_min_qty),
    safe_promo_unit_price: nonNegativeNumberOrNull(row.safe_promo_unit_price),
    safety_reasons: row.safety_reasons,
    safety_status: row.safety_status,
    source_file: row.source_file,
    start_date: row.start_date,
    store_code: row.store_code,
    sub_chain_code: row.sub_chain_code,
  };
}

function createClient(options) {
  return new Client({
    connectionString: databaseUrl(options),
    ssl: pgSslConfig(),
  });
}

function databaseUrl(options) {
  assert(options.databaseUrl, `${options.write ? "--write" : "--verify-only"} requires --database-url.`);
  assertAllowedLocalImportDatabase(options.databaseUrl);
  return options.databaseUrl;
}

function assertAllowedLocalImportDatabase(databaseUrl) {
  const target = parsePostgresDatabaseTarget(databaseUrl);
  if (!ALLOWED_LOCAL_IMPORT_DATABASES.has(target.database)) {
    throw new Error(
      `Refusing full-chain catalog import DB access to database "${target.database}". Allowed local DBs: ${[
        ...ALLOWED_LOCAL_IMPORT_DATABASES,
      ].join(", ")}.`,
    );
  }
  if (!isLocalPostgresHost(target.host)) {
    throw new Error(
      `Refusing full-chain catalog import DB access to non-local Postgres host "${target.host}". Use local Postgres only.`,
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
      `Unsupported database URL for full-chain catalog import. Use a postgresql:///local_db URL, got: ${databaseUrl}`,
    );
  }
  if (parsed.protocol !== "postgresql:" && parsed.protocol !== "postgres:") {
    throw new Error(`Unsupported database protocol for full-chain catalog import: ${parsed.protocol}`);
  }
  assertNoWriteDatabaseUrlTargetOverrideParams(parsed);
  const database = decodeURIComponent(parsed.pathname.replace(/^\/+/u, ""));
  if (!database) {
    throw new Error("Full-chain catalog import database URL must include a database name.");
  }
  return {
    database,
    host: parsed.hostname || "local-socket",
  };
}

function assertNoWriteDatabaseUrlTargetOverrideParams(parsed) {
  for (const parameter of parsed.searchParams.keys()) {
    const normalized = parameter.toLowerCase();
    if (
      DISALLOWED_WRITE_DATABASE_URL_PARAMS.has(normalized) ||
      normalized.startsWith("ssl")
    ) {
      throw new Error(
        `Refusing full-chain catalog import database URL target override parameter "${parameter}". Use a plain local Postgres URL.`,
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

async function configureDatabaseSession(client) {
  await client.query("SET statement_timeout = '10min'");
}

async function acquireImportLock(client, chainConfig) {
  const result = await client.query("SELECT pg_try_advisory_xact_lock($1, $2) AS acquired", [
    IMPORT_LOCK_NAMESPACE,
    chainConfig.importLockKey,
  ]);
  assert(result.rows[0]?.acquired === true, `Another ${chainConfig.chainKey} full catalog import is already running.`);
}

function importId(chainConfig, input) {
  return sha256(
    JSON.stringify({
      chain_key: chainConfig.chainKey,
      collision_report_sha256: input.collisionReportSha256,
      input_sha256: input.inputSha256,
      import_policy: chainConfig.importPolicy,
    }),
  );
}

function hashLocalStagingInput({ chainConfig, importSnapshotId, promoRows, snapshot, stagingRows }) {
  const hash = createHash("sha256");
  hash.update(`${chainConfig.chainKey}\n${chainConfig.chainCode}\n${importSnapshotId}\n`);
  hash.update(`${JSON.stringify(snapshot)}\n`);
  hash.update(`staging_rows:${stagingRows.length}\n`);
  for (const row of stagingRows) {
    hash.update(`${JSON.stringify(row)}\n`);
  }
  hash.update(`promo_rows:${promoRows.length}\n`);
  for (const row of promoRows) {
    hash.update(`${JSON.stringify(row)}\n`);
  }
  return hash.digest("hex");
}

function sourceRowCount(candidates) {
  return candidates.reduce((sum, candidate) => sum + candidate.source_rows.length, 0);
}

function rejectedRowCount(reasonCounts) {
  return Object.entries(reasonCounts)
    .filter(([reason]) => !reason.startsWith("accepted_code_missing_"))
    .reduce((sum, [, count]) => sum + count, 0);
}

function maxDate(values) {
  const dates = values.filter(Boolean).sort();
  assert(dates.length > 0, "Cannot import full-chain catalog without accepted snapshot dates.");
  return dates.at(-1);
}

function commonValue(values) {
  const unique = [...new Set(values.filter((value) => value !== null && value !== undefined && value !== ""))];
  return unique.length === 1 ? unique[0] : null;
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

function snapshotDateFromPriceFullFileName(fileName) {
  const basename = nullableString(fileName) ? path.basename(fileName) : "";
  const match = basename.match(/(?:^|[-_])([12][0-9]{7})(?:[-_]?[0-9]{0,6})?(?=\.|[-_])/u);
  if (!match) return null;
  return compactDateToIso(match[1]);
}

function chooseStoreIdStrategy(rows) {
  const subChainsByStoreId = new Map();
  for (const row of rows) {
    const storeId = nullableString(row.store_code);
    if (!storeId) continue;
    const subChains = subChainsByStoreId.get(storeId) ?? new Set();
    subChains.add(nullableString(row.sub_chain_id) ?? "");
    subChainsByStoreId.set(storeId, subChains);
  }
  return [...subChainsByStoreId.values()].some((subChains) => subChains.size > 1)
    ? "sub_chain_store_id"
    : "store_id";
}

function externalStoreIdFor(row, storeIdStrategy) {
  const storeId = nullableString(row.store_code);
  assert(storeId, "Missing store id.");
  if (storeIdStrategy === "sub_chain_store_id") {
    const subChainId = nullableString(row.sub_chain_id) ?? "unknown";
    return `${subChainId}:${storeId}`;
  }
  return storeId;
}

function defaultStoreRef(chainConfig, externalStoreId) {
  return `store_${chainConfig.chainKey}_${externalStoreId.replace(/[^A-Za-z0-9]+/gu, "_")}`;
}

function compactDateToIso(value) {
  const year = Number(value.slice(0, 4));
  const month = Number(value.slice(4, 6));
  const day = Number(value.slice(6, 8));
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return `${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6, 8)}`;
}

function nullableString(value) {
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  return text.length > 0 ? text : null;
}

function nullableNumber(value) {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function positiveNumberOrNull(value) {
  const number = nullableNumber(value);
  return number !== null && number > 0 ? number : null;
}

function nonNegativeNumberOrNull(value) {
  const number = nullableNumber(value);
  return number !== null && number >= 0 ? number : null;
}

function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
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

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function printHelp() {
  console.log(`Usage: node scripts/db/import-full-chain-catalog.mjs --chain osher_ad (--fixture FILE | --staging-import-snapshot-id ID) --collision-report FILE [options]

Options:
  --chain osher_ad|rami_levy|tiv_taam|yohananof|mahsani_hashuk|victory|zol_vebegadol
  --fixture FILE             official_catalog_staging_report JSON
  --staging-import-snapshot-id ID
                             Read staging_price_rows and staging_promo_rows from a local DB snapshot
  --collision-report FILE    full_chain_source_code_collision_report JSON
  --database-url URL         Explicit local Postgres URL required with write/verify
  --write                    Upsert runtime catalog rows
  --verify-only              Verify previously written rows
  --report-detail full       Include every accepted candidate and blocked code
`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
