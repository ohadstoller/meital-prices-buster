import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const { Client } = pg;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WEB_ROOT = path.resolve(__dirname, "../..");
const REPO_ROOT = path.resolve(WEB_ROOT, "..");

const DEFAULT_FIXTURE_PATH = path.join(REPO_ROOT, "docs/data/mvp-canonical-seed-fixture.json");
const DEFAULT_MAPPING_CONTRACT_PATH = path.join(
  REPO_ROOT,
  "docs/data/mvp-canonical-seed-import-mapping-contract.json",
);
const DEFAULT_APPROVAL_PATH = path.join(
  REPO_ROOT,
  "docs/data/mvp-store-price-import-approval.json",
);

const SEED_ALIAS_POLICY = "inactive_candidate_only_until_evaluator_promotion";

function parseArgs(argv) {
  const options = {
    approvalPath: DEFAULT_APPROVAL_PATH,
    dbSnapshotPath: null,
    fixturePath: DEFAULT_FIXTURE_PATH,
    format: "json",
    mappingContractPath: DEFAULT_MAPPING_CONTRACT_PATH,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];

    if (arg === "--") {
      continue;
    }

    if (arg === "--format=json") {
      options.format = "json";
      continue;
    }

    if (arg === "--format") {
      const value = requireNextArg(argv, index, arg);
      if (value !== "json") {
        throw new Error(`Unsupported --format value: ${value}`);
      }
      index += 1;
      continue;
    }

    if (arg === "--fixture") {
      options.fixturePath = requireNextArg(argv, index, arg);
      index += 1;
      continue;
    }

    if (arg === "--mapping-contract") {
      options.mappingContractPath = requireNextArg(argv, index, arg);
      index += 1;
      continue;
    }

    if (arg === "--approval") {
      options.approvalPath = requireNextArg(argv, index, arg);
      index += 1;
      continue;
    }

    if (arg === "--db-snapshot") {
      options.dbSnapshotPath = requireNextArg(argv, index, arg);
      index += 1;
      continue;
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

function databaseUrl() {
  const url = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL;

  if (!url) {
    throw new Error(
      "Set TEST_DATABASE_URL or DATABASE_URL before running MVP store-price readiness report.",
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

  if (!sslRequested) {
    return undefined;
  }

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

async function loadJson(filePath) {
  return JSON.parse(await readFile(filePath, "utf8"));
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

async function loadArtifacts(options) {
  const [approval, fixture, mappingContract] = await Promise.all([
    loadJson(options.approvalPath),
    loadJson(options.fixturePath),
    loadJson(options.mappingContractPath),
  ]);

  assert(
    approval?.artifact_kind === "mvp_store_price_import_approval",
    "Unsupported store-price approval artifact: expected mvp_store_price_import_approval.",
  );
  assert(
    approval.status === "approved_for_phase1a_store_price_import",
    `Unsupported store-price approval status: ${approval.status ?? "<missing>"}.`,
  );
  assert(
    approval.price_import_id === "mvp-store-price-import-v1-first-live-subset",
    `Unsupported price import id: ${approval.price_import_id ?? "<missing>"}.`,
  );
  assert(Array.isArray(fixture.source_product_rows), "Fixture is missing source product rows.");
  assert(
    Array.isArray(mappingContract.chain_store_prerequisites),
    "Mapping contract is missing chain/store prerequisites.",
  );

  const artifacts = {
    approval,
    fixture,
    mappingContract,
    paths: {
      approvalPath: path.relative(REPO_ROOT, options.approvalPath),
      fixturePath: path.relative(REPO_ROOT, options.fixturePath),
      mappingContractPath: path.relative(REPO_ROOT, options.mappingContractPath),
    },
  };

  const plan = buildPlan(artifacts);
  return { artifacts, plan };
}

function buildPlan(artifacts) {
  const { approval, fixture, mappingContract } = artifacts;
  const scope = approval.store_price_scope;
  assert(scope?.scope_status === "approved_first_live_proof_subset", "Unsupported store-price scope.");
  assert(Array.isArray(scope.included_canonical_keys), "Store-price scope is missing included keys.");
  assert(Array.isArray(scope.excluded_canonical_keys), "Store-price scope is missing excluded keys.");

  const storesByRef = new Map(
    mappingContract.chain_store_prerequisites.map((store) => [store.store_ref, store]),
  );
  const includedKeys = new Set(scope.included_canonical_keys);
  const excludedKeys = new Set(scope.excluded_canonical_keys);
  const targetRows = fixture.source_product_rows
    .filter((row) => includedKeys.has(row.canonical_key))
    .map((row) => buildPlanRow(row, storesByRef));
  const excludedRows = fixture.source_product_rows
    .filter((row) => excludedKeys.has(row.canonical_key))
    .map((row) => buildPlanRow(row, storesByRef));

  assert(targetRows.length === approval.row_counts.store_prices, "Store-price target row count drift.");
  assert(
    excludedRows.length === scope.excluded_source_product_rows,
    "Store-price excluded source-row count drift.",
  );

  return {
    excludedRows,
    includedCanonicalKeys: [...includedKeys],
    priceImportId: approval.price_import_id,
    targetRows,
  };
}

function buildPlanRow(row, storesByRef) {
  const store = storesByRef.get(row.store_ref);
  assert(store, `Missing store prerequisite for ${row.store_ref}.`);

  return {
    canonicalKey: row.canonical_key,
    chainCode: store.chain_code,
    chainKey: row.chain_key,
    externalStoreId: store.external_store_id,
    sourceItemCode: row.source_item_code,
    storeRef: row.store_ref,
  };
}

async function loadDbSnapshot(options, plan) {
  if (options.dbSnapshotPath) {
    return {
      loadedFrom: "test_snapshot",
      ...(await loadJson(options.dbSnapshotPath)),
    };
  }

  const client = createClient();
  await client.connect();

  try {
    await configureDatabaseSession(client);
    return await loadSnapshotFromDatabase(client, plan);
  } finally {
    await client.end();
  }
}

async function configureDatabaseSession(client) {
  await client.query("SET lock_timeout = '10s'");
  await client.query("SET statement_timeout = '2min'");
}

async function loadSnapshotFromDatabase(client, plan) {
  const rows = await loadPriceRows(client, [...plan.targetRows, ...plan.excludedRows]);
  const importSnapshots = await loadImportSnapshots(client, plan.priceImportId);
  const activeSeedAliases = await loadActiveSeedAliasCount(client);

  return {
    loadedFrom: "database",
    activeSeedAliasCount: activeSeedAliases,
    importSnapshots,
    rows,
  };
}

async function loadPriceRows(client, rows) {
  const sourceItemCodes = [...new Set(rows.map((row) => row.sourceItemCode))];
  const storeRefs = [...new Set(rows.map((row) => row.storeRef))];
  const chainCodes = [...new Set(rows.map((row) => row.chainCode))];

  const result = await client.query(
    `
      SELECT
        chains.chain_code,
        chains.name AS chain_key,
        stores.external_store_id,
        stores.raw->>'store_ref' AS store_ref,
        sp.id::text AS source_product_id,
        sp.source_item_code,
        sp.source_item_name,
        sp.raw->>'canonical_key' AS canonical_key,
        pa.canonical_product_id::text AS expected_canonical_product_id,
        latest_price.canonical_product_id::text AS store_price_canonical_product_id,
        latest_price.import_snapshot_id::text AS import_snapshot_id,
        latest_price.price::text,
        latest_price.unit_price::text,
        latest_price.price_update_date::text,
        latest_price.snapshot_date::text,
        latest_price.source AS store_price_source
      FROM source_products sp
      JOIN chains ON chains.id = sp.chain_id
      JOIN stores
        ON stores.chain_id = chains.id
       AND stores.raw->>'store_ref' = sp.raw->>'store_ref'
      LEFT JOIN product_aliases pa
        ON pa.normalized_alias = sp.source_item_code
       AND pa.alias_type = 'barcode'
       AND pa.alias_creation_method = 'barcode_global'
       AND pa.active = false
       AND pa.source_product_id IS NULL
       AND pa.reasons->>'seed_policy' = $4
      LEFT JOIN LATERAL (
        SELECT *
        FROM store_prices
        WHERE store_prices.source_product_id = sp.id
          AND store_prices.store_id = stores.id
        ORDER BY store_prices.snapshot_date DESC, store_prices.imported_at DESC
        LIMIT 1
      ) latest_price ON true
      WHERE chains.chain_code = ANY($1::text[])
        AND stores.raw->>'store_ref' = ANY($2::text[])
        AND sp.source_item_code = ANY($3::text[])
      ORDER BY sp.raw->>'canonical_key' ASC, stores.raw->>'store_ref' ASC
    `,
    [chainCodes, storeRefs, sourceItemCodes, SEED_ALIAS_POLICY],
  );

  return result.rows.map(normalizePriceRow);
}

async function loadImportSnapshots(client, priceImportId) {
  const result = await client.query(
    `
      SELECT
        id::text,
        snapshot_date::text,
        status,
        row_counts,
        source_metadata
      FROM import_snapshots
      WHERE source = 'portal'
        AND source_metadata->>'price_import_id' = $1
      ORDER BY id ASC
    `,
    [priceImportId],
  );

  return result.rows.map((row) => ({
    id: row.id,
    rowCounts: row.row_counts,
    snapshotDate: row.snapshot_date,
    sourceFiles: row.source_metadata?.source_files ?? [],
    status: row.status,
  }));
}

async function loadActiveSeedAliasCount(client) {
  const result = await client.query(
    `
      SELECT count(*)::int AS count
      FROM product_aliases
      WHERE alias_type = 'barcode'
        AND alias_creation_method = 'barcode_global'
        AND reasons->>'seed_policy' = $1
        AND active = true
    `,
    [SEED_ALIAS_POLICY],
  );

  return Number(result.rows[0]?.count ?? 0);
}

function normalizePriceRow(row) {
  return {
    canonicalKey: row.canonical_key,
    chainCode: row.chain_code,
    chainKey: row.chain_key,
    expectedCanonicalProductId: row.expected_canonical_product_id,
    externalStoreId: row.external_store_id,
    importSnapshotId: row.import_snapshot_id,
    price: nullableNumber(row.price),
    priceUpdateDate: row.price_update_date,
    snapshotDate: row.snapshot_date,
    sourceItemCode: row.source_item_code,
    sourceItemName: row.source_item_name,
    sourceProductId: row.source_product_id,
    storePriceCanonicalProductId: row.store_price_canonical_product_id,
    storePriceSource: row.store_price_source,
    storeRef: row.store_ref,
    unitPrice: nullableNumber(row.unit_price),
  };
}

function nullableNumber(value) {
  if (value === null || value === undefined) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function buildReport({ artifacts, plan, snapshot }) {
  const targetIndex = keyRows(plan.targetRows);
  const rowsByKey = groupRowsByPlanKey(snapshot.rows ?? []);
  const includedRows = rowsForPlan(plan.targetRows, rowsByKey);
  const excludedRows = rowsForPlan(plan.excludedRows, rowsByKey);
  const sourceFiles = uniqueSourceFiles(snapshot.importSnapshots ?? []);
  const invalidReasons = collectInvalidReasons({
    artifacts,
    excludedRows,
    includedRows,
    plan,
    snapshot,
    targetIndex,
  });

  return {
    artifactKind: "mvp_store_price_readiness_report",
    artifactVersion: "1.0",
    mode: "read-only",
    status:
      invalidReasons.length === 0
        ? "blocked_store_price_mapping_verified"
        : "invalid_store_price_mapping",
    priceImportId: plan.priceImportId,
    approvalArtifact: artifacts.paths.approvalPath,
    fixtureArtifact: artifacts.paths.fixturePath,
    mappingContractArtifact: artifacts.paths.mappingContractPath,
    dbSnapshot: {
      loadedFrom: snapshot.loadedFrom,
      importSnapshotCount: (snapshot.importSnapshots ?? []).length,
      activeSeedAliasCount: snapshot.activeSeedAliasCount ?? 0,
    },
    proofScope: {
      includedCanonicalKeys: plan.includedCanonicalKeys,
      excludedCanonicalKeys: artifacts.approval.store_price_scope.excluded_canonical_keys,
      targetStorePriceRows: plan.targetRows.length,
      excludedSourceRows: plan.excludedRows.length,
    },
    counts: {
      includedSourceRowsFound: includedRows.filter((row) => row !== null).length,
      includedStorePricesFound: includedRows.filter((row) => row?.price !== null).length,
      excludedSourceRowsFound: excludedRows.filter((row) => row !== null).length,
      excludedStorePricesFound: excludedRows.filter((row) => row?.price !== null).length,
      canonicalCacheMismatches: includedRows.filter(
        (row) =>
          row?.price !== null &&
          row?.storePriceCanonicalProductId !== row?.expectedCanonicalProductId,
      ).length,
      missingIncludedPlanRows: missingPlanKeys(targetIndex, rowsByKey).length,
      sourceFiles: sourceFiles.length,
    },
    freshness: {
      importSnapshotDates: uniqueStrings(
        (snapshot.importSnapshots ?? []).map((row) => row.snapshotDate).filter(Boolean),
      ),
      storePriceSnapshotDates: uniqueStrings(
        includedRows.map((row) => row?.snapshotDate).filter(Boolean),
      ),
      sourceFileSnapshotDates: uniqueStrings(
        sourceFiles.map((file) => file.snapshotDate).filter(Boolean),
      ),
      priceUpdateDateRange: dateRange(
        includedRows.map((row) => row?.priceUpdateDate).filter(Boolean),
      ),
    },
    sourceFiles,
    missingIncludedPlanRows: missingPlanKeys(targetIndex, rowsByKey),
    sampleRows: includedRows
      .filter((row) => row?.price !== null)
      .slice(0, 6)
      .map((row) => ({
        canonicalKey: row.canonicalKey,
        chainCode: row.chainCode,
        price: row.price,
        snapshotDate: row.snapshotDate,
        sourceItemCode: row.sourceItemCode,
        storeRef: row.storeRef,
      })),
    capabilityFlags: {
      storePricesAvailable: invalidReasons.length === 0,
      livePriceComparisonReady: false,
      liveProofReady: false,
      activeAliasesPromoted: false,
      runtimeMatchingEnabled: false,
      ocrEnabled: false,
    },
    blockers: [
      "price_aware_db_evaluator_not_run_after_store_price_import",
      "live_price_comparison_still_blocked",
      "live_proof_still_blocked",
      "active_aliases_still_blocked",
      "ocr_parser_not_accepted",
    ],
    invalidReasons,
    exitPolicy: {
      expectedCurrentState: "blocked_valid_store_price_mapping",
      exitCode: invalidReasons.length === 0 ? 0 : 1,
      failureReasons: invalidReasons,
    },
  };
}

function keyRows(rows) {
  return rows.map((row) => planKey(row.storeRef, row.sourceItemCode));
}

function groupRowsByPlanKey(rows) {
  const grouped = new Map();

  for (const row of rows) {
    const key = planKey(row.storeRef, row.sourceItemCode);
    const existing = grouped.get(key) ?? [];
    existing.push(row);
    grouped.set(key, existing);
  }

  return grouped;
}

function rowsForPlan(planRows, rowsByKey) {
  return planRows.map((row) => {
    const rows = rowsByKey.get(planKey(row.storeRef, row.sourceItemCode)) ?? [];
    return rows.length === 1 ? rows[0] : null;
  });
}

function missingPlanKeys(planKeys, rowsByKey) {
  return planKeys.filter((key) => !rowsByKey.has(key));
}

function planKey(storeRef, sourceItemCode) {
  return `${storeRef}:${sourceItemCode}`;
}

function uniqueSourceFiles(importSnapshots) {
  const files = new Map();

  for (const snapshot of importSnapshots) {
    for (const file of snapshot.sourceFiles ?? []) {
      files.set(file.fileName, file);
    }
  }

  return [...files.values()].sort((left, right) =>
    String(left.fileName).localeCompare(String(right.fileName)),
  );
}

function collectInvalidReasons(input) {
  const { artifacts, excludedRows, includedRows, plan, snapshot, targetIndex } = input;
  const reasons = [];
  const rowsByKey = groupRowsByPlanKey(snapshot.rows ?? []);

  for (const key of targetIndex) {
    const rows = rowsByKey.get(key) ?? [];
    if (rows.length === 0) {
      reasons.push(`missing_included_source_row:${key}`);
    }
    if (rows.length > 1) {
      reasons.push(`duplicate_included_source_row:${key}`);
    }
  }

  for (const key of keyRows(plan.excludedRows)) {
    const rows = rowsByKey.get(key) ?? [];
    if (rows.length === 0) {
      reasons.push(`missing_excluded_source_row:${key}`);
    }
    if (rows.length > 1) {
      reasons.push(`duplicate_excluded_source_row:${key}`);
    }
  }

  for (const row of includedRows) {
    if (!row) continue;
    const key = planKey(row.storeRef, row.sourceItemCode);
    if (row.price === null) {
      reasons.push(`missing_included_store_price:${key}`);
    }
    if (row.storePriceSource !== null && row.storePriceSource !== "portal") {
      reasons.push(`unexpected_store_price_source:${key}:${row.storePriceSource}`);
    }
    if (
      row.price !== null &&
      row.storePriceCanonicalProductId !== row.expectedCanonicalProductId
    ) {
      reasons.push(`canonical_cache_mismatch:${key}`);
    }
  }

  for (const row of excludedRows) {
    if (row?.price !== null) {
      reasons.push(`excluded_store_price_present:${planKey(row.storeRef, row.sourceItemCode)}`);
    }
  }

  if ((snapshot.importSnapshots ?? []).length !== 1) {
    reasons.push(`portal_import_snapshot_count:${(snapshot.importSnapshots ?? []).length}`);
  }

  for (const importSnapshot of snapshot.importSnapshots ?? []) {
    if (importSnapshot.status !== "completed") {
      reasons.push(`portal_import_snapshot_status:${importSnapshot.status ?? "missing"}`);
    }
  }

  if ((snapshot.activeSeedAliasCount ?? 0) !== 0) {
    reasons.push(`active_seed_aliases_present:${snapshot.activeSeedAliasCount}`);
  }

  const sourceFiles = uniqueSourceFiles(snapshot.importSnapshots ?? []);
  const expectedSourceFileCount = uniqueStrings(plan.targetRows.map((row) => row.storeRef)).length;
  if (sourceFiles.length !== expectedSourceFileCount) {
    reasons.push(`source_file_count:expected_${expectedSourceFileCount}:actual_${sourceFiles.length}`);
  }

  const importSnapshotDates = uniqueStrings(
    (snapshot.importSnapshots ?? []).map((row) => row.snapshotDate).filter(Boolean),
  );
  const sourceFileSnapshotDates = uniqueStrings(
    sourceFiles.map((file) => file.snapshotDate).filter(Boolean),
  );
  const storePriceSnapshotDates = uniqueStrings(
    includedRows.map((row) => row?.snapshotDate).filter(Boolean),
  );

  for (const date of sourceFileSnapshotDates) {
    if (!importSnapshotDates.includes(date)) {
      reasons.push(`source_file_snapshot_date_not_in_import_snapshot:${date}`);
    }
  }

  for (const date of storePriceSnapshotDates) {
    if (!sourceFileSnapshotDates.includes(date)) {
      reasons.push(`store_price_snapshot_date_not_in_source_files:${date}`);
    }
  }

  const importRowCounts = (snapshot.importSnapshots ?? [])[0]?.rowCounts ?? {};
  if (Number(importRowCounts.selected_source_products) !== plan.targetRows.length) {
    reasons.push(
      `import_snapshot_selected_source_count:expected_${plan.targetRows.length}:actual_${importRowCounts.selected_source_products ?? "missing"}`,
    );
  }
  if (Number(importRowCounts.store_prices) !== artifacts.approval.row_counts.store_prices) {
    reasons.push(
      `import_snapshot_store_price_count:expected_${artifacts.approval.row_counts.store_prices}:actual_${importRowCounts.store_prices ?? "missing"}`,
    );
  }

  return uniqueStrings(reasons);
}

function dateRange(values) {
  const sorted = uniqueStrings(values).sort();
  return {
    min: sorted[0] ?? null,
    max: sorted.at(-1) ?? null,
  };
}

function uniqueStrings(values) {
  return [...new Set(values)];
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const { artifacts, plan } = await loadArtifacts(options);
  const snapshot = await loadDbSnapshot(options, plan);
  const report = buildReport({ artifacts, plan, snapshot });

  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  process.exitCode = report.exitPolicy.exitCode;
}

main().catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
