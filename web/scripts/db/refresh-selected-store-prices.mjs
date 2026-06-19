#!/usr/bin/env node

import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import pg from "pg";

const { Client } = pg;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "../../..");

const DEFAULT_REVIEW_QUEUES_PATH = path.join(
  REPO_ROOT,
  "docs/data/selected-store-review-queues-2026-06-19.json",
);
const DEFAULT_STORE_PRICE_APPROVAL_PATH = path.join(
  REPO_ROOT,
  "docs/data/mvp-store-price-import-approval.json",
);

const REFRESH_POLICY = "selected_store_price_refresh_2026_06_19";
const REFRESH_LOCK_NAMESPACE = 539062602;
const REFRESH_LOCK_KEY = 6;

const SELECTED_CHAIN_CODES = {
  rami_levy: "7290058140886",
  shufersal: "7290027600007",
};

const REQUIRED_DISABLED_FLAGS = [
  "aliasActivationAllowed",
  "canonicalWritesAllowed",
  "fuzzyMatchingAllowed",
  "liveProofPromoted",
  "productAliasesWritten",
  "sourceProductsWritten",
  "sourceTruthWritesAllowed",
  "storePricesWritten",
];

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const artifacts = loadArtifacts(options);
  const client = createClient();

  await client.connect();
  try {
    await configureDatabaseSession(client);
    const dbContext = await loadDbContext(client, artifacts.reviewQueues);
    const plan = buildRefreshPlan(artifacts.reviewQueues, dbContext, artifacts.storePriceApproval);

    if (!options.write) {
      process.stdout.write(
        `${JSON.stringify(buildResult({ artifacts, dbContext, mode: "dry-run", plan }), null, 2)}\n`,
      );
      return;
    }

    await client.query("BEGIN");
    try {
      await acquireRefreshLock(client);
      const writeResult = await writeAcceptedRefreshRows(client, artifacts.reviewQueues, plan);
      await client.query("COMMIT");
      process.stdout.write(
        `${JSON.stringify(
          buildResult({ artifacts, dbContext, mode: "write", plan, writeResult }),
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
    reviewQueuesPath: DEFAULT_REVIEW_QUEUES_PATH,
    storePriceApprovalPath: DEFAULT_STORE_PRICE_APPROVAL_PATH,
    write: false,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--") continue;

    if (arg === "--review-queues") {
      options.reviewQueuesPath = path.resolve(requireNextArg(argv, index, arg));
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
  const reviewQueues = JSON.parse(loadText(options.reviewQueuesPath));
  const storePriceApproval = JSON.parse(loadText(options.storePriceApprovalPath));
  validateReviewQueueArtifact(reviewQueues);
  validateStorePriceApproval(storePriceApproval);
  return {
    paths: {
      reviewQueuesPath: repoRelativeOrSanitized(options.reviewQueuesPath),
      storePriceApprovalPath: repoRelativeOrSanitized(options.storePriceApprovalPath),
    },
    reviewQueues,
    storePriceApproval,
  };
}

function validateReviewQueueArtifact(reviewQueues) {
  assert(
    reviewQueues?.artifactKind === "selected_store_review_queue_report",
    "Review queue input must be selected_store_review_queue_report.",
  );
  assert(
    reviewQueues.detailStatus?.storePriceRefresh ===
      "review_rows_materialized_from_full_report",
    "Store-price refresh rows must be materialized from the full DB report before refresh.",
  );
  assert(
    typeof reviewQueues.inputRefs?.snapshotId === "string" &&
      reviewQueues.inputRefs.snapshotId.length > 0,
    "Review queue input must include inputRefs.snapshotId.",
  );
  assert(
    typeof reviewQueues.inputRefs?.snapshotDate === "string" &&
      /^\d{4}-\d{2}-\d{2}$/u.test(reviewQueues.inputRefs.snapshotDate),
    "Review queue input must include inputRefs.snapshotDate.",
  );
  assert(
    Array.isArray(reviewQueues.queues?.storePriceRefreshReviewQueue),
    "Review queue input must include queues.storePriceRefreshReviewQueue[].",
  );
  for (const flag of REQUIRED_DISABLED_FLAGS) {
    assert(
      reviewQueues.capabilityFlags?.[flag] === false,
      `Review queue capability flag must be false: ${flag}.`,
    );
  }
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
    Array.isArray(approval.store_price_scope.included_canonical_keys) &&
      Array.isArray(approval.store_price_scope.excluded_canonical_keys),
    "Store-price approval must include included/excluded canonical keys.",
  );
}

function emptyStorePriceApproval() {
  return {
    artifact_kind: "mvp_store_price_import_approval",
    store_price_scope: {
      excluded_canonical_keys: [],
      included_canonical_keys: [],
      scope_status: "approved_first_live_proof_subset",
    },
  };
}

async function loadDbContext(client, reviewQueues) {
  const [snapshot, latestSnapshotDate] = await Promise.all([
    loadImportSnapshot(client, reviewQueues.inputRefs.snapshotId),
    loadLatestPortalStagingSnapshotDate(client),
  ]);
  assert(
    snapshot.snapshot_date === reviewQueues.inputRefs.snapshotDate,
    `Import snapshot ${snapshot.id} date ${snapshot.snapshot_date} does not match review queue date ${reviewQueues.inputRefs.snapshotDate}.`,
  );
  assert(
    latestSnapshotDate === reviewQueues.inputRefs.snapshotDate,
    `Review queue snapshot ${reviewQueues.inputRefs.snapshotDate} is not the latest portal staging snapshot ${latestSnapshotDate}.`,
  );

  const rowEvidence = {};
  for (const row of reviewQueues.queues.storePriceRefreshReviewQueue) {
    const key = refreshRowKey(row);
    rowEvidence[key] = await loadRowEvidence(client, row, reviewQueues.inputRefs.snapshotDate);
  }

  return {
    importSnapshot: snapshot,
    latestSnapshotDate,
    rowEvidence,
  };
}

async function loadImportSnapshot(client, snapshotId) {
  const result = await client.query(
    `
      SELECT
        id::text,
        source,
        snapshot_date::text,
        status,
        row_counts
      FROM import_snapshots
      WHERE id = $1
    `,
    [snapshotId],
  );
  assert(result.rowCount === 1, `Expected import snapshot ${snapshotId} to exist.`);
  const row = result.rows[0];
  assert(row.source === "portal", `Import snapshot ${snapshotId} must be a portal snapshot.`);
  assert(row.status === "completed", `Import snapshot ${snapshotId} must be completed.`);
  assert(
    Number(row.row_counts?.staging_rows ?? 0) > 0,
    `Import snapshot ${snapshotId} must include staging_rows.`,
  );
  return row;
}

async function loadLatestPortalStagingSnapshotDate(client) {
  const result = await client.query(`
    SELECT import_snapshots.snapshot_date::text AS snapshot_date
    FROM import_snapshots
    WHERE import_snapshots.source = 'portal'
      AND import_snapshots.status = 'completed'
      AND COALESCE((import_snapshots.row_counts->>'staging_rows')::int, 0) > 0
    ORDER BY import_snapshots.id DESC
    LIMIT 1
  `);
  assert(result.rowCount === 1, "Expected a latest completed portal staging snapshot.");
  return result.rows[0].snapshot_date;
}

async function loadRowEvidence(client, row, targetSnapshotDate) {
  const chainCode = SELECTED_CHAIN_CODES[row.chain_key];
  if (!chainCode) {
    return {
      aliasCanonicalIds: [],
      chain: null,
      sourceProduct: null,
      store: null,
      targetSnapshotPrice: null,
    };
  }

  const store = await loadSelectedStore(client, chainCode, row.store_code);
  const sourceProduct = await loadSourceProduct(client, chainCode, row.item_code);
  const aliasCanonicalIds = sourceProduct
    ? await loadCanonicalIdsForSource(client, sourceProduct.id, row.item_code)
    : [];
  const targetSnapshotPrice =
    store && sourceProduct
      ? await loadTargetStorePrice(client, store.id, sourceProduct.id, targetSnapshotDate)
      : null;

  return {
    aliasCanonicalIds,
    chain: {
      chain_code: chainCode,
      chain_key: row.chain_key,
    },
    sourceProduct,
    store,
    targetSnapshotPrice,
  };
}

async function loadSelectedStore(client, chainCode, externalStoreId) {
  const result = await client.query(
    `
      SELECT
        stores.id::text,
        stores.external_store_id,
        stores.raw->>'store_ref' AS store_ref,
        chains.id::text AS chain_id,
        chains.chain_code
      FROM stores
      JOIN chains ON chains.id = stores.chain_id
      WHERE chains.chain_code = $1
        AND stores.external_store_id = $2
    `,
    [chainCode, externalStoreId],
  );
  assert(result.rowCount <= 1, `Duplicate selected store rows found for ${chainCode}:${externalStoreId}.`);
  return result.rows[0] ?? null;
}

async function loadSourceProduct(client, chainCode, itemCode) {
  const result = await client.query(
    `
      SELECT
        source_products.id::text,
        source_products.chain_id::text,
        source_products.source_item_code,
        source_products.source_item_name,
        source_products.normalized_name,
        source_products.raw->>'canonical_key' AS canonical_key,
        source_products.raw->>'store_ref' AS store_ref,
        source_products.barcode_kind,
        source_products.quantity_value::float8,
        source_products.quantity_unit,
        source_products.unit_of_measure
      FROM source_products
      JOIN chains ON chains.id = source_products.chain_id
      WHERE chains.chain_code = $1
        AND source_products.source_item_code = $2
    `,
    [chainCode, itemCode],
  );
  assert(result.rowCount <= 1, `Duplicate source products found for ${chainCode}:${itemCode}.`);
  return result.rows[0] ?? null;
}

async function loadCanonicalIdsForSource(client, sourceProductId, itemCode) {
  const result = await client.query(
    `
      SELECT DISTINCT canonical_product_id::text
      FROM product_aliases
      WHERE canonical_product_id IS NOT NULL
        AND (
          source_product_id = $1
          OR (
            source_product_id IS NULL
            AND normalized_alias = $2
            AND alias_type = 'barcode'
            AND alias_creation_method = 'barcode_global'
          )
        )
      ORDER BY canonical_product_id::text ASC
    `,
    [sourceProductId, itemCode],
  );
  return result.rows.map((row) => row.canonical_product_id);
}

async function loadTargetStorePrice(client, storeId, sourceProductId, targetSnapshotDate) {
  const result = await client.query(
    `
      SELECT
        id::text,
        canonical_product_id::text,
        price::float8,
        unit_price::float8,
        price_update_date::text,
        snapshot_date::text,
        source
      FROM store_prices
      WHERE store_id = $1
        AND source_product_id = $2
        AND snapshot_date = $3
      ORDER BY imported_at DESC
      LIMIT 1
    `,
    [storeId, sourceProductId, targetSnapshotDate],
  );
  return result.rows[0] ?? null;
}

function buildRefreshPlan(reviewQueues, dbContext, storePriceApproval = emptyStorePriceApproval()) {
  validateReviewQueueArtifact(reviewQueues);
  validateStorePriceApproval(storePriceApproval);
  const excludedCanonicalKeys = new Set(storePriceApproval.store_price_scope.excluded_canonical_keys);

  const decisions = reviewQueues.queues.storePriceRefreshReviewQueue.map((row) =>
    buildRowDecision(
      row,
      reviewQueues.inputRefs.snapshotDate,
      dbContext.rowEvidence[refreshRowKey(row)],
      excludedCanonicalKeys,
    ),
  );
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
      "evaluator_required_before_any_new_live_proof",
      "canonical_source_alias_fuzzy_gates_unchanged",
    ],
  };
}

function buildRowDecision(row, targetSnapshotDate, evidence, excludedCanonicalKeys = new Set()) {
  const blockers = [];
  const staging = row.staging_row ?? null;
  const importedSourceRows = Array.isArray(row.imported_source_rows) ? row.imported_source_rows : [];
  const currentCanonicalId = nullableString(row.current_store_price_row?.canonical_product_id);
  const importedCanonicalIds = uniqueNonNull(
    importedSourceRows.map((sourceRow) => nullableString(sourceRow.canonical_product_id)),
  );
  const dbCanonicalIds = uniqueNonNull(evidence?.aliasCanonicalIds ?? []);
  const canonicalCandidates = uniqueNonNull([
    currentCanonicalId,
    ...importedCanonicalIds,
    ...dbCanonicalIds,
  ]);

  if (row.review_status !== "needs_db_materialized_price_refresh_review") {
    blockers.push("unsupported_review_status");
  }
  if (!Array.isArray(row.reasons) || row.reasons.length === 0) {
    blockers.push("missing_refresh_reasons");
  }
  if (!staging) {
    blockers.push("missing_staging_row");
  }
  if (!evidence?.store) {
    blockers.push("selected_store_not_found");
  }
  if (!evidence?.sourceProduct) {
    blockers.push("source_product_not_found");
  }
  if (importedSourceRows.length !== 1) {
    blockers.push("expected_one_imported_source_row");
  }
  if (canonicalCandidates.length === 0) {
    blockers.push("canonical_identity_not_resolved");
  }
  if (canonicalCandidates.length > 1) {
    blockers.push("conflicting_canonical_identity");
  }
  if (!validMoney(staging?.item_price)) {
    blockers.push("invalid_staged_item_price");
  }
  if (staging?.unit_price !== null && staging?.unit_price !== undefined && !validMoney(staging.unit_price)) {
    blockers.push("invalid_staged_unit_price");
  }
  if (!targetSnapshotDate) {
    blockers.push("missing_target_snapshot_date");
  }
  if (
    evidence?.sourceProduct?.canonical_key &&
    excludedCanonicalKeys.has(evidence.sourceProduct.canonical_key)
  ) {
    blockers.push("store_price_scope_excluded_canonical_key");
  }

  const importedSource = importedSourceRows[0] ?? null;
  if (
    importedSource &&
    evidence?.sourceProduct &&
    nullableString(importedSource.source_product_id) !== evidence.sourceProduct.id
  ) {
    blockers.push("imported_source_product_id_mismatch");
  }
  if (
    importedSource &&
    evidence?.sourceProduct &&
    importedSource.barcode_kind &&
    importedSource.barcode_kind !== evidence.sourceProduct.barcode_kind
  ) {
    blockers.push("source_barcode_kind_mismatch");
  }
  if (
    row.current_store_price_row?.canonical_product_id &&
    canonicalCandidates.length === 1 &&
    canonicalCandidates[0] !== nullableString(row.current_store_price_row.canonical_product_id)
  ) {
    blockers.push("current_price_canonical_mismatch");
  }

  const canonicalProductId = canonicalCandidates.length === 1 ? canonicalCandidates[0] : null;
  const targetPrice = evidence?.targetSnapshotPrice ?? null;
  const selectedStoreId = evidence?.store?.id ?? null;
  const sourceProductId = evidence?.sourceProduct?.id ?? null;
  const price = Number(staging?.item_price);
  const unitPrice =
    staging?.unit_price === null || staging?.unit_price === undefined ? null : Number(staging.unit_price);

  const wouldBeNoop =
    targetPrice &&
    canonicalProductId &&
    targetPrice.canonical_product_id === canonicalProductId &&
    numbersEqual(targetPrice.price, price) &&
    numbersEqual(targetPrice.unit_price, unitPrice) &&
    nullableString(targetPrice.price_update_date) === nullableString(staging?.price_update_date);

  return {
    chain_key: row.chain_key,
    item_code: row.item_code,
    item_name: row.item_name,
    old_price: row.current_store_price_row?.price ?? null,
    old_snapshot_date: row.current_store_price_row?.snapshot_date ?? null,
    refresh_reasons: row.reasons ?? [],
    source_row_ref: row.source_row_ref ?? staging?.source_row_ref ?? null,
    staged_price: validMoney(staging?.item_price) ? price : null,
    staged_price_update_date: staging?.price_update_date ?? null,
    staged_unit_price: unitPrice,
    store_code: row.store_code,
    target_snapshot_date: targetSnapshotDate,
    dbEvidence: {
      alias_canonical_ids: dbCanonicalIds,
      canonical_candidates: canonicalCandidates,
      existing_target_snapshot_price: targetPrice
        ? {
            canonical_product_id: targetPrice.canonical_product_id,
            price: targetPrice.price,
            price_update_date: targetPrice.price_update_date,
            snapshot_date: targetPrice.snapshot_date,
            unit_price: targetPrice.unit_price,
        }
        : null,
      source_canonical_key: evidence?.sourceProduct?.canonical_key ?? null,
      selected_store_id: selectedStoreId,
      source_product_id: sourceProductId,
    },
    writePayload:
      blockers.length === 0
        ? {
            canonical_product_id: canonicalProductId,
            price,
            price_update_date: staging?.price_update_date ?? null,
            source_product_id: sourceProductId,
            store_id: selectedStoreId,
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

async function writeAcceptedRefreshRows(client, reviewQueues, plan) {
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
        reviewQueues.inputRefs.snapshotId,
        decision.writePayload.price,
        decision.writePayload.unit_price,
        decision.writePayload.price_update_date,
        decision.target_snapshot_date,
      ],
    );
  }

  return {
    rowsWritten: rows.length,
    strategy: "row_by_row_store_price_upsert",
  };
}

function buildResult({ artifacts, dbContext, mode, plan, writeResult = null }) {
  const rowsWritten = writeResult?.rowsWritten ?? 0;
  return {
    artifactKind: "selected_store_price_refresh_report",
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
      reviewQueues: artifacts.paths.reviewQueuesPath,
      storePriceApproval: artifacts.paths.storePriceApprovalPath,
      snapshotId: artifacts.reviewQueues.inputRefs.snapshotId,
      snapshotDate: artifacts.reviewQueues.inputRefs.snapshotDate,
    },
    policy: {
      refresh_policy: REFRESH_POLICY,
      writes_from_aggregate_reason_counts: false,
      canonical_source_alias_truth_writes_allowed: false,
      fuzzy_matching_enabled: false,
      arbitrary_hebrew_receipt_support_claimed: false,
    },
    counts: {
      materialized_refresh_rows: artifacts.reviewQueues.queues.storePriceRefreshReviewQueue.length,
      accepted_existing_noop_rows: plan.noopRows.length,
      accepted_write_rows: plan.acceptedRows.length,
      blocked_rows: plan.blockedRows.length,
      rows_written: rowsWritten,
    },
    databaseSnapshot: {
      import_snapshot_id: dbContext.importSnapshot.id,
      latest_portal_staging_snapshot_date: dbContext.latestSnapshotDate,
    },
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
      "Set TEST_DATABASE_URL or DATABASE_URL before running selected-store price refresh.",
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

function refreshRowKey(row) {
  return `${row.chain_key}:${row.store_code}:${row.item_code}`;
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
  console.log(`Usage: pnpm --dir web db:refresh:selected-store-prices [--review-queues FILE] [--write]

Consumes materialized selected-store price-refresh review rows and refreshes
only rows with existing selected-store/source/canonical DB evidence. Default mode
is dry-run and writes nothing.`);
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

export const __testExports = {
  buildRefreshPlan,
  buildRowDecision,
  validateReviewQueueArtifact,
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  });
}
