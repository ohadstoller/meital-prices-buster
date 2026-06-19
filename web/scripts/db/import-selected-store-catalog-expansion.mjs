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

const DEFAULT_MAPPING_CONTRACT_PATH = path.join(
  REPO_ROOT,
  "docs/data/mvp-canonical-seed-import-mapping-contract.json",
);
const DEFAULT_FIXTURE_PATH = path.join(REPO_ROOT, "docs/data/mvp-canonical-seed-fixture.json");
const EXPANSION_LOCK_NAMESPACE = 539062602;
const EXPANSION_LOCK_KEY = 4;
const SEED_ALIAS_POLICY = "inactive_candidate_only_until_evaluator_promotion";
const EXPANSION_POLICY = "selected_store_official_exact_code_expansion_2026_06_18";

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const artifacts = await loadArtifacts(options);
  const plan = buildExpansionPlan(artifacts, options);

  if (options.verifyOnly) {
    const client = createClient();
    await client.connect();
    try {
      await configureDatabaseSession(client);
      const databaseCounts = await verifyExpansion(client, plan);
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
      await acquireExpansionLock(client);
      const databaseCounts = await runExpansionImport(client, plan, artifacts);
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
    autoDecisionsPath: null,
    fixturePath: DEFAULT_FIXTURE_PATH,
    format: "json",
    mappingContractPath: DEFAULT_MAPPING_CONTRACT_PATH,
    reportDetail: "summary",
    stagingReportPath: null,
    verifyOnly: false,
    write: false,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--") continue;

    if (arg === "--staging-report") {
      options.stagingReportPath = path.resolve(requireNextArg(argv, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--auto-decisions") {
      options.autoDecisionsPath = path.resolve(requireNextArg(argv, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--mapping-contract") {
      options.mappingContractPath = path.resolve(requireNextArg(argv, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--fixture") {
      options.fixturePath = path.resolve(requireNextArg(argv, index, arg));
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

  if (!options.stagingReportPath) {
    throw new Error("--staging-report is required.");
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
  const [stagingFile, mappingFile, fixtureFile, autoDecisionFile] = await Promise.all([
    loadJsonWithText(options.stagingReportPath),
    loadJsonWithText(options.mappingContractPath),
    loadJsonWithText(options.fixturePath),
    options.autoDecisionsPath ? loadJsonWithText(options.autoDecisionsPath) : Promise.resolve(null),
  ]);
  validateArtifacts(stagingFile.value, mappingFile.value, fixtureFile.value, autoDecisionFile?.value);
  return {
    autoDecisionReport: autoDecisionFile?.value ?? null,
    autoDecisionReportSha256: autoDecisionFile ? sha256(autoDecisionFile.text) : null,
    fixture: fixtureFile.value,
    fixtureSha256: sha256(fixtureFile.text),
    mappingContract: mappingFile.value,
    paths: {
      autoDecisionsPath: options.autoDecisionsPath
        ? path.relative(REPO_ROOT, options.autoDecisionsPath)
        : null,
      fixturePath: path.relative(REPO_ROOT, options.fixturePath),
      mappingContractPath: path.relative(REPO_ROOT, options.mappingContractPath),
      stagingReportPath: path.relative(REPO_ROOT, options.stagingReportPath),
    },
    stagingReport: stagingFile.value,
    stagingReportSha256: sha256(stagingFile.text),
  };
}

async function loadJsonWithText(filePath) {
  const text = await readFile(filePath, "utf8");
  return {
    text,
    value: JSON.parse(text),
  };
}

function validateArtifacts(stagingReport, mappingContract, fixture, autoDecisionReport) {
  assert(
    stagingReport?.artifactKind === "official_catalog_staging_report",
    "Unsupported staging report: expected official_catalog_staging_report.",
  );
  assert(Array.isArray(stagingReport.stagingRows), "Staging report must include full stagingRows.");
  assert(
    stagingReport.capabilityFlags?.canonicalWritesAllowed === false &&
      stagingReport.capabilityFlags?.sourceProductsWritten === false &&
      stagingReport.capabilityFlags?.productAliasesWritten === false &&
      stagingReport.capabilityFlags?.storePricesWritten === false,
    "Staging report must be fail-closed for truth-table writes.",
  );
  assert(
    Array.isArray(mappingContract?.chain_store_prerequisites),
    "Mapping contract must include chain_store_prerequisites[].",
  );
  assert(
    Array.isArray(fixture?.barcode_alias_candidates),
    "Fixture must include barcode_alias_candidates[].",
  );
  if (autoDecisionReport) {
    assert(
      autoDecisionReport.artifactKind === "selected_store_source_review_auto_decisions",
      "Unsupported auto-decisions report: expected selected_store_source_review_auto_decisions.",
    );
    assert(Array.isArray(autoDecisionReport.rows), "Auto-decisions report must include rows[].");
    assert(
      autoDecisionReport.capabilityFlags?.canonicalWritesAllowed === false &&
        autoDecisionReport.capabilityFlags?.sourceProductsWritten === false &&
        autoDecisionReport.capabilityFlags?.productAliasesWritten === false &&
        autoDecisionReport.capabilityFlags?.storePricesWritten === false &&
        autoDecisionReport.capabilityFlags?.fuzzyMatchingAllowed === false,
      "Auto-decisions report must be fail-closed for DB writes and fuzzy matching.",
    );
  }
}

function buildExpansionPlan(artifacts) {
  const selectedStores = loadSelectedStores(artifacts.mappingContract);
  const autoDecisionFilter = buildAutoDecisionFilter(artifacts.autoDecisionReport);
  const existingFixtureCodes = new Set(
    artifacts.fixture.barcode_alias_candidates.map((alias) => String(alias.normalized_alias)),
  );
  const selectedStoreKeys = new Set(selectedStores.map((store) => storeKey(store)));
  const selectedRows = artifacts.stagingReport.stagingRows.filter((row) =>
    selectedStoreKeys.has(`${row.chain_key}:${row.store_code}`),
  );
  const rowsByCode = new Map();
  const rejectedSamples = [];
  const rejectedReasonCounts = {};

  for (const row of selectedRows) {
    const reason = rowRejectReason(row);
    if (reason) {
      addRejected(rejectedReasonCounts, rejectedSamples, reason, row);
      continue;
    }

    const bucket = rowsByCode.get(row.item_code) ?? [];
    bucket.push(row);
    rowsByCode.set(row.item_code, bucket);
  }

  const acceptedCandidates = [];
  for (const [code, rows] of [...rowsByCode.entries()].sort(([left], [right]) =>
    left.localeCompare(right),
  )) {
    if (autoDecisionFilter && !autoDecisionFilter.acceptedCodes.has(code)) {
      addRejected(rejectedReasonCounts, rejectedSamples, "not_auto_decision_accepted_candidate", rows[0]);
      continue;
    }

    if (existingFixtureCodes.has(code)) {
      addRejected(rejectedReasonCounts, rejectedSamples, "existing_exact_code_in_seed_fixture", rows[0]);
      continue;
    }

    const rowsBySelectedStore = new Map();
    let duplicateSelectedStore = false;
    for (const row of rows) {
      const key = `${row.chain_key}:${row.store_code}`;
      if (rowsBySelectedStore.has(key)) duplicateSelectedStore = true;
      rowsBySelectedStore.set(key, row);
    }

    if (duplicateSelectedStore) {
      addRejected(rejectedReasonCounts, rejectedSamples, "duplicate_selected_store_code", rows[0]);
      continue;
    }

    const missingStores = selectedStores.filter((store) => !rowsBySelectedStore.has(storeKey(store)));
    if (missingStores.length > 0) {
      addRejected(rejectedReasonCounts, rejectedSamples, "missing_selected_store_code", rows[0]);
      continue;
    }

    const orderedRows = selectedStores.map((store) => {
      const row = rowsBySelectedStore.get(storeKey(store));
      return {
        ...row,
        store_ref: store.storeRef,
      };
    });
    if (autoDecisionFilter) {
      assertAutoDecisionSourceRowsMatch(autoDecisionFilter, code, orderedRows);
    }
    acceptedCandidates.push(buildAcceptedCandidate(code, orderedRows));
  }
  if (autoDecisionFilter) {
    const acceptedCodes = new Set(
      acceptedCandidates.map((candidate) => candidate.source_rows[0].source_item_code),
    );
    const missingAcceptedCodes = [...autoDecisionFilter.acceptedCodes].filter(
      (code) => !acceptedCodes.has(code),
    );
    assert(
      missingAcceptedCodes.length === 0,
      `Auto-accepted codes missing from selected-store staging candidates: ${missingAcceptedCodes.join(", ")}.`,
    );
  }

  return {
    acceptedCandidates,
    blockers:
      acceptedCandidates.length === 0
        ? ["no_new_both_selected_store_global_barcode_candidates"]
        : [
            "active_aliases_still_require_manifest_evaluator_gate",
            "fuzzy_matching_disabled",
            "broad_arbitrary_receipt_support_not_claimed",
          ],
    rejectedReasonCounts,
    rejectedSamples,
    selectedStores,
    sourceFiles: artifacts.stagingReport.sourceFiles.map(sanitizeSourceFileForEvidence),
  };
}

function buildAutoDecisionFilter(autoDecisionReport) {
  if (!autoDecisionReport) return null;
  const acceptedCodes = new Set();
  const acceptedSourceIdentityKeysByCode = new Map();
  for (const row of autoDecisionReport.rows) {
    if (row.automated_decision !== "auto_accept_same_product_candidate") continue;
    assert(!acceptedCodes.has(String(row.item_code)), `Duplicate auto-accepted row ${row.item_code}.`);
    assert(row.code_shape === "global_ean13_shape", `Auto-accepted row ${row.item_code} must be global EAN-13.`);
    assert(row.confidence === "high", `Auto-accepted row ${row.item_code} must be high confidence.`);
    assert(
      Array.isArray(row.decision_blockers) && row.decision_blockers.length === 0,
      `Auto-accepted row ${row.item_code} must not include decision blockers.`,
    );
    assert(
      row.source_evidence?.selected_store_rows_present === true,
      `Auto-accepted row ${row.item_code} must prove selected-store source rows.`,
    );
    assert(
      row.identity_signals?.strong_name_evidence === true,
      `Auto-accepted row ${row.item_code} must prove strong name evidence.`,
    );
    assert(
      row.identity_signals?.package_conflict_detected === false,
      `Auto-accepted row ${row.item_code} must not include package conflicts.`,
    );
    assert(
      Array.isArray(row.identity_signals?.variant_conflicts) &&
        row.identity_signals.variant_conflicts.length === 0,
      `Auto-accepted row ${row.item_code} must not include variant conflicts.`,
    );
    assert(
      row.import_gate?.may_import_in_separate_controlled_slice === true,
      `Auto-accepted row ${row.item_code} must set may_import_in_separate_controlled_slice=true.`,
    );
    const sourceRows = Array.isArray(row.source_rows) ? row.source_rows : [];
    const sourceIdentityKeys = new Set(
      sourceRows.map((sourceRow) => sourceIdentityKey(sourceRow)).filter(Boolean),
    );
    const sourceRefs = new Set(
      sourceRows
        .map((sourceRow) => sourceRow?.source_row_ref)
        .filter((sourceRef) => typeof sourceRef === "string" && sourceRef.length > 0),
    );
    assert(sourceRefs.size === 2, `Auto-accepted row ${row.item_code} must include two source refs.`);
    assert(sourceIdentityKeys.size === 2, `Auto-accepted row ${row.item_code} must include two source identity keys.`);
    acceptedCodes.add(String(row.item_code));
    acceptedSourceIdentityKeysByCode.set(String(row.item_code), sourceIdentityKeys);
  }
  assert(acceptedCodes.size > 0, "Auto-decisions report has no accepted candidates to import.");
  return { acceptedCodes, acceptedSourceIdentityKeysByCode };
}

function assertAutoDecisionSourceRowsMatch(autoDecisionFilter, code, orderedRows) {
  const expectedSourceIdentityKeys = autoDecisionFilter.acceptedSourceIdentityKeysByCode.get(code);
  assert(expectedSourceIdentityKeys, `Auto-accepted code ${code} is missing source identity evidence.`);
  const actualSourceIdentityKeys = new Set(orderedRows.map((row) => sourceIdentityKey(row)).filter(Boolean));
  const missingIdentityKeys = [...expectedSourceIdentityKeys].filter(
    (identityKey) => !actualSourceIdentityKeys.has(identityKey),
  );
  assert(
    missingIdentityKeys.length === 0,
    `Auto-accepted code ${code} does not match evaluated source identities: ${missingIdentityKeys.join(", ")}.`,
  );
}

function sourceIdentityKey(row) {
  if (!row?.chain_key || !row?.store_code || !row?.item_name) return null;
  return [row.chain_key, String(row.store_code), normalizeIdentityName(row.item_name)].join(":");
}

function normalizeIdentityName(value) {
  return String(value)
    .replace(/[״׳"']/gu, "")
    .replace(/[+]/gu, " ")
    .replace(/([א-ת])(\d)/gu, "$1 $2")
    .replace(/(\d)([א-ת])/gu, "$1 $2")
    .replace(/[^\p{L}\p{N}.]+/gu, " ")
    .replace(/\s+/gu, " ")
    .trim()
    .toLowerCase();
}

function sanitizeSourceFileForEvidence(sourceFile) {
  return {
    ...sourceFile,
    ...(typeof sourceFile.download_url === "string"
      ? { download_url: sanitizeUrlForEvidence(sourceFile.download_url) }
      : {}),
  };
}

function sanitizeUrlForEvidence(value) {
  try {
    const url = new URL(value);
    url.search = "";
    url.hash = "";
    return url.toString();
  } catch {
    return value.split("?")[0].split("#")[0];
  }
}

function loadSelectedStores(mappingContract) {
  const stores = mappingContract.chain_store_prerequisites.map((store) => ({
    chainCode: String(store.chain_code),
    chainKey: String(store.chain_key),
    externalStoreId: String(store.external_store_id),
    storeRef: String(store.store_ref),
  }));
  assert(stores.length === 2, `Expected exactly 2 selected proof stores; found ${stores.length}.`);
  assert(
    stores.some((store) => store.chainKey === "shufersal" && store.externalStoreId === "179"),
    "Selected proof stores must include Shufersal store 179.",
  );
  assert(
    stores.some((store) => store.chainKey === "rami_levy" && store.externalStoreId === "055"),
    "Selected proof stores must include Rami Levy store 055.",
  );
  return stores;
}

function storeKey(store) {
  return `${store.chainKey}:${store.externalStoreId}`;
}

function rowRejectReason(row) {
  const kind = row.code_classification?.barcodeKind;
  if (kind !== "global_ean13" && kind !== "global_upca") return `unsupported_barcode_kind:${kind ?? "missing"}`;
  if (row.code_classification?.isWeighted) return "weighted_internal_code";
  if (!Number.isFinite(Number(row.item_price)) || Number(row.item_price) < 0) return "invalid_item_price";
  if (row.quantity_value !== null && row.quantity_value !== undefined && Number(row.quantity_value) <= 0) {
    return "invalid_quantity_value";
  }
  if (!row.item_name || !row.normalized_name) return "missing_name";
  return null;
}

function addRejected(counts, samples, reason, row) {
  counts[reason] = (counts[reason] ?? 0) + 1;
  if (samples.length < 50) {
    samples.push({
      chain_key: row.chain_key,
      item_code: row.item_code,
      item_name: row.item_name,
      reason,
      source_row_ref: row.source_row_ref,
      store_code: row.store_code,
    });
  }
}

function buildAcceptedCandidate(code, rows) {
  const preferredRow = choosePreferredCanonicalRow(rows);
  const quantityValues = uniqueNonNull(rows.map((row) => row.quantity_value));
  const quantityUnits = uniqueNonNull(rows.map((row) => row.quantity_unit));
  const manufacturers = uniqueNonNull(rows.map((row) => row.manufacturer_name));
  const unitOfMeasures = uniqueNonNull(rows.map((row) => row.unit_of_measure));
  const barcodeKind = rows[0].code_classification.barcodeKind;

  return {
    barcode_kind: barcodeKind,
    canonical_key: `cp_catalog_${code}`,
    canonical_name: preferredRow.item_name,
    identity_rule: "same_valid_global_barcode_in_both_locked_selected_stores",
    manufacturer_name: manufacturers.length === 1 ? manufacturers[0] : null,
    normalized_name: preferredRow.normalized_name,
    quantity_unit: quantityUnits.length === 1 ? quantityUnits[0] : null,
    quantity_value: quantityValues.length === 1 ? quantityValues[0] : null,
    source_rows: rows.map((row) => ({
      barcode_kind: row.code_classification.barcodeKind,
      chain_code: row.chain_code,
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
      store_ref: row.store_ref,
      unit_of_measure: row.unit_of_measure,
      unit_price: row.unit_price,
    })),
    unit_of_measure: unitOfMeasures.length === 1 ? unitOfMeasures[0] : null,
  };
}

function buildIdentityCompatibilitySummary(candidates) {
  const counts = {
    manufacturer_name_disagreement_candidates: 0,
    normalized_name_disagreement_candidates: 0,
    quantity_unit_disagreement_candidates: 0,
    quantity_value_disagreement_candidates: 0,
    unit_of_measure_disagreement_candidates: 0,
  };
  const samples = [];

  for (const candidate of candidates) {
    const issues = [];
    if (uniqueNonNull(candidate.source_rows.map((row) => row.manufacturer_name)).length > 1) {
      counts.manufacturer_name_disagreement_candidates += 1;
      issues.push("manufacturer_name_disagreement");
    }
    if (
      uniqueNonNull(candidate.source_rows.map((row) => row.normalized_source_item_name)).length > 1
    ) {
      counts.normalized_name_disagreement_candidates += 1;
      issues.push("normalized_name_disagreement");
    }
    if (uniqueNonNull(candidate.source_rows.map((row) => row.quantity_unit)).length > 1) {
      counts.quantity_unit_disagreement_candidates += 1;
      issues.push("quantity_unit_disagreement");
    }
    if (uniqueNonNull(candidate.source_rows.map((row) => row.quantity_value)).length > 1) {
      counts.quantity_value_disagreement_candidates += 1;
      issues.push("quantity_value_disagreement");
    }
    if (uniqueNonNull(candidate.source_rows.map((row) => row.unit_of_measure)).length > 1) {
      counts.unit_of_measure_disagreement_candidates += 1;
      issues.push("unit_of_measure_disagreement");
    }

    if (issues.length > 0 && samples.length < 25) {
      samples.push({
        canonical_key: candidate.canonical_key,
        identity_rule: candidate.identity_rule,
        issues,
        source_rows: candidate.source_rows.map((row) => ({
          chain_key: row.chain_key,
          manufacturer_name: row.manufacturer_name,
          normalized_source_item_name: row.normalized_source_item_name,
          quantity_unit: row.quantity_unit,
          quantity_value: row.quantity_value,
          source_item_code: row.source_item_code,
          source_item_name: row.source_item_name,
          source_row_ref: row.source_row_ref,
          store_ref: row.store_ref,
          unit_of_measure: row.unit_of_measure,
        })),
      });
    }
  }

  const disagreementCandidates = Object.values(counts).reduce((sum, count) => sum + count, 0);
  return {
    status:
      disagreementCandidates === 0
        ? "no_cross_store_identity_field_disagreements"
        : "report_only_cross_store_identity_field_disagreements_present",
    counts: {
      accepted_candidates: candidates.length,
      ...counts,
    },
    samples,
    blockerSemantics:
      "Report-only compatibility disagreements do not block exact same-code staging/import, but they cannot approve aliases, fuzzy matching, or arbitrary receipt support.",
  };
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

function uniqueNonNull(values) {
  return [...new Set(values.filter((value) => value !== null && value !== undefined && value !== ""))];
}

function databaseUrl() {
  const url = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      "Set TEST_DATABASE_URL or DATABASE_URL before running selected-store catalog expansion write/verify mode.",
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

async function acquireExpansionLock(client) {
  await client.query("SELECT pg_advisory_xact_lock($1, $2)", [
    EXPANSION_LOCK_NAMESPACE,
    EXPANSION_LOCK_KEY,
  ]);
}

async function runExpansionImport(client, plan, artifacts) {
  if (plan.acceptedCandidates.length === 0) {
    return {
      ...(await verifyExpansion(client, plan)),
      write_strategy: "no_candidates_verify_only",
    };
  }

  const existingExpansion = await tryVerifyExistingExpansion(client, plan);
  if (existingExpansion) {
    return {
      ...existingExpansion,
      write_strategy: "verified_existing_noop",
    };
  }

  const snapshotId = await upsertImportSnapshot(client, plan, artifacts);
  const chainIdsByKey = await resolveChains(client, plan.selectedStores);
  const storesByRef = await resolveStores(client, plan.selectedStores, chainIdsByKey);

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
        candidate,
        sourceRow,
        canonicalId,
        sourceProductId,
        storesByRef[sourceRow.store_ref],
        snapshotId,
      );
    }
  }

  return {
    ...(await verifyExpansion(client, plan)),
    write_strategy: "row_by_row_upsert",
  };
}

async function tryVerifyExistingExpansion(client, plan) {
  try {
    return await verifyExpansion(client, plan);
  } catch (error) {
    if (isRecoverableExpansionVerificationFailure(error)) return null;
    throw error;
  }
}

function isRecoverableExpansionVerificationFailure(error) {
  const message = error instanceof Error ? error.message : String(error);
  return (
    message.startsWith("Expansion alias content mismatches:") ||
    message.startsWith("Expansion source content mismatches:") ||
    message.startsWith("Expansion store-price content mismatches:") ||
    message.startsWith("Missing expansion aliases:") ||
    message.startsWith("Missing expansion source rows:") ||
    message.startsWith("Missing expansion price rows:") ||
    /^Expected \d+ expansion aliases, found \d+\.$/u.test(message) ||
    /^Expected \d+ expansion source rows, found \d+\.$/u.test(message) ||
    /^Expected \d+ expansion store-price rows, found \d+\.$/u.test(message)
  );
}

async function upsertImportSnapshot(client, plan, artifacts) {
  const snapshotDate = maxDate(
    plan.acceptedCandidates.flatMap((candidate) =>
      candidate.source_rows.map((row) => row.snapshot_date),
    ),
  );
  const sourceMetadata = {
    ...(artifacts.paths.autoDecisionsPath
      ? {
          auto_decisions_artifact: artifacts.paths.autoDecisionsPath,
          auto_decisions_sha256: artifacts.autoDecisionReportSha256,
        }
      : {}),
    expansion_policy: EXPANSION_POLICY,
    fixture_artifact: artifacts.paths.fixturePath,
    fixture_sha256: artifacts.fixtureSha256,
    mapping_contract_artifact: artifacts.paths.mappingContractPath,
    selected_store_catalog_expansion_id: expansionId(artifacts),
    staging_report_artifact: artifacts.paths.stagingReportPath,
    staging_report_sha256: artifacts.stagingReportSha256,
  };
  const rowCounts = {
    accepted_candidates: plan.acceptedCandidates.length,
    canonical_products: plan.acceptedCandidates.length,
    inactive_product_aliases: plan.acceptedCandidates.length,
    source_products: plan.acceptedCandidates.length * plan.selectedStores.length,
    store_prices: plan.acceptedCandidates.length * plan.selectedStores.length,
  };

  const existing = await client.query(
    `
      SELECT id
      FROM import_snapshots
      WHERE source = 'portal'
        AND source_metadata->>'selected_store_catalog_expansion_id' = $1
      ORDER BY id ASC
    `,
    [expansionId(artifacts)],
  );
  assert(existing.rowCount <= 1, `Duplicate selected-store catalog expansion snapshot found.`);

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
        plan.selectedStores.map((store) => store.chainKey),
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
      plan.selectedStores.map((store) => store.chainKey),
      JSON.stringify(rowCounts),
      JSON.stringify(plan.blockers),
      JSON.stringify(sourceMetadata),
      id,
    ],
  );
  return id;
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
      "fuzzy_matching_disabled",
    ],
    barcode_kind: candidate.barcode_kind,
    catalog_expansion_policy: EXPANSION_POLICY,
    identity_rule: candidate.identity_rule,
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
    canonical_key: candidate.canonical_key,
    catalog_expansion_policy: EXPANSION_POLICY,
    identity_rule: candidate.identity_rule,
    price_update_date: sourceRow.price_update_date,
    source_file: sourceRow.source_file,
    source_row_ref: sourceRow.source_row_ref,
    store_ref: sourceRow.store_ref,
  };
  const values = [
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
  ];
  const existing = await client.query(
    `
      SELECT
        id,
        raw->>'catalog_expansion_policy' AS catalog_expansion_policy,
        raw->>'canonical_key' AS canonical_key,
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
    assert(
      existingRow.catalog_expansion_policy === EXPANSION_POLICY,
      `Existing source_product ${sourceRow.source_item_code} is not owned by ${EXPANSION_POLICY}.`,
    );
    assert(
      existingRow.canonical_key === candidate.canonical_key,
      `Existing source_product ${sourceRow.source_item_code} canonical key mismatch.`,
    );
    assert(
      existingRow.store_ref === sourceRow.store_ref,
      `Existing source_product ${sourceRow.source_item_code} store ref mismatch.`,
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
    values,
  );
  return result.rows[0].id;
}

async function upsertStorePrice(
  client,
  candidate,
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
  void candidate;
}

async function verifyExpansion(client, plan) {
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
            AND product_aliases.reasons->>'catalog_expansion_policy' = $2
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
    [JSON.stringify(aliasTargets), EXPANSION_POLICY, SEED_ALIAS_POLICY],
  );
  const aliasCounts = aliasResult.rows[0];
  const missingAliases = aliasCounts.missing_aliases ?? [];
  const aliasContentMismatches = aliasCounts.alias_content_mismatches ?? [];
  const expectedAliasRows = aliasTargets.length;
  assert(missingAliases.length === 0, `Missing expansion aliases: ${missingAliases.join(", ")}.`);
  assert(
    aliasCounts.alias_rows === expectedAliasRows,
    `Expected ${expectedAliasRows} expansion aliases, found ${aliasCounts.alias_rows}.`,
  );
  assert(
    aliasCounts.active_alias_rows === 0,
    "Selected-store catalog expansion must not activate aliases.",
  );
  assert(
    aliasCounts.inactive_alias_rows === expectedAliasRows,
    `Expected ${expectedAliasRows} inactive expansion aliases, found ${aliasCounts.inactive_alias_rows}.`,
  );
  assert(
    aliasCounts.content_bound_alias_rows === expectedAliasRows,
    `Expansion alias content mismatches: ${aliasContentMismatches.join(", ")}.`,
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
            AND source_products.raw->>'catalog_expansion_policy' = $2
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
        coalesce(
          jsonb_agg(concat(store_ref, ':', source_item_code)) FILTER (WHERE source_product_id IS NULL),
          '[]'::jsonb
        ) AS missing_sources,
        coalesce(
          jsonb_agg(concat(store_ref, ':', source_item_code)) FILTER (WHERE source_product_id IS NOT NULL AND store_price_id IS NULL),
          '[]'::jsonb
        ) AS missing_prices,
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
    [JSON.stringify(sourceTargets), EXPANSION_POLICY],
  );
  const sourceCounts = sourceResult.rows[0];
  const missingSources = sourceCounts.missing_sources ?? [];
  const missingPrices = sourceCounts.missing_prices ?? [];
  const sourceContentMismatches = sourceCounts.source_content_mismatches ?? [];
  const storePriceContentMismatches = sourceCounts.store_price_content_mismatches ?? [];
  const expectedSourceRows = sourceTargets.length;
  assert(missingSources.length === 0, `Missing expansion source rows: ${missingSources.join(", ")}.`);
  assert(missingPrices.length === 0, `Missing expansion price rows: ${missingPrices.join(", ")}.`);
  assert(
    sourceCounts.source_products === expectedSourceRows,
    `Expected ${expectedSourceRows} expansion source rows, found ${sourceCounts.source_products}.`,
  );
  assert(
    sourceCounts.store_prices === expectedSourceRows,
    `Expected ${expectedSourceRows} expansion store-price rows, found ${sourceCounts.store_prices}.`,
  );
  assert(
    sourceCounts.content_bound_source_products === expectedSourceRows,
    `Expansion source content mismatches: ${sourceContentMismatches.join(", ")}.`,
  );
  assert(
    sourceCounts.content_bound_store_prices === expectedSourceRows,
    `Expansion store-price content mismatches: ${storePriceContentMismatches.join(", ")}.`,
  );

  return {
    active_aliases_for_expanded_barcodes: aliasCounts.active_alias_rows,
    content_bound_alias_rows: aliasCounts.content_bound_alias_rows,
    content_bound_source_products: sourceCounts.content_bound_source_products,
    content_bound_store_prices: sourceCounts.content_bound_store_prices,
    canonical_products: aliasCounts.alias_rows,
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
    accepted_source_rows: plan.acceptedCandidates.length * plan.selectedStores.length,
    accepted_store_prices: plan.acceptedCandidates.length * plan.selectedStores.length,
    rejected_candidates: Object.values(plan.rejectedReasonCounts).reduce((sum, count) => sum + count, 0),
    selected_source_files: plan.sourceFiles.length,
    selected_stores: plan.selectedStores.length,
  };

  return {
    artifactKind: "selected_store_catalog_expansion_report",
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
      auto_decisions: artifacts.paths.autoDecisionsPath,
      auto_decisions_sha256: artifacts.autoDecisionReportSha256,
      fixture: artifacts.paths.fixturePath,
      mapping_contract: artifacts.paths.mappingContractPath,
      staging_report: artifacts.paths.stagingReportPath,
      staging_report_sha256: artifacts.stagingReportSha256,
    },
    policy: {
      expansion_policy: EXPANSION_POLICY,
      identity_rule: "same_valid_global_barcode_in_both_locked_selected_stores",
      no_manual_receipt_codes_as_truth: true,
      fuzzy_matching_enabled: false,
      arbitrary_hebrew_receipt_support_claimed: false,
    },
    selectedStores: plan.selectedStores,
    sourceFiles: plan.sourceFiles,
    identityCompatibility: buildIdentityCompatibilitySummary(plan.acceptedCandidates),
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

function expansionId(artifacts) {
  const autoDecisionPart = artifacts.autoDecisionReportSha256
    ? `:${artifacts.autoDecisionReportSha256.slice(0, 16)}`
    : "";
  return `selected_store_catalog_expansion:${artifacts.stagingReportSha256.slice(0, 16)}${autoDecisionPart}`;
}

function maxDate(values) {
  const dates = values.filter(Boolean).sort();
  assert(dates.length > 0, "Cannot derive expansion snapshot date without accepted source rows.");
  return dates.at(-1);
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
  console.log(`Usage: pnpm --dir web db:expand:selected-store-catalog -- [options]

Builds or writes a controlled exact-code expansion from selected-store official staging rows.
Default mode is dry-run and writes nothing.

Options:
  --staging-report FILE       Full official catalog staging report with stagingRows[]
  --auto-decisions FILE       Optional auto-decision report; imports only accepted candidates
  --mapping-contract FILE     Mapping contract for locked selected stores
  --fixture FILE              Existing MVP fixture, used to exclude already-seeded codes
  --report-detail full|summary
  --write                     Write canonical/source/inactive-alias/store-price rows
  --verify-only               Verify previously written rows`);
}

export const __testExports = {
  isRecoverableExpansionVerificationFailure,
  runExpansionImport,
  verifyExpansion,
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  });
}
