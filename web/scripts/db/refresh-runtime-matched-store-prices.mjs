#!/usr/bin/env node

import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import pg from "pg";

const { Client } = pg;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "../../..");
const DEFAULT_STORE_PRICE_APPROVAL_PATH = path.join(
  REPO_ROOT,
  "docs/data/mvp-store-price-import-approval.json",
);

const REFRESH_POLICY = "runtime_matched_store_price_refresh_2026_06_19";
const REFRESH_LOCK_NAMESPACE = 539062602;
const REFRESH_LOCK_KEY = 7;
const MATCHED_SOURCE_PRICE_MISSING = "matched_source_price_missing";

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const artifacts = loadArtifacts(options);
  const candidateCodes = extractCandidateCodesFromScan(artifacts.scanResponse);
  const client = createClient();

  await client.connect();
  try {
    await configureDatabaseSession(client);
    const dbContext = await loadDbContext(client, candidateCodes);
    const plan = buildRefreshPlan(candidateCodes, dbContext, artifacts.storePriceApproval);

    if (!options.write) {
      process.stdout.write(
        `${JSON.stringify(buildResult({ artifacts, candidateCodes, dbContext, mode: "dry-run", plan }), null, 2)}\n`,
      );
      return;
    }

    await client.query("BEGIN");
    try {
      await acquireRefreshLock(client);
      const writeResult = await writeAcceptedRows(client, dbContext, plan);
      await client.query("COMMIT");
      process.stdout.write(
        `${JSON.stringify(
          buildResult({ artifacts, candidateCodes, dbContext, mode: "write", plan, writeResult }),
          null,
          2,
        )}\n`,
      );
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }
  } finally {
    await client.end();
  }
}

