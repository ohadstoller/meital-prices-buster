#!/usr/bin/env node

import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

import { __testExports as catalogSearchImport } from "./import-selected-store-catalog-search.mjs";

const { Client } = pg;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WEB_ROOT = path.resolve(__dirname, "../..");
const REPO_ROOT = path.resolve(WEB_ROOT, "..");
const DEFAULT_IMPORT_REPORT_PATH = path.join(
  REPO_ROOT,
  "docs/data/selected-store-catalog-search-import-local-verify-2026-06-19.json",
);
const IMPORT_POLICY = "selected_store_catalog_search_import_2026_06_19";
const SEED_ALIAS_POLICY = "inactive_candidate_only_until_evaluator_promotion";
const GLOBAL_CODE_KINDS = new Set(["global_ean13", "global_upca"]);
const SEARCH_IDENTITY_RULES = new Set([
  "same_valid_global_barcode_in_locked_selected_stores",
  "single_selected_store_valid_global_barcode_searchable",
]);

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const importReport = await loadJson(options.importReportPath);
  validateImportReportOrThrow(importReport, options.importReportPath);
  const databaseSnapshot = options.dbSnapshotPath
    ? normalizeDatabaseSnapshot(await loadJson(options.dbSnapshotPath), "fixture")
    : await loadDatabaseSnapshot(importReport);
  const report = buildReadinessReport({ databaseSnapshot, importReport, options });

  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  process.exitCode = report.exitPolicy.exitCode;
}

