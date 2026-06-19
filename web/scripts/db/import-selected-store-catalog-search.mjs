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
const IMPORT_LOCK_NAMESPACE = 539062602;
const IMPORT_LOCK_KEY = 9;
const IMPORT_POLICY = "selected_store_catalog_search_import_2026_06_19";
const SEED_ALIAS_POLICY = "inactive_candidate_only_until_evaluator_promotion";
const COMPATIBLE_EXISTING_SOURCE_POLICIES = new Set([
  IMPORT_POLICY,
  "selected_store_official_exact_code_expansion_2026_06_18",
]);
const SELECTED_PROOF_STORES = [
  {
    chainCode: "7290027600007",
    chainKey: "shufersal",
    externalStoreId: "179",
    storeRef: "store_shufersal_express_ramat_gan_haraa_152",
  },
  {
    chainCode: "7290058140886",
    chainKey: "rami_levy",
    externalStoreId: "055",
    storeRef: "store_rami_levy_ramat_hahayal_dvora_127",
  },
];
const GLOBAL_CODE_KINDS = new Set(["global_ean13", "global_upca"]);
const SAMPLE_LIMIT = 25;

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const input = options.fixturePath
    ? await loadFixtureInput(options.fixturePath)
    : await loadDatabaseInput(options);
  const plan = buildImportPlan(input);

  if (options.verifyOnly || options.write) {
    const client = createClient();
    await client.connect();
    try {
      await configureDatabaseSession(client);
      if (options.verifyOnly) {
        const targets = await resolveDatabaseTargets(client, plan);
        const databaseCounts = withSkippedConflictEvidence(await verifyImport(client, targets), targets);
        process.stdout.write(
          `${JSON.stringify(buildResult({ databaseCounts, input, mode: "verify-only", options, plan }), null, 2)}\n`,
        );
        return;
      }

      await client.query("BEGIN");
      try {
        await acquireImportLock(client);
        const databaseCounts = await runImport(client, plan, input);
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

function parseArgs(argv) {
  const options = {
    fixturePath: null,
    format: "json",
    reportDetail: "summary",
    snapshotId: null,
    verifyOnly: false,
    write: false,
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

    if (arg === "--report-detail") {
      const value = requireNextArg(argv, index, arg);
      if (value !== "summary" && value !== "full") {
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

async function loadFixtureInput(fixturePath) {
  const file = await loadJsonWithText(fixturePath);
  return {
    inputRef: path.relative(REPO_ROOT, fixturePath),
    inputSha256: sha256(file.text),
    mode: "fixture",
    snapshot: {
      id: String(file.value.snapshot?.id ?? "fixture"),
      snapshot_date: nullableString(file.value.snapshot?.snapshot_date),
      source: nullableString(file.value.snapshot?.source) ?? "fixture",
    },
    stagingRows: normalizeStagingRows(file.value.stagingRows ?? [], file.value.snapshot?.snapshot_date),
  };
}

async function loadDatabaseInput(options) {
  const client = createClient();
  await client.connect();
  try {
    await configureDatabaseSession(client);
    const snapshot = await loadSnapshot(client, options.snapshotId);
    const stagingRows = await loadStagingRows(client, snapshot.id, snapshot.snapshot_date);
    return {
      inputRef: "postgres_staging_price_rows",
      inputSha256: null,
      mode: "postgres",
      snapshot,
      stagingRows,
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

async function loadStagingRows(client, snapshotId, snapshotDate) {
  const selectedConditions = SELECTED_PROOF_STORES.map(
    (_, index) => `(chain_key = $${index * 2 + 2} AND store_code = $${index * 2 + 3})`,
  ).join(" OR ");
  const values = [
    snapshotId,
    ...SELECTED_PROOF_STORES.flatMap((store) => [store.chainKey, store.externalStoreId]),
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
  return normalizeStagingRows(result.rows, snapshotDate);
}

function buildImportPlan(input) {
  const selectedStoreByKey = new Map(
    SELECTED_PROOF_STORES.map((store) => [`${store.chainKey}:${store.externalStoreId}`, store]),
  );
  const selectedRows = input.stagingRows.filter((row) =>
    selectedStoreByKey.has(`${row.chain_key}:${row.store_code}`),
  );
  const byItemCode = groupBy(selectedRows, (row) => row.item_code || "__missing_code__");
  const acceptedCandidates = [];
  const blockedReasonCounts = {};
  const blockedSamples = [];

  for (const [itemCode, rows] of byItemCode.entries()) {
    if (itemCode === "__missing_code__") {
      for (const row of rows) addBlocked(blockedReasonCounts, blockedSamples, "missing_item_code", row);
      continue;
    }

    const unsupportedRows = rows.filter((row) => rowRejectReason(row));
    for (const row of unsupportedRows) {
      addBlocked(blockedReasonCounts, blockedSamples, rowRejectReason(row), row);
    }

    const supportedRows = rows.filter((row) => !rowRejectReason(row));
    if (supportedRows.length === 0) continue;

    const duplicateStoreKeys = duplicateKeys(supportedRows, (row) => `${row.chain_key}:${row.store_code}`);
    if (duplicateStoreKeys.length > 0) {
      addBlocked(blockedReasonCounts, blockedSamples, "duplicate_selected_store_code", supportedRows[0]);
      continue;
    }

    const chainCount = new Set(supportedRows.map((row) => row.chain_key)).size;
    if (chainCount >= 2) {
      const conflicts = identityConflicts(supportedRows);
      if (conflicts.length > 0) {
        addBlocked(blockedReasonCounts, blockedSamples, "ambiguous_global_code_group", supportedRows[0], conflicts);
        continue;
      }
      acceptedCandidates.push(buildGroupedGlobalCandidate(itemCode, supportedRows));
      continue;
    }

    for (const row of supportedRows) {
      acceptedCandidates.push(buildSingleSourceCandidate(row));
    }
  }

  return {
    acceptedCandidates,
    blockedReasonCounts,
    blockedSamples,
    blockers: [
      "active_aliases_still_require_manifest_evaluator_gate",
      "runtime_fuzzy_matching_disabled",
      "broad_arbitrary_receipt_support_not_claimed",
      "chain_private_source_code_alias_policy_pending",
    ],
    selectedStores: SELECTED_PROOF_STORES,
  };
}

function rowRejectReason(row) {
  const kind = row.code_classification.barcodeKind;
  if (row.code_classification.isWeighted) return "weighted_internal_code";
  if (kind === "chain_private") return "source_code_alias_policy_pending:chain_private";
  if (!GLOBAL_CODE_KINDS.has(kind)) return "unsupported_barcode_kind";
  if (!Number.isFinite(Number(row.item_price)) || Number(row.item_price) < 0) return "invalid_item_price";
  if (!row.item_name || !row.normalized_name) return "missing_name";
  return null;
}

function buildGroupedGlobalCandidate(itemCode, rows) {
  const orderedRows = orderRowsBySelectedStores(rows);
  const preferredRow = choosePreferredCanonicalRow(orderedRows);
  const quantityValues = uniqueNonNull(orderedRows.map((row) => row.quantity_value));
  const quantityUnits = uniqueNonNull(orderedRows.map((row) => row.quantity_unit));
  return {
    barcode_kind: orderedRows[0].code_classification.barcodeKind,
    canonical_key: `cp_catalog_search_global_${itemCode}`,
    canonical_name: preferredRow.item_name,
    identity_rule: "same_valid_global_barcode_in_locked_selected_stores",
    manufacturer_name: commonValue(orderedRows.map((row) => row.manufacturer_name)),
    normalized_name: preferredRow.normalized_name,
    quantity_unit: quantityUnits.length === 1 ? quantityUnits[0] : null,
    quantity_value: quantityValues.length === 1 ? quantityValues[0] : null,
    source_rows: orderedRows.map(sourceRowForCandidate),
    unit_of_measure: commonValue(orderedRows.map((row) => row.unit_of_measure)),
  };
}

function buildSingleSourceCandidate(row) {
  return {
    barcode_kind: row.code_classification.barcodeKind,
    canonical_key: `cp_catalog_search_single_${row.chain_key}_${row.store_code}_${row.item_code}`,
    canonical_name: row.item_name,
    identity_rule: "single_selected_store_valid_global_barcode_searchable",
    manufacturer_name: row.manufacturer_name,
    normalized_name: row.normalized_name,
    quantity_unit: row.quantity_unit,
    quantity_value: row.quantity_value,
    source_rows: [sourceRowForCandidate(row)],
    unit_of_measure: row.unit_of_measure,
  };
}

function sourceRowForCandidate(row) {
  const store = SELECTED_PROOF_STORES.find(
    (candidate) => candidate.chainKey === row.chain_key && candidate.externalStoreId === row.store_code,
  );
  assert(store, `Unsupported selected store row ${row.chain_key}:${row.store_code}.`);
  return {
    barcode_kind: row.code_classification.barcodeKind,
    chain_code: row.chain_code ?? store.chainCode,
    chain_key: row.chain_key,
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
    snapshot_date: row.snapshot_date,
    store_code: row.store_code,
    store_ref: store.storeRef,
    unit_of_measure: row.unit_of_measure,
    unit_price: row.unit_price,
  };
}

function normalizeStagingRows(rows, snapshotDate) {
  return rows.map((row, index) => {
    const raw = isRecord(row.raw) ? row.raw : {};
    const codeClassification = isRecord(row.code_classification)
      ? row.code_classification
      : isRecord(raw.code_classification)
        ? raw.code_classification
        : {};
    const itemCode = nullableString(row.item_code) ?? "";
    const chainKey = stringField(row.chain_key, `stagingRows[${index}].chain_key`);
    const storeCode = stringField(row.store_code, `stagingRows[${index}].store_code`);
    const sourceFile = nullableString(row.source_file);
    return {
      chain_code: nullableString(row.chain_code),
      chain_key: chainKey,
      code_classification: {
        barcodeKind: nullableString(codeClassification.barcodeKind) ?? "unknown",
        isGlobalBarcode: codeClassification.isGlobalBarcode === true,
        isWeighted: codeClassification.isWeighted === true,
      },
      item_code: itemCode,
      item_name: stringField(row.item_name, `stagingRows[${index}].item_name`),
      item_price: nullableNumber(row.item_price),
      manufacturer_name: nullableString(row.manufacturer_name),
      normalized_name: nullableString(row.normalized_name) ?? nullableString(raw.normalized_name) ?? normalizeText(row.item_name),
      price_update_date: nullableString(row.price_update_date),
      quantity_unit: nullableString(row.quantity_unit),
      quantity_value: nullableNumber(row.quantity_value),
      snapshot_date: nullableString(row.snapshot_date) ?? nullableString(snapshotDate),
      source_file: sourceFile,
      source_row_ref:
        nullableString(row.source_row_ref) ??
        `${sourceFile ?? "staging_price_rows"}#${chainKey}:${storeCode}:${itemCode || index}`,
      store_code: storeCode,
      unit_of_measure: nullableString(row.unit_of_measure) ?? nullableString(raw.unit_of_measure),
      unit_price: nullableNumber(row.unit_price),
    };
  });
}

async function runImport(client, plan, input) {
  const targets = await resolveDatabaseTargets(client, plan);
  if (targets.importCandidates.length === 0) {
    return {
      ...withSkippedConflictEvidence(await verifyImport(client, targets), targets),
      write_strategy: "no_new_candidates_verify_only",
    };
  }

  const snapshotId = await upsertImportSnapshot(client, targets, input);
  const chainIdsByKey = await resolveChains(client, plan.selectedStores);
  const storesByRef = await resolveStores(client, plan.selectedStores, chainIdsByKey);

  for (const candidate of targets.importCandidates) {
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
    ...withSkippedConflictEvidence(await verifyImport(client, targets), targets),
    write_strategy: "row_by_row_upsert",
  };
}

async function resolveDatabaseTargets(client, plan) {
  const importCandidates = [];
  const skippedConflictingCandidates = [];
  const chainIdsByKey = await resolveChains(client, plan.selectedStores);

  for (const candidate of plan.acceptedCandidates) {
    const conflict = await findIncompatibleExistingSource(client, candidate, chainIdsByKey);
    if (conflict) {
      skippedConflictingCandidates.push({
        canonical_key: candidate.canonical_key,
        reason: conflict,
        source_codes: candidate.source_rows.map((row) => row.source_item_code),
      });
      continue;
    }
    importCandidates.push(candidate);
  }

  return {
    importCandidates,
    selectedStores: plan.selectedStores,
    skippedConflictingCandidates,
  };
}

async function findIncompatibleExistingSource(client, candidate, chainIdsByKey) {
  for (const sourceRow of candidate.source_rows) {
    const result = await client.query(
      `
        SELECT
          barcode_kind,
          COALESCE(raw->>'import_policy', raw->>'catalog_expansion_policy') AS source_policy,
          raw->>'canonical_key' AS canonical_key,
          raw->>'identity_rule' AS identity_rule,
          raw->>'store_ref' AS store_ref
        FROM source_products
        WHERE chain_id = $1
          AND source_item_code = $2
      `,
      [chainIdsByKey[sourceRow.chain_key], sourceRow.source_item_code],
    );
    if (result.rowCount > 1) return `duplicate_existing_source:${sourceRow.source_item_code}`;
    if (result.rowCount === 1) {
      const conflict = existingSourceConflict(result.rows[0], candidate, sourceRow);
      if (conflict) return conflict;
    }
  }
  return null;
}

function existingSourceConflict(existingRow, candidate, sourceRow) {
  const policy = existingRow.source_policy;
  if (!COMPATIBLE_EXISTING_SOURCE_POLICIES.has(policy)) {
    return `incompatible_existing_source_policy:${policy ?? "missing"}`;
  }
  if (existingRow.canonical_key !== candidate.canonical_key) {
    return `existing_source_canonical_key_mismatch:${sourceRow.source_item_code}`;
  }
  if (existingRow.identity_rule !== candidate.identity_rule) {
    return `existing_source_identity_rule_mismatch:${sourceRow.source_item_code}`;
  }
  if (existingRow.store_ref !== sourceRow.store_ref) {
    return `existing_source_store_ref_mismatch:${sourceRow.source_item_code}`;
  }
  if (existingRow.barcode_kind !== sourceRow.barcode_kind) {
    return `existing_source_barcode_kind_mismatch:${sourceRow.source_item_code}`;
  }
  return null;
}

async function upsertImportSnapshot(client, targets, input) {
  const snapshotDate = maxDate(
    targets.importCandidates.flatMap((candidate) =>
      candidate.source_rows.map((row) => row.snapshot_date),
    ),
  );
  const sourceMetadata = {
    import_policy: IMPORT_POLICY,
    input_ref: input.inputRef,
    input_sha256: input.inputSha256,
    selected_store_catalog_search_import_id: importId(input),
  };
  const rowCounts = {
    accepted_candidates: targets.importCandidates.length,
    canonical_products: targets.importCandidates.length,
    inactive_product_aliases: targets.importCandidates.length,
    skipped_conflicting_candidates: targets.skippedConflictingCandidates.length,
    source_products: sourceRowCount(targets.importCandidates),
    store_prices: sourceRowCount(targets.importCandidates),
  };

  const existing = await client.query(
    `
      SELECT id
      FROM import_snapshots
      WHERE source = 'portal'
        AND source_metadata->>'selected_store_catalog_search_import_id' = $1
      ORDER BY id ASC
    `,
    [importId(input)],
  );
  assert(existing.rowCount <= 1, "Duplicate selected-store catalog search import snapshot found.");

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
        targets.selectedStores.map((store) => store.chainKey),
        JSON.stringify(rowCounts),
        JSON.stringify(["active_aliases_disabled", "runtime_fuzzy_matching_disabled"]),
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
      targets.selectedStores.map((store) => store.chainKey),
      JSON.stringify(rowCounts),
      JSON.stringify(["active_aliases_disabled", "runtime_fuzzy_matching_disabled"]),
      JSON.stringify(sourceMetadata),
      id,
    ],
  );
  return id;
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
  const reasons = {
    activation_blockers: [
      "active_aliases_require_manifest_evaluator_gate",
      "fuzzy_matching_disabled",
    ],
    barcode_kind: candidate.barcode_kind,
    import_policy: IMPORT_POLICY,
    identity_rule: candidate.identity_rule,
    seed_policy: SEED_ALIAS_POLICY,
    source_evidence_refs: candidate.source_rows.map((row) => row.source_row_ref),
    supporting_store_refs: candidate.source_rows.map((row) => row.store_ref),
  };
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
    canonical_key: candidate.canonical_key,
    import_policy: IMPORT_POLICY,
    identity_rule: candidate.identity_rule,
    price_update_date: sourceRow.price_update_date,
    source_file: sourceRow.source_file,
    source_row_ref: sourceRow.source_row_ref,
    store_ref: sourceRow.store_ref,
  };
  const existing = await client.query(
    `
      SELECT
        id,
        barcode_kind,
        COALESCE(raw->>'import_policy', raw->>'catalog_expansion_policy') AS source_policy,
        raw->>'canonical_key' AS canonical_key,
        raw->>'identity_rule' AS identity_rule,
        raw->>'store_ref' AS store_ref
      FROM source_products
      WHERE chain_id = $1
        AND source_item_code = $2
    `,
    [chainId, sourceRow.source_item_code],
  );
  assert(existing.rowCount <= 1, `Duplicate source_product rows found for ${sourceRow.source_item_code}.`);

  if (existing.rowCount === 1) {
    const existingRow = existing.rows[0];
    const conflict = existingSourceConflict(existingRow, candidate, sourceRow);
    assert(!conflict, `Existing source_product ${sourceRow.source_item_code} conflict: ${conflict}.`);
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
      [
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
        existingRow.id,
      ],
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
      sourceRow.snapshot_date,
      sourceRow.snapshot_date,
      JSON.stringify(raw),
    ],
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

async function verifyImport(client, targets) {
  const aliasTargets = targets.importCandidates.map((candidate) => ({
    barcode_kind: candidate.barcode_kind,
    identity_rule: candidate.identity_rule,
    normalized_alias: candidate.source_rows[0].source_item_code,
    source_evidence_refs: candidate.source_rows.map((row) => row.source_row_ref),
    supporting_store_refs: candidate.source_rows.map((row) => row.store_ref),
  }));
  const sourceTargets = targets.importCandidates.flatMap((candidate) =>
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
            AND product_aliases.reasons->>'import_policy' = $2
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
        coalesce(
          jsonb_agg(normalized_alias) FILTER (WHERE canonical_product_id IS NULL),
          '[]'::jsonb
        ) AS missing_aliases,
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
  assert(missingAliases.length === 0, `Missing catalog search aliases: ${missingAliases.join(", ")}.`);
  assert(
    aliasCounts.alias_rows === expectedAliasRows,
    `Expected ${expectedAliasRows} catalog search aliases, found ${aliasCounts.alias_rows}.`,
  );
  assert(aliasCounts.active_alias_rows === 0, "Catalog search import must not activate aliases.");
  assert(
    aliasCounts.inactive_alias_rows === expectedAliasRows,
    `Expected ${expectedAliasRows} inactive catalog search aliases, found ${aliasCounts.inactive_alias_rows}.`,
  );
  assert(
    aliasCounts.content_bound_alias_rows === expectedAliasRows,
    `Catalog search alias content mismatches: ${aliasContentMismatches.join(", ")}.`,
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
            AND source_products.raw->>'import_policy' = $2
            AND source_products.raw->>'canonical_key' = targets.canonical_key
            AND source_products.raw->>'identity_rule' = targets.identity_rule
            AND source_products.raw->>'price_update_date' = targets.price_update_date::text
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
         AND source_products.raw->>'store_ref' = targets.store_ref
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
  assert(missingSources.length === 0, `Missing catalog search source rows: ${missingSources.join(", ")}.`);
  assert(missingPrices.length === 0, `Missing catalog search price rows: ${missingPrices.join(", ")}.`);
  assert(
    sourceCounts.source_products === expectedSourceRows,
    `Expected ${expectedSourceRows} catalog search source rows, found ${sourceCounts.source_products}.`,
  );
  assert(
    sourceCounts.store_prices === expectedSourceRows,
    `Expected ${expectedSourceRows} catalog search store-price rows, found ${sourceCounts.store_prices}.`,
  );
  assert(
    sourceCounts.content_bound_source_products === expectedSourceRows,
    `Catalog search source content mismatches: ${sourceContentMismatches.join(", ")}.`,
  );
  assert(
    sourceCounts.content_bound_store_prices === expectedSourceRows,
    `Catalog search store-price content mismatches: ${storePriceContentMismatches.join(", ")}.`,
  );

  return {
    active_aliases_for_imported_barcodes: aliasCounts.active_alias_rows,
    content_bound_alias_rows: aliasCounts.content_bound_alias_rows,
    content_bound_source_products: sourceCounts.content_bound_source_products,
    content_bound_store_prices: sourceCounts.content_bound_store_prices,
    inactive_product_aliases: aliasCounts.inactive_alias_rows,
    skipped_conflicting_candidates: targets.skippedConflictingCandidates.length,
    source_products: sourceCounts.source_products,
    store_prices: sourceCounts.store_prices,
  };
}

function withSkippedConflictEvidence(databaseCounts, targets) {
  return {
    ...databaseCounts,
    skipped_conflicting_candidates: targets.skippedConflictingCandidates.length,
    skipped_conflicting_candidates_sample: targets.skippedConflictingCandidates.slice(0, SAMPLE_LIMIT),
  };
}

function buildResult({ databaseCounts, input, mode, options, plan }) {
  const fullDetail = options.reportDetail === "full";
  const writeStrategy =
    databaseCounts && typeof databaseCounts.write_strategy === "string"
      ? databaseCounts.write_strategy
      : null;
  const wroteTruthRows = mode === "write" && writeStrategy === "row_by_row_upsert";
  const counts = {
    accepted_new_candidates: plan.acceptedCandidates.length,
    accepted_new_source_rows: sourceRowCount(plan.acceptedCandidates),
    blocked_candidates: Object.values(plan.blockedReasonCounts).reduce((sum, count) => sum + count, 0),
    selected_stores: plan.selectedStores.length,
  };

  return {
    artifactKind: "selected_store_catalog_search_import_report",
    artifactVersion: "1.0",
    mode,
    status:
      mode === "dry-run"
        ? "dry_run_valid"
        : mode === "verify-only"
          ? "verification_completed"
          : "write_completed",
    capabilityFlags: {
      activeAliasesWritten: false,
      aliasActivationAllowed: false,
      canonicalProductsWritten: wroteTruthRows,
      fuzzyMatchingAllowed: false,
      liveProofPromoted: false,
      sourceProductsWritten: wroteTruthRows,
      storePricesWritten: wroteTruthRows,
    },
    counts,
    databaseCounts,
    generatedAt: new Date().toISOString(),
    inputRefs: {
      input_ref: input.inputRef,
      input_sha256: input.inputSha256,
      snapshot_id: input.snapshot.id,
      snapshot_date: input.snapshot.snapshot_date,
    },
    policy: {
      arbitrary_hebrew_receipt_support_claimed: false,
      customer_facing_cheaper_evidence_requires_strictly_cheaper_price: true,
      fuzzy_matching_enabled: false,
      import_policy: IMPORT_POLICY,
      no_manual_receipt_codes_as_truth: true,
    },
    blockers: plan.blockers,
    blockedReasonCounts: plan.blockedReasonCounts,
    blockedSamples: plan.blockedSamples,
    selectedStores: plan.selectedStores,
    ...(fullDetail
      ? { acceptedCandidates: plan.acceptedCandidates }
      : {
          acceptedCandidatesOmitted: plan.acceptedCandidates.length,
          acceptedCandidatesSample: plan.acceptedCandidates.slice(0, SAMPLE_LIMIT),
        }),
  };
}

function sourceRowCount(candidates) {
  return candidates.reduce((sum, candidate) => sum + candidate.source_rows.length, 0);
}

function addBlocked(counts, samples, reason, row, conflicts = []) {
  counts[reason] = (counts[reason] ?? 0) + 1;
  if (samples.length < SAMPLE_LIMIT) {
    samples.push({
      chain_key: row.chain_key,
      conflicts,
      item_code: row.item_code,
      item_name: row.item_name,
      reason,
      source_row_ref: row.source_row_ref,
      store_code: row.store_code,
    });
  }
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

function orderRowsBySelectedStores(rows) {
  return SELECTED_PROOF_STORES.flatMap((store) =>
    rows.filter((row) => row.chain_key === store.chainKey && row.store_code === store.externalStoreId),
  );
}

function choosePreferredCanonicalRow(rows) {
  const sorted = [...rows].sort((left, right) => {
    if (left.chain_key !== right.chain_key) {
      return left.chain_key === "shufersal" ? -1 : 1;
    }
    return String(left.item_name).length - String(right.item_name).length;
  });
  return sorted[0];
}

async function resolveChains(client, selectedStores) {
  const ids = {};
  for (const store of selectedStores) {
    const result = await client.query("SELECT id FROM chains WHERE chain_code = $1", [
      store.chainCode,
    ]);
    assert(result.rowCount === 1, `Expected seeded chain row for ${store.chainKey}.`);
    ids[store.chainKey] = result.rows[0].id;
  }
  return ids;
}

async function resolveStores(client, selectedStores, chainIdsByKey) {
  const ids = {};
  for (const store of selectedStores) {
    const result = await client.query(
      `
        SELECT id
        FROM stores
        WHERE chain_id = $1
          AND external_store_id = $2
      `,
      [chainIdsByKey[store.chainKey], store.externalStoreId],
    );
    assert(result.rowCount === 1, `Expected seeded store row for ${store.storeRef}.`);
    ids[store.storeRef] = result.rows[0].id;
  }
  return ids;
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

function duplicateKeys(values, keyFn) {
  const counts = new Map();
  for (const value of values) {
    const key = keyFn(value);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts.entries()].filter(([, count]) => count > 1).map(([key]) => key);
}

function normalizeText(value) {
  return nullableString(value)?.replace(/\s+/gu, " ").trim() ?? null;
}

function normalizeQuantityUnit(value) {
  const normalized = normalizeText(value);
  if (!normalized) return null;
  const compact = normalized.replace(/["׳']/gu, "");
  if (["גרם", "גרמים", "ג", "גר"].includes(compact)) return "גרם";
  if (["קילוגרם", "קילוגרמים", "קג"].includes(compact)) return "קילוגרם";
  if (["מיליליטר", "מיליליטרים", "מל"].includes(compact)) return "מיליליטר";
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

function commonValue(values) {
  const unique = uniqueNonNull(values);
  return unique.length === 1 ? unique[0] : null;
}

function maxDate(values) {
  const dates = values.filter(Boolean).sort();
  assert(dates.length > 0, "Cannot derive import snapshot date without accepted source rows.");
  return dates.at(-1);
}

function importId(input) {
  return `selected_store_catalog_search:${input.mode}:${input.snapshot.id}:${input.snapshot.snapshot_date ?? "unknown"}`;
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

function sha256(text) {
  return createHash("sha256").update(text).digest("hex");
}

function databaseUrl() {
  const url = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      "Set TEST_DATABASE_URL or DATABASE_URL before running selected-store catalog search import write/verify mode.",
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

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function printHelp() {
  console.log(`Usage: pnpm --dir web db:import:selected-store-catalog-search -- [options]

Options:
  --fixture PATH         Run against fixture stagingRows instead of Postgres.
  --snapshot-id ID       Completed staging snapshot to inspect. Defaults to latest portal snapshot.
  --write               Write controlled import rows.
  --verify-only         Verify previously written rows.
  --report-detail full  Include all accepted candidates.
  --format json         Output JSON. This is the only supported format.
`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  });
}

export const __testExports = {
  buildImportPlan,
  existingSourceConflict,
  loadSnapshot,
  loadStagingRows,
  resolveDatabaseTargets,
  verifyImport,
};