function parseArgs(argv) {
  const options = {
    scanResponsePath: null,
    storePriceApprovalPath: DEFAULT_STORE_PRICE_APPROVAL_PATH,
    write: false,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--") continue;

    if (arg === "--scan-response") {
      options.scanResponsePath = path.resolve(requireNextArg(argv, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--store-price-approval") {
      options.storePriceApprovalPath = path.resolve(requireNextArg(argv, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--write") {
      options.write = true;
      continue;
    }

    if (arg === "--help" || arg === "-h") {
      printHelp();
      process.exit(0);
    }

    throw new Error(`Unsupported argument: ${arg}`);
  }

  if (!options.scanResponsePath) {
    throw new Error("--scan-response is required.");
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

function loadArtifacts(options) {
  const scanResponse = JSON.parse(loadText(options.scanResponsePath));
  const storePriceApproval = JSON.parse(loadText(options.storePriceApprovalPath));
  validateScanResponseArtifact(scanResponse);
  validateStorePriceApproval(storePriceApproval);
  return {
    paths: {
      scanResponsePath: repoRelativeOrSanitized(options.scanResponsePath),
      storePriceApprovalPath: repoRelativeOrSanitized(options.storePriceApprovalPath),
    },
    scanResponse,
    storePriceApproval,
  };
}

function validateScanResponseArtifact(scanResponse) {
  assert(Array.isArray(scanResponse?.unmatchedProducts), "Scan response must include unmatchedProducts[].");
  assert(
    scanResponse.capabilityFlags?.runtimeCandidateMatchingEnabled === true,
    "Scan response must come from runtime-candidate matching enabled mode.",
  );
  assert(
    scanResponse.capabilityFlags?.storePricesAvailable === true,
    "Scan response must have storePricesAvailable=true before price refresh.",
  );
  assert(scanResponse.intake?.ocrAttempted === true, "Scan response must come from OCR image intake.");
}

function validateStorePriceApproval(approval) {
  assert(
    approval?.artifact_kind === "mvp_store_price_import_approval",
    "Store-price approval input must be mvp_store_price_import_approval.",
  );
  assert(
    approval.store_price_scope?.scope_status === "approved_first_live_proof_subset",
    "Store-price approval must describe the approved first live proof subset.",
  );
  assert(
    Array.isArray(approval.store_price_scope.excluded_canonical_keys),
    "Store-price approval must include excluded canonical keys.",
  );
}

function extractCandidateCodesFromScan(scanResponse) {
  const codes = scanResponse.unmatchedProducts
    .filter((row) => row?.reason === MATCHED_SOURCE_PRICE_MISSING)
    .map((row) => nullableString(row.barcode ?? row.sourceCode))
    .filter((code) => code && /^\d{8,14}$/u.test(code));
  return [...new Set(codes)].sort();
}

async function loadDbContext(client, candidateCodes) {
  const latestSnapshot = await loadLatestPortalStagingSnapshot(client);
  const evidenceByCode = {};
  for (const itemCode of candidateCodes) {
    evidenceByCode[itemCode] = await loadEvidenceForCode(client, itemCode, latestSnapshot.id);
  }
  return {
    latestSnapshot,
    evidenceByCode,
  };
}

async function loadLatestPortalStagingSnapshot(client) {
  const result = await client.query(`
    SELECT id::text, snapshot_date::text
    FROM import_snapshots
    WHERE source = 'portal'
      AND status = 'completed'
      AND COALESCE((row_counts->>'staging_rows')::int, 0) > 0
    ORDER BY id DESC
    LIMIT 1
  `);
  assert(result.rowCount === 1, "Expected a latest completed portal staging snapshot.");
  return result.rows[0];
}

async function loadEvidenceForCode(client, itemCode, latestSnapshotId) {
  const stagingRows = await loadLatestStagingRows(client, itemCode, latestSnapshotId);
  const sourceRows = await loadSourceRows(client, itemCode);
  const priceRows = await loadTargetPriceRows(client, itemCode, latestSnapshotId);
  const rows = [];

  for (const stagingRow of stagingRows) {
    const sourceCandidates = sourceRows.filter((row) => row.chain_code === stagingRow.chain_code);
    const storeCandidates = await loadSelectedStore(client, stagingRow.chain_code, stagingRow.store_code);
    rows.push({
      itemCode,
      stagingRow,
      sourceCandidates,
      storeCandidates,
      targetPriceRows: priceRows.filter(
        (row) =>
          row.chain_code === stagingRow.chain_code &&
          row.external_store_id === stagingRow.store_code,
      ),
    });
  }

  return {
    rows,
    sourceRows,
    stagingRows,
  };
}

async function loadLatestStagingRows(client, itemCode, latestSnapshotId) {
  const result = await client.query(
    `
      SELECT
        import_snapshot_id::text,
        source_file,
        chain_key,
        chain_code,
        store_code,
        item_code,
        item_name,
        item_price::float8 AS item_price,
        unit_price::float8 AS unit_price,
        price_update_date::text AS price_update_date
      FROM staging_price_rows
      WHERE import_snapshot_id = $1
        AND item_code = $2
      ORDER BY chain_code, store_code
    `,
    [latestSnapshotId, itemCode],
  );
  return result.rows;
}

async function loadSourceRows(client, itemCode) {
  const result = await client.query(
    `
      SELECT
        source_products.id::text,
        chains.chain_code,
        source_products.source_item_code,
        source_products.source_item_name,
        source_products.raw->>'canonical_key' AS canonical_key,
        source_products.barcode_kind,
        ARRAY_REMOVE(ARRAY_AGG(DISTINCT product_aliases.canonical_product_id::text), NULL) AS alias_canonical_ids,
        ARRAY_REMOVE(ARRAY_AGG(DISTINCT store_prices.canonical_product_id::text), NULL) AS price_canonical_ids
      FROM source_products
      JOIN chains ON chains.id = source_products.chain_id
      LEFT JOIN product_aliases ON product_aliases.source_product_id = source_products.id
      LEFT JOIN store_prices ON store_prices.source_product_id = source_products.id
      WHERE source_products.source_item_code = $1
      GROUP BY
        source_products.id,
        chains.chain_code,
        source_products.source_item_code,
        source_products.source_item_name,
        source_products.raw->>'canonical_key',
        source_products.barcode_kind
      ORDER BY chains.chain_code, source_products.id::int
    `,
    [itemCode],
  );
  return result.rows;
}

async function loadSelectedStore(client, chainCode, externalStoreId) {
  const result = await client.query(
    `
      SELECT stores.id::text, chains.chain_code, stores.external_store_id
      FROM stores
      JOIN chains ON chains.id = stores.chain_id
      WHERE chains.chain_code = $1
        AND stores.external_store_id = $2
      ORDER BY stores.id::int
    `,
    [chainCode, externalStoreId],
  );
  return result.rows;
}

async function loadTargetPriceRows(client, itemCode, latestSnapshotId) {
  const result = await client.query(
    `
      SELECT
        chains.chain_code,
        stores.external_store_id,
        store_prices.id::text,
        store_prices.source_product_id::text,
        store_prices.canonical_product_id::text,
        store_prices.price::float8,
        store_prices.unit_price::float8,
        store_prices.price_update_date::text,
        store_prices.snapshot_date::text
      FROM store_prices
      JOIN stores ON stores.id = store_prices.store_id
      JOIN chains ON chains.id = stores.chain_id
      JOIN source_products ON source_products.id = store_prices.source_product_id
      WHERE source_products.source_item_code = $1
        AND store_prices.snapshot_date = (
          SELECT snapshot_date FROM import_snapshots WHERE id = $2
        )
      ORDER BY chains.chain_code, stores.external_store_id, store_prices.imported_at DESC
    `,
    [itemCode, latestSnapshotId],
  );
  return result.rows;
}

function buildRefreshPlan(candidateCodes, dbContext, storePriceApproval) {
  validateStorePriceApproval(storePriceApproval);
  const excludedCanonicalKeys = new Set(storePriceApproval.store_price_scope.excluded_canonical_keys);
  const decisions = candidateCodes.flatMap((itemCode) => {
    const evidence = dbContext.evidenceByCode[itemCode];
    if (!evidence || evidence.rows.length === 0) {
      return [buildMissingEvidenceDecision(itemCode, "missing_latest_staging_row")];
    }
    return evidence.rows.map((rowEvidence) =>
      buildRowDecision(rowEvidence, dbContext.latestSnapshot, excludedCanonicalKeys),
    );
  });

  const acceptedRows = decisions.filter((decision) => decision.write_decision === "accepted_for_write");
  const noopRows = decisions.filter(
    (decision) => decision.write_decision === "accepted_existing_row_already_current",
  );
  const blockedRows = decisions.filter((decision) => decision.write_decision === "blocked_no_write");

  return {
    acceptedRows,
    blockedRows,
    decisions,
    noopRows,
    blockers: [
      ...new Set(blockedRows.flatMap((decision) => decision.blockers)),
      "evaluator_required_before_runtime_candidate_release_gate",
      "canonical_source_alias_fuzzy_gates_unchanged",
    ],
  };
}

function buildMissingEvidenceDecision(itemCode, blocker) {
  return {
    item_code: itemCode,
    chain_key: null,
    store_code: null,
    item_name: null,
    staged_price: null,
    staged_unit_price: null,
    staged_price_update_date: null,
    target_snapshot_date: null,
    dbEvidence: null,
    writePayload: null,
    write_decision: "blocked_no_write",
    blockers: [blocker],
  };
}

function buildRowDecision(rowEvidence, latestSnapshot, excludedCanonicalKeys = new Set()) {
  const blockers = [];
  const { stagingRow, sourceCandidates, storeCandidates, targetPriceRows } = rowEvidence;
  const sourceCandidateIds = uniqueNonNull(sourceCandidates.map((row) => row.id));
  const canonicalIds = uniqueNonNull(
    sourceCandidates.flatMap((row) => [
      row.canonical_product_id,
      ...(row.alias_canonical_ids ?? []),
      ...(row.price_canonical_ids ?? []),
    ]),
  );
  const canonicalKeys = uniqueNonNull(sourceCandidates.map((row) => row.canonical_key));

  if (sourceCandidateIds.length !== 1) blockers.push("expected_one_existing_source_product");
  if (canonicalIds.length !== 1) blockers.push("expected_one_existing_canonical_identity");
  if (storeCandidates.length !== 1) blockers.push("expected_one_selected_store");
  if (!validMoney(stagingRow.item_price)) blockers.push("invalid_staged_item_price");
  if (!validMoney(stagingRow.unit_price)) blockers.push("invalid_staged_unit_price");
  if (canonicalKeys.some((key) => excludedCanonicalKeys.has(key))) {
    blockers.push("store_price_scope_excluded_canonical_key");
  }

  const sourceProductId = sourceCandidateIds.length === 1 ? sourceCandidateIds[0] : null;
  const canonicalProductId = canonicalIds.length === 1 ? canonicalIds[0] : null;
  const storeId = storeCandidates.length === 1 ? storeCandidates[0].id : null;
  const price = Number(stagingRow.item_price);
  const unitPrice = Number(stagingRow.unit_price);
  const targetPrice = targetPriceRows.find(
    (row) =>
      row.chain_code === stagingRow.chain_code &&
      row.external_store_id === stagingRow.store_code &&
      row.source_product_id === sourceProductId &&
      row.canonical_product_id === canonicalProductId,
  );
  const wouldBeNoop =
    targetPrice &&
    numbersEqual(targetPrice.price, price) &&
    numbersEqual(targetPrice.unit_price, unitPrice) &&
    nullableString(targetPrice.price_update_date) === nullableString(stagingRow.price_update_date);

  return {
    item_code: stagingRow.item_code,
    chain_key: stagingRow.chain_key,
    store_code: stagingRow.store_code,
    item_name: stagingRow.item_name,
    source_file: stagingRow.source_file,
    staged_price: validMoney(stagingRow.item_price) ? price : null,
    staged_unit_price: validMoney(stagingRow.unit_price) ? unitPrice : null,
    staged_price_update_date: stagingRow.price_update_date,
    target_snapshot_date: latestSnapshot.snapshot_date,
    dbEvidence: {
      canonical_candidates: canonicalIds,
      canonical_keys: canonicalKeys,
      existing_target_snapshot_price: targetPrice ?? null,
      selected_store_ids: storeCandidates.map((row) => row.id),
      source_product_ids: sourceCandidateIds,
    },
    writePayload:
      blockers.length === 0
        ? {
            canonical_product_id: canonicalProductId,
            price,
            price_update_date: stagingRow.price_update_date,
            source_product_id: sourceProductId,
            store_id: storeId,
            unit_price: unitPrice,
          }
        : null,
    write_decision:
      blockers.length === 0
        ? wouldBeNoop
          ? "accepted_existing_row_already_current"
          : "accepted_for_write"
        : "blocked_no_write",
    blockers,
  };
}

async function writeAcceptedRows(client, dbContext, plan) {
  const rows = plan.acceptedRows.filter((decision) => decision.write_decision === "accepted_for_write");
  if (rows.length === 0) {
    return {
      rowsWritten: 0,
      strategy: "no_accepted_rows",
    };
  }

  for (const decision of rows) {
    await client.query(
      `
        INSERT INTO store_prices
          (store_id, source_product_id, canonical_product_id, import_snapshot_id, price, unit_price, price_update_date, snapshot_date, source)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'portal')
        ON CONFLICT (store_id, source_product_id, snapshot_date) DO UPDATE SET
          canonical_product_id = EXCLUDED.canonical_product_id,
          import_snapshot_id = EXCLUDED.import_snapshot_id,
          price = EXCLUDED.price,
          unit_price = EXCLUDED.unit_price,
          price_update_date = EXCLUDED.price_update_date,
          source = 'portal',
          imported_at = now()
      `,
      [
        decision.writePayload.store_id,
        decision.writePayload.source_product_id,
        decision.writePayload.canonical_product_id,
        dbContext.latestSnapshot.id,
        decision.writePayload.price,
        decision.writePayload.unit_price,
        decision.writePayload.price_update_date,
        decision.target_snapshot_date,
      ],
    );
  }

  return {
    rowsWritten: rows.length,
    strategy: "row_by_row_runtime_matched_store_price_upsert",
  };
}

function buildResult({ artifacts, candidateCodes, dbContext, mode, plan, writeResult = null }) {
  const rowsWritten = writeResult?.rowsWritten ?? 0;
  return {
    artifactKind: "runtime_matched_store_price_refresh_report",
    artifactVersion: "1.0",
    mode,
    status:
      mode === "write"
        ? rowsWritten > 0
          ? "write_completed"
          : "write_noop_no_accepted_rows"
        : "dry_run_valid",
    generatedAt: new Date().toISOString(),
    inputRefs: {
      scanResponse: artifacts.paths.scanResponsePath,
      storePriceApproval: artifacts.paths.storePriceApprovalPath,
      latestPortalSnapshotId: dbContext.latestSnapshot.id,
      latestPortalSnapshotDate: dbContext.latestSnapshot.snapshot_date,
    },
    policy: {
      refresh_policy: REFRESH_POLICY,
      candidate_source: "runtime_scan_matched_source_price_missing_rows",
      source_truth_writes_allowed: false,
      alias_writes_allowed: false,
      fuzzy_promotion_allowed: false,
      arbitrary_hebrew_receipt_support_claimed: false,
    },
    counts: {
      scan_matched_source_price_missing_rows: candidateCodes.length,
      unique_item_codes: candidateCodes.length,
      accepted_existing_noop_rows: plan.noopRows.length,
      accepted_write_rows: plan.acceptedRows.length,
      blocked_rows: plan.blockedRows.length,
      rows_written: rowsWritten,
    },
    candidateCodes,
    decisions: plan.decisions,
    blockers: plan.blockers,
    capabilityFlags: {
      aliasActivationAllowed: false,
      canonicalWritesAllowed: false,
      fuzzyMatchingAllowed: false,
      liveProofPromoted: false,
      productAliasesWritten: false,
      sourceProductsWritten: false,
      sourceTruthWritesAllowed: false,
      storePricesWritten: mode === "write" && rowsWritten > 0,
    },
    writeResult,
  };
}

function databaseUrl() {
  const url = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      "Set TEST_DATABASE_URL or DATABASE_URL before running runtime-matched store-price refresh.",
    );
  }
  return url;
}

function createClient() {
  return new Client({
    connectionString: databaseUrl(),
    ssl: pgSslConfig(),
  });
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

async function configureDatabaseSession(client) {
  await client.query("SET lock_timeout = '10s'");
  await client.query("SET statement_timeout = '5min'");
}

async function acquireRefreshLock(client) {
  await client.query("SELECT pg_advisory_xact_lock($1, $2)", [
    REFRESH_LOCK_NAMESPACE,
    REFRESH_LOCK_KEY,
  ]);
}

function loadText(filePath) {
  assert(existsSync(filePath), `Missing input file: ${repoRelativeOrSanitized(filePath)}`);
  return readFileSync(filePath, "utf8");
}

function validMoney(value) {
  return Number.isFinite(Number(value)) && Number(value) >= 0;
}

function numbersEqual(left, right) {
  if (left === null || left === undefined || right === null || right === undefined) {
    return left === right;
  }
  return Math.round(Number(left) * 100) === Math.round(Number(right) * 100);
}

function nullableString(value) {
  if (value === null || value === undefined || value === "") return null;
  return String(value);
}

function uniqueNonNull(values) {
  return [...new Set(values.filter((value) => value !== null && value !== undefined && value !== ""))];
}

function repoRelativeOrSanitized(filePath) {
  const absolutePath = path.resolve(filePath);
  const relativePath = path.relative(REPO_ROOT, absolutePath);
  if (!relativePath.startsWith("..") && !path.isAbsolute(relativePath)) {
    return relativePath;
  }
  return "local_tmp_sanitized_input";
}

function printHelp() {
  console.log(`Usage: pnpm --dir web db:refresh:runtime-matched-store-prices -- --scan-response FILE [--write]

Consumes a runtime /api/scan response and refreshes current store_prices only
for OCR rows that matched an existing source identity but were blocked because
current selected-store prices were missing. Default mode is dry-run.`);
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

export const __testExports = {
  buildRefreshPlan,
  buildRowDecision,
  extractCandidateCodesFromScan,
  validateScanResponseArtifact,
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  });
}
