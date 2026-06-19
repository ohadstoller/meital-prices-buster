#!/usr/bin/env node

import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "../../..");

const DEFAULT_DRIFT_REPORT_PATH = path.join(
  REPO_ROOT,
  "docs/data/selected-store-staging-drift-report-2026-06-19.json",
);

const PRICE_REFRESH_REASONS = new Set([
  "missing_current_selected_store_price",
  "price_changed",
  "unit_price_changed",
]);

function main() {
  const options = parseArgs(process.argv.slice(2));
  const driftReport = loadJson(options.driftReportPath);
  const report = buildReviewQueueReport(driftReport, options.driftReportPath);
  console.log(JSON.stringify(report, null, 2));
}

function parseArgs(args) {
  const options = {
    driftReportPath: DEFAULT_DRIFT_REPORT_PATH,
  };

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--") continue;

    if (arg === "--drift-report") {
      options.driftReportPath = path.resolve(requireNextArg(args, index, arg));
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

function buildReviewQueueReport(driftReport, driftReportPath) {
  assert(
    driftReport?.artifactKind === "selected_store_staging_drift_report",
    "Drift report input must be selected_store_staging_drift_report.",
  );

  const expansionCandidates =
    driftReport.reviewQueues?.sourceExpansionCandidates ??
    driftReport.expansionCandidateSummary?.candidates ??
    [];
  const sourceExpansionReviewQueue = expansionCandidates.map((candidate) => ({
    item_code: candidate.item_code,
    identity_risks: candidate.identity_risks ?? [],
    review_status: "needs_source_review_identity_risk_resolution",
    recommended_next_step:
      (candidate.identity_risks ?? []).length > 0
        ? "resolve_or_reject_identity_risks_before_import"
        : "source_review_required_before_import",
    permissions: disabledQueuePermissions(),
    source_rows: candidate.source_rows ?? [],
  }));

  const fullStorePriceRefreshRows = driftReport.reviewQueues?.storePriceRefreshRows;
  const sampledDriftRows = fullStorePriceRefreshRows ?? driftReport.samples?.driftRows ?? [];
  const storePriceRefreshRows = sampledDriftRows
    .filter((row) => (row.reasons ?? []).some((reason) => PRICE_REFRESH_REASONS.has(reason)))
    .map((row) => ({
      chain_key: row.chain_key,
      current_store_price_row: row.current_store_price_row ?? null,
      item_code: row.item_code,
      item_name: row.item_name,
      imported_source_rows: row.imported_source_rows ?? [],
      reasons: (row.reasons ?? []).filter((reason) => PRICE_REFRESH_REASONS.has(reason)),
      review_status: "needs_db_materialized_price_refresh_review",
      permissions: disabledQueuePermissions(),
      source_row_ref: row.source_row_ref ?? null,
      staging_row: row.staging_row ?? null,
      store_code: row.store_code,
    }));
  const storePriceRefreshReasonSignals = [...PRICE_REFRESH_REASONS].reduce(
    (sum, reason) => sum + (driftReport.reasonCounts?.[reason] ?? 0),
    0,
  );
  const storePriceRefreshDetailStatus =
    storePriceRefreshReasonSignals > 0 && storePriceRefreshRows.length === 0
      ? "blocked_count_only_requires_db_materialization"
      : Array.isArray(fullStorePriceRefreshRows)
        ? "review_rows_materialized_from_full_report"
        : "review_rows_materialized_from_sample";

  const fullStaleCurrentPriceRows = driftReport.reviewQueues?.staleCurrentPriceRows;
  const staleInputRows =
    fullStaleCurrentPriceRows ?? driftReport.samples?.importedCurrentPriceRowsMissingFromStaging ?? [];
  const staleCurrentPriceReviewQueue = staleInputRows.map((row) => ({
    canonical_product_id: row.canonical_product_id ?? null,
    chain_key: row.chain_key,
    item_code: row.item_code,
    item_name: row.item_name,
    price: row.price ?? null,
    price_update_date: row.price_update_date ?? null,
    review_status: "needs_stale_or_retired_price_policy_decision",
    permissions: disabledQueuePermissions(),
    snapshot_date: row.snapshot_date ?? null,
    source_product_id: row.source_product_id ?? null,
    store_code: row.store_code,
    unit_price: row.unit_price ?? null,
  }));
  const staleDetailComplete =
    staleCurrentPriceReviewQueue.length ===
    (driftReport.counts?.importedCurrentPriceRowsMissingFromStaging ?? 0);

  const blockers = [
    "review_queues_only_no_db_writes",
    "source_review_required_before_any_import",
    "evaluator_required_before_any_truth_or_alias_promotion",
  ];
  if (sourceExpansionReviewQueue.some((candidate) => candidate.identity_risks.length > 0)) {
    blockers.push("identity_risks_block_all_source_expansion_imports");
  }
  if (storePriceRefreshDetailStatus === "blocked_count_only_requires_db_materialization") {
    blockers.push("store_price_refresh_row_details_require_db_mode_report_materialization");
  }
  if (!staleDetailComplete) {
    blockers.push("stale_current_price_details_incomplete_requires_db_mode_report_materialization");
  }

  return {
    artifactKind: "selected_store_review_queue_report",
    artifactVersion: "1.0",
    status: "blocked_review_queues_ready_no_writes",
    generatedAt: new Date().toISOString(),
    inputRefs: {
      driftReportRef: repoRelativeOrSanitized(driftReportPath),
      snapshotId: driftReport.inputRefs?.snapshotId ?? null,
      snapshotDate: driftReport.inputRefs?.snapshotDate ?? null,
    },
    counts: {
      sourceExpansionReviewCandidates: sourceExpansionReviewQueue.length,
      sourceExpansionCandidatesWithIdentityRisks: sourceExpansionReviewQueue.filter(
        (candidate) => candidate.identity_risks.length > 0,
      ).length,
      sourceExpansionCandidatesWithoutIdentityRisks: sourceExpansionReviewQueue.filter(
        (candidate) => candidate.identity_risks.length === 0,
      ).length,
      sourceExpansionImportApprovedByThisReport: 0,
      storePriceRefreshReasonSignals,
      storePriceRefreshRowsWithDetails: storePriceRefreshRows.length,
      staleCurrentPriceRows: staleCurrentPriceReviewQueue.length,
      staleCurrentPriceDetailsComplete: staleDetailComplete,
    },
    detailStatus: {
      storePriceRefresh: storePriceRefreshDetailStatus,
      staleCurrentPrice: staleDetailComplete
        ? Array.isArray(fullStaleCurrentPriceRows)
          ? "review_rows_materialized_from_full_report"
          : "review_rows_materialized_from_sample"
        : "blocked_incomplete_sample_requires_db_materialization",
    },
    queues: {
      sourceExpansionReviewQueue,
      storePriceRefreshReviewQueue: storePriceRefreshRows,
      staleCurrentPriceReviewQueue,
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
    blockers,
  };
}

function disabledQueuePermissions() {
  return {
    mayApproveImport: false,
    mayWriteDb: false,
    mayActivateAlias: false,
    mayPromoteLiveProof: false,
  };
}

function loadJson(filePath) {
  assert(existsSync(filePath), `Missing input file: ${repoRelativeOrSanitized(filePath)}`);
  return JSON.parse(readFileSync(filePath, "utf8"));
}

function requireNextArg(args, index, flag) {
  const value = args[index + 1];
  if (!value || value.startsWith("--")) {
    throw new Error(`${flag} requires a value.`);
  }
  return value;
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
  console.log(`Usage: pnpm --dir web db:report:selected-store-review-queues [--drift-report FILE]

Builds a read-only review queue report from the selected-store staging drift
report. It does not read or write Postgres, import canonical/source rows,
refresh prices, activate aliases, enable fuzzy matching, or promote live proof.`);
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

try {
  main();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}