function parseArgs(argv) {
  const options = {
    dbSnapshotPath: null,
    format: "json",
    importReportPath: DEFAULT_IMPORT_REPORT_PATH,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--") continue;

    if (arg === "--import-report") {
      options.importReportPath = path.resolve(requireNextArg(argv, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--db-snapshot") {
      options.dbSnapshotPath = path.resolve(requireNextArg(argv, index, arg));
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
  if (!value || value.startsWith("--")) throw new Error(`Missing value for ${flag}`);
  return value;
}

async function loadJson(filePath) {
  return JSON.parse(await readFile(filePath, "utf8"));
}

function validateImportReportOrThrow(report, reportPath) {
  if (report.artifactKind !== "selected_store_catalog_search_import_report") {
    throw new Error(`${reportPath} is not a selected-store catalog-search import report.`);
  }
  if (!["write_completed", "verification_completed"].includes(report.status)) {
    throw new Error(`Import report must be write_completed or verification_completed, got ${String(report.status)}.`);
  }
  if (report.policy?.import_policy !== IMPORT_POLICY) {
    throw new Error(`Import report policy must be ${IMPORT_POLICY}.`);
  }
  if (
    report.policy?.no_manual_receipt_codes_as_truth !== true ||
    report.policy?.fuzzy_matching_enabled !== false ||
    report.policy?.arbitrary_hebrew_receipt_support_claimed !== false ||
    report.policy?.customer_facing_cheaper_evidence_requires_strictly_cheaper_price !== true
  ) {
    throw new Error("Import report policy is not fail-closed.");
  }
  if (
    report.capabilityFlags?.activeAliasesWritten !== false ||
    report.capabilityFlags?.aliasActivationAllowed !== false ||
    report.capabilityFlags?.fuzzyMatchingAllowed !== false ||
    report.capabilityFlags?.liveProofPromoted !== false
  ) {
    throw new Error("Import report capability flags are not fail-closed.");
  }
  if (!Array.isArray(report.selectedStores) || report.selectedStores.length !== 2) {
    throw new Error("Import report must reference exactly two selected proof stores.");
  }
  if (!nonEmptyString(report.inputRefs?.snapshot_id)) {
    throw new Error("Import report must include inputRefs.snapshot_id for pinned readiness verification.");
  }
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(String(report.inputRefs?.snapshot_date ?? ""))) {
    throw new Error("Import report must include inputRefs.snapshot_date for pinned readiness verification.");
  }
  const storeKeys = new Set(
    report.selectedStores.map((store) => `${store.chainKey}:${store.externalStoreId}:${store.storeRef}`),
  );
  if (
    !storeKeys.has("shufersal:179:store_shufersal_express_ramat_gan_haraa_152") ||
    !storeKeys.has("rami_levy:055:store_rami_levy_ramat_hahayal_dvora_127")
  ) {
    throw new Error("Import report selected stores are not the locked proof stores.");
  }
  assertDatabaseCountsShape(report.databaseCounts, "importReport.databaseCounts");
}

function assertDatabaseCountsShape(counts, label) {
  if (!counts || typeof counts !== "object") {
    throw new Error(`${label} is missing.`);
  }
  for (const key of [
    "active_aliases_for_imported_barcodes",
    "content_bound_alias_rows",
    "content_bound_source_products",
    "content_bound_store_prices",
    "inactive_product_aliases",
    "skipped_conflicting_candidates",
    "source_products",
    "store_prices",
  ]) {
    nonNegativeInteger(counts[key], `${label}.${key}`);
  }
}

async function loadDatabaseSnapshot(importReport) {
  const client = createClient();
  await client.connect();
  try {
    await configureDatabaseSession(client);
    await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
    try {
      const selectedStoreRefs = importReport.selectedStores.map((store) => store.storeRef);
      const databaseCounts = await loadDatabaseCounts(client, selectedStoreRefs);
      const strictVerification = await runStrictImportVerification(client, importReport);
      if (strictVerification.databaseCounts) {
        Object.assign(databaseCounts, strictVerification.databaseCounts);
      }
      const snapshot = normalizeDatabaseSnapshot(
        {
          databaseCounts,
          loadedFrom: "database",
          strictVerification,
        },
        "database",
      );
      await client.query("COMMIT");
      return snapshot;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }
  } finally {
    await client.end();
  }
}

async function runStrictImportVerification(client, importReport) {
  try {
    const snapshot = await catalogSearchImport.loadSnapshot(
      client,
      String(importReport.inputRefs?.snapshot_id ?? ""),
    );
    const stagingRows = await catalogSearchImport.loadStagingRows(
      client,
      snapshot.id,
      snapshot.snapshot_date,
    );
    const plan = catalogSearchImport.buildImportPlan({
      inputRef: "postgres_staging_price_rows",
      inputSha256: null,
      mode: "postgres",
      snapshot,
      stagingRows,
    });
    const targets = await catalogSearchImport.resolveDatabaseTargets(client, plan);
    const databaseCounts = await catalogSearchImport.verifyImport(client, targets);
    return {
      checkedImportSnapshotId: snapshot.id,
      checkedImportSnapshotDate: snapshot.snapshot_date,
      error: null,
      passed: true,
      databaseCounts: {
        ...databaseCounts,
        skipped_conflicting_candidates: targets.skippedConflictingCandidates.length,
        skipped_conflicting_candidates_sample: targets.skippedConflictingCandidates.slice(0, 25),
      },
    };
  } catch (error) {
    return {
      checkedImportSnapshotId: String(importReport.inputRefs?.snapshot_id ?? ""),
      checkedImportSnapshotDate: nullableString(importReport.inputRefs?.snapshot_date),
      databaseCounts: null,
      error: error instanceof Error ? error.message : String(error),
      passed: false,
    };
  }
}

async function loadDatabaseCounts(client, selectedStoreRefs) {
  const alias = await client.query(
    `
      SELECT
        count(*)::int AS alias_rows,
        count(*) FILTER (WHERE active = false)::int AS inactive_product_aliases,
        count(*) FILTER (WHERE active = true)::int AS active_aliases_for_imported_barcodes,
        count(*) FILTER (
          WHERE active = false
            AND confidence = 0
            AND alias_type = 'barcode'
            AND alias_creation_method = 'barcode_global'
            AND reasons->>'seed_policy' = $2
            AND reasons->>'barcode_kind' = ANY($3::text[])
            AND reasons->>'identity_rule' = ANY($4::text[])
            AND jsonb_typeof(reasons->'source_evidence_refs') = 'array'
            AND jsonb_array_length(reasons->'source_evidence_refs') > 0
            AND jsonb_typeof(reasons->'supporting_store_refs') = 'array'
            AND jsonb_array_length(reasons->'supporting_store_refs') > 0
        )::int AS content_bound_alias_rows
      FROM product_aliases
      WHERE reasons->>'import_policy' = $1
        AND alias_type = 'barcode'
        AND alias_creation_method = 'barcode_global'
    `,
    [IMPORT_POLICY, SEED_ALIAS_POLICY, [...GLOBAL_CODE_KINDS], [...SEARCH_IDENTITY_RULES]],
  );

  const source = await client.query(
    `
      SELECT
        count(*)::int AS source_products,
        count(*) FILTER (
          WHERE source_item_name <> ''
            AND normalized_name <> ''
            AND barcode_kind = ANY($2::text[])
            AND is_weighted = false
            AND first_snapshot_date IS NOT NULL
            AND last_snapshot_date IS NOT NULL
            AND raw->>'canonical_key' IS NOT NULL
            AND raw->>'identity_rule' = ANY($3::text[])
            AND raw->>'source_file' IS NOT NULL
            AND raw->>'source_row_ref' IS NOT NULL
            AND raw->>'price_update_date' IS NOT NULL
            AND raw->>'store_ref' = ANY($4::text[])
        )::int AS content_bound_source_products,
        count(DISTINCT raw->>'canonical_key')::int AS imported_canonical_keys,
        count(DISTINCT raw->>'store_ref')::int AS selected_store_refs
      FROM source_products
      WHERE raw->>'import_policy' = $1
    `,
    [IMPORT_POLICY, [...GLOBAL_CODE_KINDS], [...SEARCH_IDENTITY_RULES], selectedStoreRefs],
  );

  const price = await client.query(
    `
      SELECT
        count(*)::int AS store_prices,
        count(*) FILTER (
          WHERE store_prices.source = 'portal'
            AND store_prices.price IS NOT NULL
            AND store_prices.price >= 0
            AND store_prices.snapshot_date IS NOT NULL
            AND store_prices.import_snapshot_id IS NOT NULL
            AND store_prices.canonical_product_id IS NOT NULL
            AND store_prices.canonical_product_id IS NOT DISTINCT FROM product_aliases.canonical_product_id
            AND stores.raw->>'store_ref' = source_products.raw->>'store_ref'
        )::int AS content_bound_store_prices,
        min(store_prices.snapshot_date)::text AS min_snapshot_date,
        max(store_prices.snapshot_date)::text AS max_snapshot_date
      FROM store_prices
      JOIN source_products
        ON source_products.id = store_prices.source_product_id
      JOIN stores
        ON stores.id = store_prices.store_id
      LEFT JOIN product_aliases
        ON product_aliases.normalized_alias = source_products.source_item_code
       AND product_aliases.alias_type = 'barcode'
       AND product_aliases.alias_creation_method = 'barcode_global'
       AND product_aliases.reasons->>'import_policy' = source_products.raw->>'import_policy'
      WHERE source_products.raw->>'import_policy' = $1
    `,
    [IMPORT_POLICY],
  );

  const snapshots = await client.query(
    `
      SELECT
        count(*)::int AS import_snapshots,
        max(snapshot_date)::text AS latest_import_snapshot_date
      FROM import_snapshots
      WHERE source_metadata->>'selected_store_catalog_search_import_id' IS NOT NULL
        AND status = 'completed'
    `,
  );

  return {
    active_aliases_for_imported_barcodes: alias.rows[0].active_aliases_for_imported_barcodes,
    content_bound_alias_rows: alias.rows[0].content_bound_alias_rows,
    content_bound_source_products: source.rows[0].content_bound_source_products,
    content_bound_store_prices: price.rows[0].content_bound_store_prices,
    imported_canonical_keys: source.rows[0].imported_canonical_keys,
    import_snapshots: snapshots.rows[0].import_snapshots,
    inactive_product_aliases: alias.rows[0].inactive_product_aliases,
    latest_import_snapshot_date: snapshots.rows[0].latest_import_snapshot_date,
    price_snapshot_date_range: {
      max: price.rows[0].max_snapshot_date,
      min: price.rows[0].min_snapshot_date,
    },
    selected_store_refs: source.rows[0].selected_store_refs,
    source_products: source.rows[0].source_products,
    store_prices: price.rows[0].store_prices,
  };
}

function normalizeDatabaseSnapshot(value, defaultLoadedFrom) {
  const loadedFrom = value.loadedFrom === "database" ? "database" : defaultLoadedFrom;
  const databaseCounts = value.databaseCounts ?? value;
  assertDatabaseCountsShape(databaseCounts, "databaseSnapshot.databaseCounts");
  const strictVerification = normalizeStrictVerification(value.strictVerification);
  return {
    databaseCounts: {
      active_aliases_for_imported_barcodes: nonNegativeInteger(
        databaseCounts.active_aliases_for_imported_barcodes,
        "databaseCounts.active_aliases_for_imported_barcodes",
      ),
      content_bound_alias_rows: nonNegativeInteger(
        databaseCounts.content_bound_alias_rows,
        "databaseCounts.content_bound_alias_rows",
      ),
      content_bound_source_products: nonNegativeInteger(
        databaseCounts.content_bound_source_products,
        "databaseCounts.content_bound_source_products",
      ),
      content_bound_store_prices: nonNegativeInteger(
        databaseCounts.content_bound_store_prices,
        "databaseCounts.content_bound_store_prices",
      ),
      imported_canonical_keys: optionalNonNegativeInteger(databaseCounts.imported_canonical_keys),
      import_snapshots: optionalNonNegativeInteger(databaseCounts.import_snapshots),
      inactive_product_aliases: nonNegativeInteger(
        databaseCounts.inactive_product_aliases,
        "databaseCounts.inactive_product_aliases",
      ),
      latest_import_snapshot_date: nullableString(databaseCounts.latest_import_snapshot_date),
      price_snapshot_date_range: {
        max: nullableString(databaseCounts.price_snapshot_date_range?.max),
        min: nullableString(databaseCounts.price_snapshot_date_range?.min),
      },
      selected_store_refs: optionalNonNegativeInteger(databaseCounts.selected_store_refs),
      skipped_conflicting_candidates: nonNegativeInteger(
        databaseCounts.skipped_conflicting_candidates,
        "databaseCounts.skipped_conflicting_candidates",
      ),
      source_products: nonNegativeInteger(databaseCounts.source_products, "databaseCounts.source_products"),
      store_prices: nonNegativeInteger(databaseCounts.store_prices, "databaseCounts.store_prices"),
    },
    loadedFrom,
    strictVerification,
  };
}

function normalizeStrictVerification(value) {
  if (!value || typeof value !== "object") {
    return {
      checkedImportSnapshotDate: null,
      checkedImportSnapshotId: null,
      error: null,
      passed: true,
    };
  }
  return {
    checkedImportSnapshotDate: nullableString(value.checkedImportSnapshotDate),
    checkedImportSnapshotId: nullableString(value.checkedImportSnapshotId),
    error: nullableString(value.error),
    passed: value.passed !== false,
  };
}

function buildReadinessReport({ databaseSnapshot, importReport, options }) {
  const expected = importReport.databaseCounts;
  const actual = databaseSnapshot.databaseCounts;
  const invalidReasons = collectInvalidReasons(
    expected,
    actual,
    importReport,
    databaseSnapshot.strictVerification,
  );
  const blockedValid = invalidReasons.length === 0;
  const blockers = buildBlockers(importReport, actual);
  const promotionContract = buildPromotionContract(blockedValid, actual);

  return {
    artifactKind: "expanded_catalog_readiness_report",
    artifactVersion: "1.1",
    mode: "read-only",
    status: blockedValid
      ? promotionContract.currentState
      : "invalid_expanded_catalog_readiness",
    generatedAt: new Date().toISOString(),
    inputRefs: {
      databaseSnapshotLoadedFrom: databaseSnapshot.loadedFrom,
      dbSnapshotRef: options.dbSnapshotPath ? path.relative(REPO_ROOT, options.dbSnapshotPath) : null,
      importReportRef: path.relative(REPO_ROOT, options.importReportPath),
      importReportStatus: importReport.status,
      importReportMode: importReport.mode,
      sourceSnapshotDate: importReport.inputRefs?.snapshot_date ?? null,
    },
    strictVerification: databaseSnapshot.strictVerification,
    selectedStores: importReport.selectedStores,
    counts: {
      importReport: {
        acceptedNewCandidates: importReport.counts.accepted_new_candidates,
        acceptedNewSourceRows: importReport.counts.accepted_new_source_rows,
        blockedCandidates: importReport.counts.blocked_candidates,
        selectedStores: importReport.counts.selected_stores,
      },
      expectedDatabase: {
        activeAliasesForImportedBarcodes: expected.active_aliases_for_imported_barcodes,
        contentBoundAliasRows: expected.content_bound_alias_rows,
        contentBoundSourceProducts: expected.content_bound_source_products,
        contentBoundStorePrices: expected.content_bound_store_prices,
        inactiveProductAliases: expected.inactive_product_aliases,
        skippedConflictingCandidates: expected.skipped_conflicting_candidates,
        sourceProducts: expected.source_products,
        storePrices: expected.store_prices,
      },
      observedDatabase: {
        activeAliasesForImportedBarcodes: actual.active_aliases_for_imported_barcodes,
        contentBoundAliasRows: actual.content_bound_alias_rows,
        contentBoundSourceProducts: actual.content_bound_source_products,
        contentBoundStorePrices: actual.content_bound_store_prices,
        importedCanonicalKeys: actual.imported_canonical_keys,
        importSnapshots: actual.import_snapshots,
        inactiveProductAliases: actual.inactive_product_aliases,
        priceSnapshotDateRange: actual.price_snapshot_date_range,
        selectedStoreRefs: actual.selected_store_refs,
        skippedConflictingCandidates: actual.skipped_conflicting_candidates,
        sourceProducts: actual.source_products,
        storePrices: actual.store_prices,
      },
    },
    validation: {
      activeImportedBarcodeAliasesZero: actual.active_aliases_for_imported_barcodes === 0,
      inactiveAliasRowsMatchReport:
        actual.inactive_product_aliases === expected.inactive_product_aliases,
      sourceRowsMatchReport: actual.source_products === expected.source_products,
      storePriceRowsMatchReport: actual.store_prices === expected.store_prices,
      contentBoundAliasRowsMatchReport:
        actual.content_bound_alias_rows === expected.content_bound_alias_rows,
      contentBoundSourceRowsMatchReport:
        actual.content_bound_source_products === expected.content_bound_source_products,
      contentBoundStorePriceRowsMatchReport:
        actual.content_bound_store_prices === expected.content_bound_store_prices,
      selectedProofStoresPresent:
        actual.selected_store_refs === null || actual.selected_store_refs === 2,
      importSnapshotPresent: actual.import_snapshots === null || actual.import_snapshots >= 1,
      priceSnapshotMatchesImportReport:
        actual.price_snapshot_date_range.min === null ||
        actual.price_snapshot_date_range.max === null ||
        (actual.price_snapshot_date_range.min === importReport.inputRefs?.snapshot_date &&
          actual.price_snapshot_date_range.max === importReport.inputRefs?.snapshot_date),
      strictImportVerificationPassed: databaseSnapshot.strictVerification.passed,
    },
    promotionContract,
    capabilityFlags: {
      evaluatorExecuted: true,
      expandedCatalogSearchRowsAvailable: blockedValid && actual.source_products > 0,
      mayUseForRuntimeExactCodeLookup:
        promotionContract.states.localRuntimeExactCodeEligible.eligible,
      mayUseForLocalRuntimeExactCodeDiagnostic: blockedValid && actual.source_products > 0,
      mayUseForLocalRuntimeExactCodeLookup:
        promotionContract.states.localRuntimeExactCodeEligible.eligible,
      mayUseForLiveRuntimeExactCodeLookup:
        promotionContract.states.liveRuntimeExactCodeEligible.eligible,
      mayUseForCustomerFacingCheaperEvidence:
        promotionContract.states.customerFacingCheaperEligible.eligible,
      mayRunLocalSmokeAsDiagnostic: blockedValid && actual.source_products > 0,
      mayActivateAliases: false,
      mayEnableFuzzyMatching: false,
      mayPromoteLiveProof: false,
      mayClaimArbitraryHebrewReceiptSupport: false,
      releaseGateCleared: false,
      runtimeUseScope: blockedValid ? promotionContract.currentState : "blocked",
    },
    blockers,
    invalidReasons,
    exitPolicy: {
      expectedCurrentState: "local_runtime_exact_code_eligible",
      exitCode: blockedValid ? 0 : 1,
      failureReasons: invalidReasons,
    },
  };
}

function buildPromotionContract(blockedValid, actual) {
  const localRuntimeEligible =
    blockedValid &&
    actual.source_products > 0 &&
    actual.content_bound_source_products === actual.source_products &&
    actual.content_bound_store_prices === actual.store_prices &&
    actual.active_aliases_for_imported_barcodes === 0;

  return {
    currentState: localRuntimeEligible
      ? "local_runtime_exact_code_eligible"
      : "blocked",
    states: {
      blocked: {
        eligible: !localRuntimeEligible,
        means:
          "Expanded catalog rows are not safe for runtime lookup until count, freshness, alias, and strict-verification checks pass.",
      },
      diagnosticOnly: {
        eligible: blockedValid && actual.source_products > 0,
        means:
          "Rows may be inspected by reports and local diagnostics without customer-facing claim expansion.",
      },
      localRuntimeExactCodeEligible: {
        eligible: localRuntimeEligible,
        means:
          "Rows may be used locally for exact source/global-code lookup only; aliases, fuzzy matching, and live proof remain blocked.",
      },
      liveRuntimeExactCodeEligible: {
        eligible: false,
        means:
          "Requires deployed-version readback and live health/API/browser smoke after local gates pass.",
      },
      customerFacingCheaperEligible: {
        eligible: false,
        means:
          "Requires strict cheaper unit-price evidence in the approved evidence-store set and accepted smoke evidence.",
      },
    },
    hardSeparations: {
      activeAliases: "blocked_until_separate_manifest_evaluator_gate",
      fuzzyMatching: "disabled_until_false_positive_guardrail_acceptance",
      liveProof: "blocked_until_local_and_live_smoke",
      arbitraryHebrewReceipts: "not_claimed",
    },
  };
}

function collectInvalidReasons(expected, actual, importReport, strictVerification) {
  const reasons = [];
  const sourceSnapshotDate = nullableString(importReport.inputRefs?.snapshot_date);
  if (importReport.counts?.selected_stores !== 2) {
    reasons.push(`selected_store_count:expected_2:actual_${String(importReport.counts?.selected_stores)}`);
  }
  compare(reasons, actual.inactive_product_aliases, expected.inactive_product_aliases, "inactive_product_aliases");
  compare(reasons, actual.source_products, expected.source_products, "source_products");
  compare(reasons, actual.store_prices, expected.store_prices, "store_prices");
  compare(reasons, actual.content_bound_alias_rows, expected.content_bound_alias_rows, "content_bound_alias_rows");
  compare(
    reasons,
    actual.content_bound_source_products,
    expected.content_bound_source_products,
    "content_bound_source_products",
  );
  compare(
    reasons,
    actual.content_bound_store_prices,
    expected.content_bound_store_prices,
    "content_bound_store_prices",
  );
  if (actual.active_aliases_for_imported_barcodes !== 0) {
    reasons.push(`active_imported_barcode_aliases:${actual.active_aliases_for_imported_barcodes}`);
  }
  if (actual.source_products === 0) reasons.push("expanded_catalog_source_rows_missing");
  if (actual.store_prices === 0) reasons.push("expanded_catalog_store_prices_missing");
  if (actual.selected_store_refs !== null && actual.selected_store_refs !== 2) {
    reasons.push(`selected_store_refs:expected_2:actual_${actual.selected_store_refs}`);
  }
  if (actual.import_snapshots !== null && actual.import_snapshots < 1) {
    reasons.push("selected_store_catalog_search_import_snapshot_missing");
  }
  if (sourceSnapshotDate) {
    if (
      actual.latest_import_snapshot_date !== null &&
      actual.latest_import_snapshot_date !== sourceSnapshotDate
    ) {
      reasons.push(
        `import_snapshot_date_drift:expected_${sourceSnapshotDate}:actual_${actual.latest_import_snapshot_date}`,
      );
    }
    if (
      actual.price_snapshot_date_range.min !== null &&
      actual.price_snapshot_date_range.min !== sourceSnapshotDate
    ) {
      reasons.push(
        `price_snapshot_min_date_drift:expected_${sourceSnapshotDate}:actual_${actual.price_snapshot_date_range.min}`,
      );
    }
    if (
      actual.price_snapshot_date_range.max !== null &&
      actual.price_snapshot_date_range.max !== sourceSnapshotDate
    ) {
      reasons.push(
        `price_snapshot_max_date_drift:expected_${sourceSnapshotDate}:actual_${actual.price_snapshot_date_range.max}`,
      );
    }
  }
  if (strictVerification.checkedImportSnapshotId !== String(importReport.inputRefs.snapshot_id)) {
    reasons.push(
      `strict_verification_snapshot_id_drift:expected_${String(importReport.inputRefs.snapshot_id)}:actual_${strictVerification.checkedImportSnapshotId ?? "missing"}`,
    );
  }
  if (strictVerification.checkedImportSnapshotDate !== sourceSnapshotDate) {
    reasons.push(
      `strict_verification_snapshot_date_drift:expected_${sourceSnapshotDate ?? "missing"}:actual_${strictVerification.checkedImportSnapshotDate ?? "missing"}`,
    );
  }
  if (!strictVerification.passed) {
    reasons.push(`strict_catalog_search_verify_failed:${strictVerification.error ?? "unknown"}`);
  }
  return reasons;
}

function compare(reasons, actual, expected, label) {
  if (actual !== expected) {
    reasons.push(`count_drift:${label}:expected_${expected}:actual_${actual}`);
  }
}

function buildBlockers(importReport, actual) {
  return uniqueStrings([
    "active_aliases_require_separate_manifest_evaluator_gate",
    "runtime_fuzzy_matching_disabled",
    "broad_arbitrary_receipt_support_not_claimed",
    "release_gate_requires_local_ocr_api_browser_smoke",
    "railway_live_smoke_not_proven_by_this_report",
    "old_mvp_gold_set_evaluator_not_repurposed_for_broad_catalog_counts",
    ...(actual.skipped_conflicting_candidates > 0
      ? [`skipped_conflicting_candidates_require_review:${actual.skipped_conflicting_candidates}`]
      : []),
    ...uniqueStrings(importReport.blockers ?? []),
  ]);
}

function nonNegativeInteger(value, label) {
  const number = Number(value);
  if (!Number.isInteger(number) || number < 0) {
    throw new Error(`${label} must be a non-negative integer.`);
  }
  return number;
}

function optionalNonNegativeInteger(value) {
  if (value === null || value === undefined) return null;
  return nonNegativeInteger(value, "optional database count");
}

function nullableString(value) {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function nonEmptyString(value) {
  return typeof value === "string" && value.length > 0;
}

function uniqueStrings(values) {
  return [...new Set(values.filter((value) => typeof value === "string" && value.length > 0))];
}

function databaseUrl() {
  const url = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      "Set TEST_DATABASE_URL or DATABASE_URL before running expanded catalog readiness against Postgres.",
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
  await client.query("SET lock_timeout = '5s'");
  await client.query("SET statement_timeout = '60s'");
}

function printHelp() {
  console.log(`Usage: pnpm --dir web db:report:expanded-catalog-readiness -- [options]

Options:
  --import-report PATH  Import write/verify report to validate.
  --db-snapshot PATH    Fixture databaseCounts snapshot. Omit to read Postgres.
  --format json         Output JSON. This is the only supported format.
`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  });
}
