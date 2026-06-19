#!/usr/bin/env node

import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import pg from "pg";

const { Client } = pg;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WEB_ROOT = path.resolve(__dirname, "../..");
const REPO_ROOT = path.resolve(WEB_ROOT, "..");

const DEFAULT_GAP_REPORT_PATH = path.join(
  REPO_ROOT,
  "docs/data/current-receipt-runtime-gap-report-2026-06-19.json",
);
const CHAIN_CODES_BY_KEY = {
  rami_levy: "7290058140886",
  shufersal: "7290027600007",
};
const CHAIN_LABELS_BY_KEY = {
  rami_levy: "Rami Levy",
  shufersal: "Shufersal",
};
const IMPORT_LOCK_NAMESPACE = 539062602;
const IMPORT_LOCK_KEY = 8;
const IMPORT_POLICY = "broader_store_exact_code_cheaper_import_2026_06_19";
const IDENTITY_RULE = "official_broader_store_global_barcode_with_receipt_unit_cheaper";
const SEED_ALIAS_POLICY = "inactive_candidate_only_until_evaluator_promotion";

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const artifacts = await loadArtifacts(options);
  const plan = buildImportPlan(artifacts);

  if (options.verifyOnly) {
    const client = createClient();
    await client.connect();
    try {
      await configureDatabaseSession(client);
      const databaseCounts = await verifyImport(client, plan);
      process.stdout.write(
        `${JSON.stringify(buildResult({ artifacts, databaseCounts, mode: "verify-only", options, plan }), null, 2)}\n`,
      );
      return;
    } finally {
      await client.end();
    }
  }

  if (!options.write) {
    process.stdout.write(
      `${JSON.stringify(buildResult({ artifacts, databaseCounts: null, mode: "dry-run", options, plan }), null, 2)}\n`,
    );
    return;
  }

  const client = createClient();
  await client.connect();
  try {
    await configureDatabaseSession(client);
    await client.query("BEGIN");
    try {
      await acquireImportLock(client);
      const databaseCounts = await runImport(client, plan, artifacts);
      await client.query("COMMIT");
      process.stdout.write(
        `${JSON.stringify(buildResult({ artifacts, databaseCounts, mode: "write", options, plan }), null, 2)}\n`,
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
    format: "json",
    gapReportPath: DEFAULT_GAP_REPORT_PATH,
    reportDetail: "summary",
    verifyOnly: false,
    write: false,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--") continue;

    if (arg === "--gap-report") {
      options.gapReportPath = path.resolve(requireNextArg(argv, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--report-detail") {
      const value = requireNextArg(argv, index, arg);
      if (value !== "full" && value !== "summary") {
        throw new Error(`Unsupported --report-detail value: ${value}`);
      }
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

  if (options.write && options.verifyOnly) {
    throw new Error("Use either --write or --verify-only, not both.");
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

async function loadArtifacts(options) {
  const gapFile = await loadJsonWithText(options.gapReportPath);
  validateGapReport(gapFile.value);
  return {
    gapReport: gapFile.value,
    gapReportSha256: sha256(gapFile.text),
    paths: {
      gapReportPath: path.relative(REPO_ROOT, options.gapReportPath),
    },
  };
}

async function loadJsonWithText(filePath) {
  const text = await readFile(filePath, "utf8");
  return {
    text,
    value: JSON.parse(text),
  };
}

function validateGapReport(gapReport) {
  assert(
    gapReport?.artifact === "current_receipt_runtime_gap_report",
    "Unsupported gap report: expected current_receipt_runtime_gap_report.",
  );
  assert(Array.isArray(gapReport.rows), "Current receipt gap report must include rows[].");
  assert(
    gapReport.capability_flags?.mayActivateAliases === false &&
      gapReport.capability_flags?.mayEnableRuntimeFuzzyMatching === false &&
      gapReport.capability_flags?.mayPromoteLiveProof === false &&
      gapReport.capability_flags?.mayWriteCanonicalProducts === false &&
      gapReport.capability_flags?.mayWriteProductAliases === false &&
      gapReport.capability_flags?.mayWriteSourceProducts === false &&
      gapReport.capability_flags?.mayWriteStorePrices === false,
    "Current receipt gap report must be fail-closed before controlled import.",
  );
}

function buildImportPlan(artifacts) {
  const rejectedReasonCounts = {};
  const rejectedSamples = [];
  const acceptedCandidates = [];
  const seenCandidateCodes = new Set();

  for (const row of artifacts.gapReport.rows) {
    const rejectReason = rowRejectReason(row, seenCandidateCodes);
    if (rejectReason) {
      addRejected(rejectedReasonCounts, rejectedSamples, rejectReason, row);
      continue;
    }

    const candidate = buildAcceptedCandidate(row, artifacts.gapReport);
    acceptedCandidates.push(candidate);
    seenCandidateCodes.add(candidate.source_rows[0].source_item_code);
  }

  const broaderProofStores = uniqueStores(
    acceptedCandidates.map((candidate) => candidate.source_rows[0]),
  );

  return {
    acceptedCandidates,
    blockers:
      acceptedCandidates.length === 0
        ? ["no_broader_store_exact_code_cheaper_candidates"]
        : [
            "active_aliases_not_written",
            "runtime_fuzzy_matching_disabled",
            "broad_arbitrary_receipt_support_not_claimed",
            "broader_store_exact_code_import_does_not_clear_alias_or_live_proof_gates",
          ],
    broaderProofStores,
    rejectedReasonCounts,
    rejectedSamples,
  };
}

function rowRejectReason(row, seenCandidateCodes) {
  if (row?.decision?.status !== "candidate_for_broader_store_exact_code_import") {
    if (row?.decision?.status === "blocked_unit_price_evidence_missing") {
      return "unit_price_evidence_missing";
    }
    return "not_broader_store_exact_code_candidate";
  }

  const receiptCode = nullableString(row.receipt_code);
  if (!receiptCode) return "missing_receipt_code";
  if (seenCandidateCodes.has(receiptCode)) return "duplicate_candidate_code";
  const barcodeKind = classifyBarcodeKind(receiptCode);
  if (barcodeKind !== "global_ean13" && barcodeKind !== "global_upca") {
    return `unsupported_receipt_code_shape:${barcodeKind}`;
  }
  if (!isPositiveNumber(row.receipt_unit_price) || !isPositiveNumber(row.receipt_quantity)) {
    return "unit_price_evidence_missing";
  }
  if (!isPositiveNumber(row.receipt_line_total)) return "receipt_line_total_missing";

  const sourceRow = row.source_evidence?.cheapest_official_source_row;
  if (!sourceRow) return "missing_cheapest_official_source_row";
  if (nullableString(sourceRow.item_code) !== receiptCode) return "source_code_mismatch";
  if (classifyBarcodeKind(sourceRow.item_code) !== barcodeKind) return "source_code_shape_mismatch";
  if (!CHAIN_CODES_BY_KEY[nullableString(sourceRow.chain_key)]) return "unsupported_chain_key";
  if (!nullableString(sourceRow.store_code)) return "missing_store_code";
  if (!nullableString(sourceRow.item_name)) return "missing_source_item_name";
  if (!nullableString(sourceRow.source_file) || !nullableString(sourceRow.source_row_ref)) {
    return "missing_source_evidence_ref";
  }
  if (!isNonNegativeNumber(sourceRow.item_price)) return "invalid_official_price";
  if (!(Number(sourceRow.item_price) < Number(row.receipt_unit_price))) {
    return "official_price_not_strictly_cheaper_than_receipt_unit";
  }
  return null;
}

function buildAcceptedCandidate(row, gapReport) {
  const sourceRow = row.source_evidence.cheapest_official_source_row;
  const chainKey = String(sourceRow.chain_key);
  const storeCode = String(sourceRow.store_code);
  const receiptCode = String(row.receipt_code);
  const barcodeKind = classifyBarcodeKind(receiptCode);
  const storeRef = broaderStoreRef(chainKey, storeCode);
  const sourceItemName = String(sourceRow.item_name).trim();
  const normalizedName = normalizeWhitespace(sourceItemName);
  return {
    barcode_kind: barcodeKind,
    canonical_key: `cp_broader_store_exact_code_${receiptCode}`,
    canonical_name: sourceItemName,
    identity_rule: IDENTITY_RULE,
    manufacturer_name: null,
    normalized_name: normalizedName,
    quantity_unit: null,
    quantity_value: null,
    receipt_line_total: Number(row.receipt_line_total),
    receipt_quantity: Number(row.receipt_quantity),
    receipt_unit_price: Number(row.receipt_unit_price),
    source_rows: [
      {
        barcode_kind: barcodeKind,
        chain_code: CHAIN_CODES_BY_KEY[chainKey],
        chain_key: chainKey,
        item_price: Number(sourceRow.item_price),
        manufacturer_name: null,
        normalized_source_item_name: normalizedName,
        price_update_date: nullableString(sourceRow.price_update_date),
        quantity_unit: null,
        quantity_value: null,
        source_file: String(sourceRow.source_file),
        source_item_code: receiptCode,
        source_item_name: sourceItemName,
        source_row_ref: String(sourceRow.source_row_ref),
        snapshot_date: snapshotDateFromGapReport(gapReport) ?? snapshotDateFromSourceFile(sourceRow.source_file),
        store_code: storeCode,
        store_ref: storeRef,
        unit_of_measure: null,
        unit_price: Number(sourceRow.item_price),
      },
    ],
    unit_of_measure: null,
  };
}

function uniqueStores(sourceRows) {
  const storesByRef = new Map();
  for (const sourceRow of sourceRows) {
    const store = {
      chain_code: sourceRow.chain_code,
      chain_key: sourceRow.chain_key,
      external_store_id: sourceRow.store_code,
      name: `${CHAIN_LABELS_BY_KEY[sourceRow.chain_key] ?? sourceRow.chain_key} broader proof store ${sourceRow.store_code}`,
      store_ref: sourceRow.store_ref,
    };
    storesByRef.set(store.store_ref, store);
  }
  return [...storesByRef.values()].sort((left, right) =>
    left.store_ref.localeCompare(right.store_ref),
  );
}

function databaseUrl() {
  const url = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      "Set TEST_DATABASE_URL or DATABASE_URL before running broader-store exact-code cheaper import write/verify mode.",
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

async function configureDatabaseSession(client) {
  await client.query("SET lock_timeout = '10s'");
  await client.query("SET statement_timeout = '5min'");
}

async function acquireImportLock(client) {
  await client.query("SELECT pg_advisory_xact_lock($1, $2)", [
    IMPORT_LOCK_NAMESPACE,
    IMPORT_LOCK_KEY,
  ]);
}

async function runImport(client, plan, artifacts) {
  if (plan.acceptedCandidates.length === 0) {
    return {
      ...(await verifyImport(client, plan)),
      write_strategy: "no_candidates_verify_only",
    };
  }

  const existingImport = await tryVerifyExistingImport(client, plan);
  if (existingImport) {
    return {
      ...existingImport,
      write_strategy: "verified_existing_noop",
    };
  }

  const snapshotId = await upsertImportSnapshot(client, plan, artifacts);
  const chainIdsByKey = await resolveChains(client, plan);
  const storesByRef = await upsertBroaderProofStores(client, plan, chainIdsByKey);

  for (const candidate of plan.acceptedCandidates) {
    const canonicalId = await upsertCanonicalProduct(client, candidate);
    await upsertInactiveBarcodeAlias(client, candidate, canonicalId);

    for (const sourceRow of candidate.source_rows) {
      const sourceProductId = await upsertSourceProduct(
        client,
        candidate,
        sourceRow,
        chainIdsByKey[sourceRow.chain_key],
      );
      await upsertStorePrice(
        client,
        sourceRow,
        canonicalId,
        sourceProductId,
        storesByRef[sourceRow.store_ref],
        snapshotId,
      );
    }
  }

  return {
    ...(await verifyImport(client, plan)),
    write_strategy: "row_by_row_upsert",
  };
}

async function tryVerifyExistingImport(client, plan) {
  try {
    return await verifyImport(client, plan);
  } catch (error) {
    if (isRecoverableImportVerificationFailure(error)) return null;
    throw error;
  }
}

function isRecoverableImportVerificationFailure(error) {
  const message = error instanceof Error ? error.message : String(error);
  return (
    message.startsWith("Broader-store import alias content mismatches:") ||
    message.startsWith("Broader-store import source content mismatches:") ||
    message.startsWith("Broader-store import store-price content mismatches:") ||
    message.startsWith("Broader-store import store content mismatches:") ||
    message.startsWith("Missing broader-store import aliases:") ||
    message.startsWith("Missing broader-store import source rows:") ||
    message.startsWith("Missing broader-store import price rows:") ||
    message.startsWith("Missing broader-store import store rows:") ||
    /^Expected \d+ broader-store import aliases, found \d+\.$/u.test(message) ||
    /^Expected \d+ broader-store import source rows, found \d+\.$/u.test(message) ||
    /^Expected \d+ broader-store import store-price rows, found \d+\.$/u.test(message) ||
    /^Expected \d+ broader proof stores, found \d+\.$/u.test(message)
  );
}

async function upsertImportSnapshot(client, plan, artifacts) {
  const snapshotDate = maxDate(
    plan.acceptedCandidates.flatMap((candidate) =>
      candidate.source_rows.map((row) => row.snapshot_date),
    ),
  );
  const sourceMetadata = {
    gap_report_artifact: artifacts.paths.gapReportPath,
    gap_report_sha256: artifacts.gapReportSha256,
    identity_rule: IDENTITY_RULE,
    import_id: importId(artifacts, plan),
    import_policy: IMPORT_POLICY,
  };
  const rowCounts = {
    accepted_candidates: plan.acceptedCandidates.length,
    broader_proof_stores: plan.broaderProofStores.length,
    canonical_products: plan.acceptedCandidates.length,
    inactive_product_aliases: plan.acceptedCandidates.length,
    source_products: plan.acceptedCandidates.length,
    store_prices: plan.acceptedCandidates.length,
  };

  const existing = await client.query(
    `
      SELECT id
      FROM import_snapshots
      WHERE source = 'portal'
        AND source_metadata->>'import_id' = $1
      ORDER BY id ASC
    `,
    [importId(artifacts, plan)],
  );
  assert(existing.rowCount <= 1, "Duplicate broader-store exact-code import snapshot found.");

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
        uniqueStrings(plan.acceptedCandidates.flatMap((candidate) =>
          candidate.source_rows.map((row) => row.chain_key),
        )),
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
      uniqueStrings(plan.acceptedCandidates.flatMap((candidate) =>
        candidate.source_rows.map((row) => row.chain_key),
      )),
      JSON.stringify(rowCounts),
      JSON.stringify(plan.blockers),
      JSON.stringify(sourceMetadata),
      id,
    ],
  );
  return id;
}

async function resolveChains(client, plan) {
  const chainKeys = uniqueStrings(plan.broaderProofStores.map((store) => store.chain_key));
  const ids = {};
  for (const chainKey of chainKeys) {
    const result = await client.query("SELECT id FROM chains WHERE chain_code = $1", [
      CHAIN_CODES_BY_KEY[chainKey],
    ]);
    assert(result.rowCount === 1, `Expected seeded chain row for ${chainKey}.`);
    ids[chainKey] = result.rows[0].id;
  }
  return ids;
}

async function upsertBroaderProofStores(client, plan, chainIdsByKey) {
  const ids = {};
  for (const store of plan.broaderProofStores) {
    const raw = {
      broader_store_exact_code_import_policy: IMPORT_POLICY,
      store_ref: store.store_ref,
    };
    const result = await client.query(
      `
        INSERT INTO stores
          (chain_id, external_store_id, name, raw)
        VALUES ($1, $2, $3, $4::jsonb)
        ON CONFLICT (chain_id, external_store_id) DO UPDATE SET
          name = EXCLUDED.name,
          raw = stores.raw || EXCLUDED.raw,
          updated_at = now()
        RETURNING id
      `,
      [chainIdsByKey[store.chain_key], store.external_store_id, store.name, JSON.stringify(raw)],
    );
    ids[store.store_ref] = result.rows[0].id;
  }
  return ids;
}

async function upsertCanonicalProduct(client, candidate) {
  const existingAlias = await client.query(
    `
      SELECT canonical_product_id, active
      FROM product_aliases
      WHERE normalized_alias = $1
        AND alias_type = 'barcode'
        AND alias_creation_method = 'barcode_global'
      ORDER BY id ASC
    `,
    [candidate.source_rows[0].source_item_code],
  );
  assert(
    existingAlias.rowCount <= 1,
    `Duplicate barcode alias identity exists for ${candidate.source_rows[0].source_item_code}.`,
  );
  if (existingAlias.rowCount === 1) {
    assert(
      existingAlias.rows[0].active === false,
      `Existing active barcode alias found for ${candidate.source_rows[0].source_item_code}.`,
    );
    return existingAlias.rows[0].canonical_product_id;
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
  return inserted.rows[0].id;
}

async function upsertInactiveBarcodeAlias(client, candidate, canonicalProductId) {
  const normalizedAlias = candidate.source_rows[0].source_item_code;
  const existing = await client.query(
    `
      SELECT id, active
      FROM product_aliases
      WHERE canonical_product_id = $1
        AND source_product_id IS NULL
        AND normalized_alias = $2
        AND alias_type = 'barcode'
        AND alias_creation_method = 'barcode_global'
      ORDER BY id ASC
    `,
    [canonicalProductId, normalizedAlias],
  );
  assert(existing.rowCount <= 1, `Duplicate inactive barcode alias found for ${normalizedAlias}.`);
  const reasons = {
    activation_blockers: [
      "active_aliases_require_manifest_evaluator_gate",
      "runtime_fuzzy_matching_disabled",
    ],
    barcode_kind: candidate.barcode_kind,
    broader_store_exact_code_import_policy: IMPORT_POLICY,
    identity_rule: candidate.identity_rule,
    receipt_line_total: candidate.receipt_line_total,
    receipt_quantity: candidate.receipt_quantity,
    receipt_unit_price: candidate.receipt_unit_price,
    seed_policy: SEED_ALIAS_POLICY,
    source_evidence_refs: candidate.source_rows.map((row) => row.source_row_ref),
    supporting_store_refs: candidate.source_rows.map((row) => row.store_ref),
  };

  if (existing.rowCount === 0) {
    await client.query(
      `
        INSERT INTO product_aliases
          (canonical_product_id, source_product_id, alias_name, normalized_alias, alias_type, alias_creation_method, confidence, active, reasons, reviewed_at)
        VALUES ($1, NULL, $2, $3, 'barcode', 'barcode_global', 0, false, $4::jsonb, NULL)
      `,
      [canonicalProductId, normalizedAlias, normalizedAlias, JSON.stringify(reasons)],
    );
    return;
  }

  assert(existing.rows[0].active === false, `Existing active barcode alias found for ${normalizedAlias}.`);
  await client.query(
    `
      UPDATE product_aliases
      SET reasons = $1::jsonb, confidence = 0
      WHERE id = $2
    `,
    [JSON.stringify(reasons), existing.rows[0].id],
  );
}

async function upsertSourceProduct(client, candidate, sourceRow, chainId) {
  const raw = {
    broader_store_exact_code_import_policy: IMPORT_POLICY,
    canonical_key: candidate.canonical_key,
    identity_rule: candidate.identity_rule,
    price_update_date: sourceRow.price_update_date,
    receipt_line_total: candidate.receipt_line_total,
    receipt_quantity: candidate.receipt_quantity,
    receipt_unit_price: candidate.receipt_unit_price,
    source_file: sourceRow.source_file,
    source_row_ref: sourceRow.source_row_ref,
    store_ref: sourceRow.store_ref,
  };
  const existing = await client.query(
    `
      SELECT
        id,
        raw->>'broader_store_exact_code_import_policy' AS import_policy,
        raw->>'canonical_key' AS canonical_key
      FROM source_products
      WHERE chain_id = $1
        AND source_item_code = $2
    `,
    [chainId, sourceRow.source_item_code],
  );
  assert(existing.rowCount <= 1, `Duplicate source_product rows found for ${sourceRow.source_item_code}.`);

  const values = [
    sourceRow.source_item_name,
    sourceRow.normalized_source_item_name,
    sourceRow.manufacturer_name,
    sourceRow.quantity_value,
    sourceRow.quantity_unit,
    sourceRow.unit_of_measure,
    sourceRow.barcode_kind,
    sourceRow.snapshot_date,
    sourceRow.snapshot_date,
    JSON.stringify(raw),
  ];

  if (existing.rowCount === 1) {
    const existingRow = existing.rows[0];
    assert(
      existingRow.import_policy === IMPORT_POLICY,
      `Existing source_product ${sourceRow.source_item_code} is not owned by ${IMPORT_POLICY}.`,
    );
    assert(
      existingRow.canonical_key === candidate.canonical_key,
      `Existing source_product ${sourceRow.source_item_code} canonical key mismatch.`,
    );
    await client.query(
      `
        UPDATE source_products
        SET
          source_item_name = $1,
          normalized_name = $2,
          manufacturer_name = $3,
          quantity_value = $4,
          quantity_unit = $5,
          unit_of_measure = $6,
          barcode_kind = $7,
          is_weighted = false,
          first_snapshot_date = $8,
          last_snapshot_date = $9,
          raw = $10::jsonb,
          updated_at = now()
        WHERE id = $11
      `,
      [...values, existingRow.id],
    );
    return existingRow.id;
  }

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
      RETURNING id
    `,
    [chainId, sourceRow.source_item_code, ...values],
  );
  return result.rows[0].id;
}

async function upsertStorePrice(
  client,
  sourceRow,
  canonicalProductId,
  sourceProductId,
  storeId,
  importSnapshotId,
) {
  await client.query(
    `
      DELETE FROM store_prices
      WHERE store_id = $1
        AND source_product_id = $2
        AND import_snapshot_id = $3
        AND snapshot_date IS DISTINCT FROM $4
    `,
    [storeId, sourceProductId, importSnapshotId, sourceRow.snapshot_date],
  );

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
      storeId,
      sourceProductId,
      canonicalProductId,
      importSnapshotId,
      sourceRow.item_price,
      sourceRow.unit_price,
      sourceRow.price_update_date,
      sourceRow.snapshot_date,
    ],
  );
}

async function verifyImport(client, plan) {
  const storeTargets = plan.broaderProofStores;
  const aliasTargets = plan.acceptedCandidates.map((candidate) => ({
    barcode_kind: candidate.barcode_kind,
    identity_rule: candidate.identity_rule,
    normalized_alias: candidate.source_rows[0].source_item_code,
    source_evidence_refs: candidate.source_rows.map((row) => row.source_row_ref),
    supporting_store_refs: candidate.source_rows.map((row) => row.store_ref),
  }));
  const sourceTargets = plan.acceptedCandidates.flatMap((candidate) =>
    candidate.source_rows.map((row) => ({
      barcode_kind: row.barcode_kind,
      chain_code: row.chain_code,
      canonical_key: candidate.canonical_key,
      identity_rule: candidate.identity_rule,
      item_price: row.item_price,
      manufacturer_name: row.manufacturer_name,
      normalized_source_item_name: row.normalized_source_item_name,
      price_update_date: row.price_update_date,
      quantity_unit: row.quantity_unit,
      quantity_value: row.quantity_value,
      receipt_line_total: candidate.receipt_line_total,
      receipt_quantity: candidate.receipt_quantity,
      receipt_unit_price: candidate.receipt_unit_price,
      source_file: row.source_file,
      source_item_code: row.source_item_code,
      source_item_name: row.source_item_name,
      source_row_ref: row.source_row_ref,
      snapshot_date: row.snapshot_date,
      store_ref: row.store_ref,
      unit_of_measure: row.unit_of_measure,
      unit_price: row.unit_price,
    })),
  );

  const storeResult = await client.query(
    `
      WITH targets AS (
        SELECT *
        FROM jsonb_to_recordset($1::jsonb) AS target(
          chain_code text,
          external_store_id text,
          name text,
          store_ref text
        )
      ),
      matched AS (
        SELECT
          targets.store_ref,
          stores.id AS store_id,
          (
            stores.id IS NOT NULL
            AND stores.external_store_id IS NOT DISTINCT FROM targets.external_store_id
            AND stores.name IS NOT DISTINCT FROM targets.name
            AND stores.raw->>'store_ref' = targets.store_ref
            AND stores.raw->>'broader_store_exact_code_import_policy' = $2
          ) AS store_content_matches
        FROM targets
        LEFT JOIN chains ON chains.chain_code = targets.chain_code
        LEFT JOIN stores
          ON stores.chain_id = chains.id
         AND stores.external_store_id = targets.external_store_id
      )
      SELECT
        count(*)::int AS target_count,
        count(store_id)::int AS broader_proof_stores,
        count(store_id) FILTER (WHERE store_content_matches)::int AS content_bound_store_rows,
        coalesce(jsonb_agg(store_ref) FILTER (WHERE store_id IS NULL), '[]'::jsonb) AS missing_stores,
        coalesce(
          jsonb_agg(store_ref) FILTER (
            WHERE store_id IS NOT NULL
              AND store_content_matches = false
          ),
          '[]'::jsonb
        ) AS store_content_mismatches
      FROM matched
    `,
    [JSON.stringify(storeTargets), IMPORT_POLICY],
  );
  const storeCounts = storeResult.rows[0];
  const missingStores = storeCounts.missing_stores ?? [];
  const storeContentMismatches = storeCounts.store_content_mismatches ?? [];
  const expectedStores = storeTargets.length;
  assert(missingStores.length === 0, `Missing broader-store import store rows: ${missingStores.join(", ")}.`);
  assert(
    storeCounts.broader_proof_stores === expectedStores,
    `Expected ${expectedStores} broader proof stores, found ${storeCounts.broader_proof_stores}.`,
  );
  assert(
    storeCounts.content_bound_store_rows === expectedStores,
    `Broader-store import store content mismatches: ${storeContentMismatches.join(", ")}.`,
  );

  const aliasResult = await client.query(
    `
      WITH targets AS (
        SELECT *
        FROM jsonb_to_recordset($1::jsonb) AS target(
          normalized_alias text,
          barcode_kind text,
          identity_rule text,
          source_evidence_refs jsonb,
          supporting_store_refs jsonb
        )
      ),
      matched AS (
        SELECT
          targets.normalized_alias,
          product_aliases.canonical_product_id,
          product_aliases.active,
          (
            product_aliases.canonical_product_id IS NOT NULL
            AND product_aliases.active = false
            AND product_aliases.confidence = 0
            AND product_aliases.reasons->>'broader_store_exact_code_import_policy' = $2
            AND product_aliases.reasons->>'seed_policy' = $3
            AND product_aliases.reasons->>'barcode_kind' = targets.barcode_kind
            AND product_aliases.reasons->>'identity_rule' = targets.identity_rule
            AND product_aliases.reasons->'source_evidence_refs' = targets.source_evidence_refs
            AND product_aliases.reasons->'supporting_store_refs' = targets.supporting_store_refs
          ) AS alias_content_matches
        FROM targets
        LEFT JOIN product_aliases
          ON product_aliases.normalized_alias = targets.normalized_alias
         AND product_aliases.alias_type = 'barcode'
         AND product_aliases.alias_creation_method = 'barcode_global'
      )
      SELECT
        count(*)::int AS target_count,
        count(canonical_product_id)::int AS alias_rows,
        count(canonical_product_id) FILTER (WHERE active = false)::int AS inactive_alias_rows,
        count(canonical_product_id) FILTER (WHERE active = true)::int AS active_alias_rows,
        count(canonical_product_id) FILTER (WHERE alias_content_matches)::int AS content_bound_alias_rows,
        coalesce(jsonb_agg(normalized_alias) FILTER (WHERE canonical_product_id IS NULL), '[]'::jsonb) AS missing_aliases,
        coalesce(
          jsonb_agg(normalized_alias) FILTER (
            WHERE canonical_product_id IS NOT NULL
              AND active = false
              AND alias_content_matches = false
          ),
          '[]'::jsonb
        ) AS alias_content_mismatches
      FROM matched
    `,
    [JSON.stringify(aliasTargets), IMPORT_POLICY, SEED_ALIAS_POLICY],
  );
  const aliasCounts = aliasResult.rows[0];
  const missingAliases = aliasCounts.missing_aliases ?? [];
  const aliasContentMismatches = aliasCounts.alias_content_mismatches ?? [];
  const expectedAliasRows = aliasTargets.length;
  assert(missingAliases.length === 0, `Missing broader-store import aliases: ${missingAliases.join(", ")}.`);
  assert(
    aliasCounts.alias_rows === expectedAliasRows,
    `Expected ${expectedAliasRows} broader-store import aliases, found ${aliasCounts.alias_rows}.`,
  );
  assert(aliasCounts.active_alias_rows === 0, "Broader-store exact-code import must not activate aliases.");
  assert(
    aliasCounts.inactive_alias_rows === expectedAliasRows,
    `Expected ${expectedAliasRows} inactive broader-store import aliases, found ${aliasCounts.inactive_alias_rows}.`,
  );
  assert(
    aliasCounts.content_bound_alias_rows === expectedAliasRows,
    `Broader-store import alias content mismatches: ${aliasContentMismatches.join(", ")}.`,
  );

  const sourceResult = await client.query(
    `
      WITH targets AS (
        SELECT *
        FROM jsonb_to_recordset($1::jsonb) AS target(
          barcode_kind text,
          chain_code text,
          canonical_key text,
          identity_rule text,
          item_price numeric,
          manufacturer_name text,
          normalized_source_item_name text,
          price_update_date date,
          quantity_unit text,
          quantity_value numeric,
          receipt_line_total numeric,
          receipt_quantity numeric,
          receipt_unit_price numeric,
          source_file text,
          source_item_code text,
          source_item_name text,
          source_row_ref text,
          snapshot_date date,
          store_ref text,
          unit_of_measure text,
          unit_price numeric
        )
      ),
      resolved AS (
        SELECT
          targets.chain_code,
          targets.source_item_code,
          targets.store_ref,
          source_products.id AS source_product_id,
          store_prices.id AS store_price_id,
          (
            source_products.id IS NOT NULL
            AND source_products.source_item_name IS NOT DISTINCT FROM targets.source_item_name
            AND source_products.normalized_name IS NOT DISTINCT FROM targets.normalized_source_item_name
            AND source_products.manufacturer_name IS NOT DISTINCT FROM targets.manufacturer_name
            AND source_products.quantity_value IS NOT DISTINCT FROM targets.quantity_value
            AND source_products.quantity_unit IS NOT DISTINCT FROM targets.quantity_unit
            AND source_products.unit_of_measure IS NOT DISTINCT FROM targets.unit_of_measure
            AND source_products.barcode_kind IS NOT DISTINCT FROM targets.barcode_kind
            AND source_products.is_weighted = false
            AND source_products.first_snapshot_date IS NOT DISTINCT FROM targets.snapshot_date
            AND source_products.last_snapshot_date IS NOT DISTINCT FROM targets.snapshot_date
            AND source_products.raw->>'broader_store_exact_code_import_policy' = $2
            AND source_products.raw->>'canonical_key' = targets.canonical_key
            AND source_products.raw->>'identity_rule' = targets.identity_rule
            AND source_products.raw->>'price_update_date' = targets.price_update_date::text
            AND source_products.raw->>'receipt_line_total' = targets.receipt_line_total::text
            AND source_products.raw->>'receipt_quantity' = targets.receipt_quantity::text
            AND source_products.raw->>'receipt_unit_price' = targets.receipt_unit_price::text
            AND source_products.raw->>'source_file' = targets.source_file
            AND source_products.raw->>'source_row_ref' = targets.source_row_ref
            AND source_products.raw->>'store_ref' = targets.store_ref
          ) AS source_content_matches,
          (
            store_prices.id IS NOT NULL
            AND store_prices.price IS NOT DISTINCT FROM targets.item_price
            AND store_prices.unit_price IS NOT DISTINCT FROM targets.unit_price
            AND store_prices.price_update_date IS NOT DISTINCT FROM targets.price_update_date
            AND store_prices.snapshot_date IS NOT DISTINCT FROM targets.snapshot_date
            AND store_prices.source = 'portal'
            AND store_prices.canonical_product_id IS NOT DISTINCT FROM product_aliases.canonical_product_id
          ) AS store_price_content_matches
        FROM targets
        LEFT JOIN chains
          ON chains.chain_code = targets.chain_code
        LEFT JOIN product_aliases
          ON product_aliases.normalized_alias = targets.source_item_code
         AND product_aliases.alias_type = 'barcode'
         AND product_aliases.alias_creation_method = 'barcode_global'
        LEFT JOIN source_products
          ON source_products.chain_id = chains.id
         AND source_products.source_item_code = targets.source_item_code
        LEFT JOIN stores
          ON stores.chain_id = chains.id
         AND stores.raw->>'store_ref' = targets.store_ref
        LEFT JOIN store_prices
          ON store_prices.source_product_id = source_products.id
         AND store_prices.store_id = stores.id
         AND store_prices.snapshot_date = targets.snapshot_date
      )
      SELECT
        count(*)::int AS target_count,
        count(source_product_id)::int AS source_products,
        count(store_price_id)::int AS store_prices,
        count(source_product_id) FILTER (WHERE source_content_matches)::int AS content_bound_source_products,
        count(store_price_id) FILTER (WHERE store_price_content_matches)::int AS content_bound_store_prices,
        coalesce(jsonb_agg(concat(store_ref, ':', source_item_code)) FILTER (WHERE source_product_id IS NULL), '[]'::jsonb) AS missing_sources,
        coalesce(jsonb_agg(concat(store_ref, ':', source_item_code)) FILTER (WHERE source_product_id IS NOT NULL AND store_price_id IS NULL), '[]'::jsonb) AS missing_prices,
        coalesce(
          jsonb_agg(concat(store_ref, ':', source_item_code)) FILTER (
            WHERE source_product_id IS NOT NULL
              AND source_content_matches = false
          ),
          '[]'::jsonb
        ) AS source_content_mismatches,
        coalesce(
          jsonb_agg(concat(store_ref, ':', source_item_code)) FILTER (
            WHERE store_price_id IS NOT NULL
              AND store_price_content_matches = false
          ),
          '[]'::jsonb
        ) AS store_price_content_mismatches
      FROM resolved
    `,
    [JSON.stringify(sourceTargets), IMPORT_POLICY],
  );
  const sourceCounts = sourceResult.rows[0];
  const missingSources = sourceCounts.missing_sources ?? [];
  const missingPrices = sourceCounts.missing_prices ?? [];
  const sourceContentMismatches = sourceCounts.source_content_mismatches ?? [];
  const storePriceContentMismatches = sourceCounts.store_price_content_mismatches ?? [];
  const expectedSourceRows = sourceTargets.length;
  assert(missingSources.length === 0, `Missing broader-store import source rows: ${missingSources.join(", ")}.`);
  assert(missingPrices.length === 0, `Missing broader-store import price rows: ${missingPrices.join(", ")}.`);
  assert(
    sourceCounts.source_products === expectedSourceRows,
    `Expected ${expectedSourceRows} broader-store import source rows, found ${sourceCounts.source_products}.`,
  );
  assert(
    sourceCounts.store_prices === expectedSourceRows,
    `Expected ${expectedSourceRows} broader-store import store-price rows, found ${sourceCounts.store_prices}.`,
  );
  assert(
    sourceCounts.content_bound_source_products === expectedSourceRows,
    `Broader-store import source content mismatches: ${sourceContentMismatches.join(", ")}.`,
  );
  assert(
    sourceCounts.content_bound_store_prices === expectedSourceRows,
    `Broader-store import store-price content mismatches: ${storePriceContentMismatches.join(", ")}.`,
  );

  return {
    active_aliases_for_imported_barcodes: aliasCounts.active_alias_rows,
    broader_proof_stores: storeCounts.broader_proof_stores,
    canonical_products: aliasCounts.alias_rows,
    content_bound_alias_rows: aliasCounts.content_bound_alias_rows,
    content_bound_source_products: sourceCounts.content_bound_source_products,
    content_bound_store_prices: sourceCounts.content_bound_store_prices,
    content_bound_store_rows: storeCounts.content_bound_store_rows,
    inactive_product_aliases: aliasCounts.inactive_alias_rows,
    source_products: sourceCounts.source_products,
    store_prices: sourceCounts.store_prices,
  };
}

function buildResult({ artifacts, databaseCounts, mode, options, plan }) {
  const fullDetail = options.reportDetail === "full";
  const writeStrategy =
    databaseCounts && typeof databaseCounts.write_strategy === "string"
      ? databaseCounts.write_strategy
      : null;
  const wroteTruthRows = mode === "write" && writeStrategy === "row_by_row_upsert";
  const counts = {
    accepted_candidates: plan.acceptedCandidates.length,
    accepted_source_rows: plan.acceptedCandidates.length,
    accepted_store_prices: plan.acceptedCandidates.length,
    broader_proof_stores: plan.broaderProofStores.length,
    rejected_candidates: Object.values(plan.rejectedReasonCounts).reduce((sum, count) => sum + count, 0),
  };

  return {
    artifactKind: "broader_store_exact_code_cheaper_import_report",
    artifactVersion: "1.0",
    mode,
    status:
      mode === "dry-run"
        ? "dry_run_valid"
        : mode === "verify-only"
          ? "verification_completed"
          : writeStrategy === "verified_existing_noop"
            ? "write_verified_existing_noop"
            : "write_completed",
    capabilityFlags: {
      activeAliasesWritten: false,
      aliasActivationAllowed: false,
      canonicalProductsWritten: wroteTruthRows,
      fuzzyMatchingAllowed: false,
      liveProofPromoted: false,
      sourceProductsWritten: wroteTruthRows,
      stagingRowsWritten: false,
      storePricesWritten: wroteTruthRows,
    },
    counts,
    databaseCounts,
    generatedAt: new Date().toISOString(),
    inputRefs: {
      gap_report: artifacts.paths.gapReportPath,
      gap_report_sha256: artifacts.gapReportSha256,
    },
    policy: {
      arbitrary_hebrew_receipt_support_claimed: false,
      fuzzy_matching_enabled: false,
      identity_rule: IDENTITY_RULE,
      import_policy: IMPORT_POLICY,
      no_manual_receipt_codes_as_truth: true,
      runtime_use: "exact_code_match_only_when_ocr_or_input_supplies_same_source_code",
    },
    broaderProofStores: plan.broaderProofStores,
    blockers: plan.blockers,
    rejectedReasonCounts: plan.rejectedReasonCounts,
    rejectedSamples: plan.rejectedSamples,
    ...(fullDetail
      ? { acceptedCandidates: plan.acceptedCandidates }
      : {
          acceptedCandidatesOmitted: plan.acceptedCandidates.length,
          acceptedCandidatesSample: plan.acceptedCandidates.slice(0, 25),
        }),
  };
}

function importId(artifacts, plan) {
  const codes = plan.acceptedCandidates
    .map((candidate) => candidate.source_rows[0].source_item_code)
    .sort()
    .join(",");
  return `broader_store_exact_code_cheaper:${codes}:${artifacts.gapReportSha256.slice(0, 16)}`;
}

function broaderStoreRef(chainKey, storeCode) {
  return `store_${chainKey}_broader_${storeCode}`;
}

function snapshotDateFromSourceFile(sourceFile) {
  const match = String(sourceFile).match(/-(\d{8})(?:[-_]?|\d{4,6})/u);
  if (!match) return new Date().toISOString().slice(0, 10);
  const value = match[1];
  return `${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6, 8)}`;
}

function snapshotDateFromGapReport(gapReport) {
  const generatedAt = nullableString(gapReport?.generated_at);
  if (!generatedAt) return null;
  const value = generatedAt.slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/u.test(value) ? value : null;
}

function classifyBarcodeKind(value) {
  const code = nullableString(value);
  if (!code || !/^\d+$/u.test(code)) return "invalid";
  if (/^2/u.test(code) && (code.length === 7 || code.length === 13)) return "weighted_internal";
  if (code.length === 13) return "global_ean13";
  if (code.length === 12) return "global_upca";
  if (code.length >= 8 && code.length <= 14) return "chain_private";
  return "invalid";
}

function addRejected(counts, samples, reason, input) {
  counts[reason] = (counts[reason] ?? 0) + 1;
  if (samples.length < 25) {
    samples.push({
      reason,
      receipt_code: input?.receipt_code ?? null,
      source_row_ref: input?.source_evidence?.cheapest_official_source_row?.source_row_ref ?? null,
    });
  }
}

function normalizeWhitespace(value) {
  return String(value).trim().replace(/\s+/gu, " ");
}

function nullableString(value) {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : null;
}

function isPositiveNumber(value) {
  return Number.isFinite(Number(value)) && Number(value) > 0;
}

function isNonNegativeNumber(value) {
  return Number.isFinite(Number(value)) && Number(value) >= 0;
}

function maxDate(values) {
  const dates = values.filter(Boolean).sort();
  assert(dates.length > 0, "Cannot derive import snapshot date without accepted source rows.");
  return dates.at(-1);
}

function uniqueStrings(values) {
  return [...new Set(values.filter((value) => typeof value === "string" && value.length > 0))].sort();
}

function sha256(text) {
  return createHash("sha256").update(text).digest("hex");
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function printHelp() {
  console.log(`Usage: pnpm --dir web db:import:broader-store-exact-code-cheaper -- [options]

Builds or writes a controlled broader-store exact-code cheaper import from the
current receipt runtime gap report. Default mode is dry-run and writes nothing.

Options:
  --gap-report FILE          Current receipt runtime gap report
  --report-detail full|summary
  --write                    Write canonical/source/inactive-alias/store-price rows
  --verify-only              Verify previously written rows`);
}

export const __testExports = {
  buildImportPlan,
  isRecoverableImportVerificationFailure,
  verifyImport,
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  });
}
