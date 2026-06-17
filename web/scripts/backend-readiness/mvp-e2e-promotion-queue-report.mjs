#!/usr/bin/env node

import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "../../..");

const DEFAULT_SOURCE_IMPORT_READINESS_PATH = path.join(
  REPO_ROOT,
  "docs/data/receipt-source-import-readiness-2026-06-17.json",
);
const DEFAULT_OCR_BENCHMARK_REPORT_PATH = path.join(
  REPO_ROOT,
  "docs/data/ocr-benchmark-ground-truth-report-2026-06-17.json",
);
const DEFAULT_OCR_BENCHMARK_METRICS_PATH = path.join(
  REPO_ROOT,
  "docs/data/ocr-benchmark-metrics-2026-06-17.json",
);
const DEFAULT_ALIAS_EVALUATOR_PREP_PATH = path.join(
  REPO_ROOT,
  "docs/data/alias-evaluator-prep-2026-06-17.json",
);
const DEFAULT_LIVE_E2E_DOC_PATH = path.join(
  REPO_ROOT,
  "docs/data/live-deployed-browser-e2e-2026-06-17.md",
);

function main() {
  const options = parseArgs(process.argv.slice(2));
  const sourceImportReadiness = loadJson(options.sourceImportReadinessPath);
  const ocrBenchmarkReport = loadJson(options.ocrBenchmarkReportPath);
  const ocrBenchmarkMetrics = loadJson(options.ocrBenchmarkMetricsPath);
  const aliasEvaluatorPrep = loadJson(options.aliasEvaluatorPrepPath);
  const liveE2eDoc = readText(options.liveE2eDocPath);

  const report = buildReport({
    aliasEvaluatorPrep,
    aliasEvaluatorPrepPath: options.aliasEvaluatorPrepPath,
    liveE2eDoc,
    liveE2eDocPath: options.liveE2eDocPath,
    ocrBenchmarkReport,
    ocrBenchmarkReportPath: options.ocrBenchmarkReportPath,
    ocrBenchmarkMetrics,
    ocrBenchmarkMetricsPath: options.ocrBenchmarkMetricsPath,
    sourceImportReadiness,
    sourceImportReadinessPath: options.sourceImportReadinessPath,
  });

  console.log(JSON.stringify(report, null, 2));
}

function parseArgs(args) {
  const options = {
    sourceImportReadinessPath: DEFAULT_SOURCE_IMPORT_READINESS_PATH,
    ocrBenchmarkReportPath: DEFAULT_OCR_BENCHMARK_REPORT_PATH,
    ocrBenchmarkMetricsPath: DEFAULT_OCR_BENCHMARK_METRICS_PATH,
    aliasEvaluatorPrepPath: DEFAULT_ALIAS_EVALUATOR_PREP_PATH,
    liveE2eDocPath: DEFAULT_LIVE_E2E_DOC_PATH,
  };

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--") continue;

    if (arg === "--source-import-readiness") {
      options.sourceImportReadinessPath = path.resolve(requireNextArg(args, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--ocr-benchmark-report") {
      options.ocrBenchmarkReportPath = path.resolve(requireNextArg(args, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--ocr-benchmark-metrics") {
      options.ocrBenchmarkMetricsPath = path.resolve(requireNextArg(args, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--alias-evaluator-prep") {
      options.aliasEvaluatorPrepPath = path.resolve(requireNextArg(args, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--live-e2e-doc") {
      options.liveE2eDocPath = path.resolve(requireNextArg(args, index, arg));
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

function buildReport({
  sourceImportReadiness,
  sourceImportReadinessPath,
  ocrBenchmarkReport,
  ocrBenchmarkReportPath,
  ocrBenchmarkMetrics,
  ocrBenchmarkMetricsPath,
  aliasEvaluatorPrep,
  aliasEvaluatorPrepPath,
  liveE2eDoc,
  liveE2eDocPath,
}) {
  assert(
    sourceImportReadiness?.artifact === "receipt_source_import_readiness_report",
    "Source import readiness input must be receipt_source_import_readiness_report.",
  );
  assert(
    ocrBenchmarkReport?.artifact === "ocr_benchmark_ground_truth_report",
    "OCR benchmark input must be ocr_benchmark_ground_truth_report.",
  );
  assert(
    ocrBenchmarkMetrics?.artifact === "ocr_benchmark_metrics_report",
    "OCR benchmark metrics input must be ocr_benchmark_metrics_report.",
  );
  assert(
    aliasEvaluatorPrep?.artifact === "alias_evaluator_prep_report",
    "Alias evaluator prep input must be alias_evaluator_prep_report.",
  );

  const sourceQueue = buildSourceQueue(sourceImportReadiness);
  const ocrQueue = buildOcrQueue(ocrBenchmarkReport, ocrBenchmarkMetrics);
  const aliasQueue = buildAliasQueue(aliasEvaluatorPrep);
  const controlledLiveProof = summarizeControlledLiveProof(liveE2eDoc);
  const promotionQueues = {
    source_coverage: sourceQueue,
    ocr_benchmark: ocrQueue,
    alias_review: aliasQueue,
    db_import: buildDbImportQueue(sourceQueue),
    evaluator: buildEvaluatorQueue(sourceQueue, aliasQueue),
    runtime_matching: buildRuntimeQueue(ocrQueue, aliasQueue),
    live_proof: buildLiveProofQueue(controlledLiveProof, sourceQueue, ocrQueue, aliasQueue),
  };
  const promotableActionCount = Object.values(promotionQueues).filter(
    (queue) => queue.may_promote === true,
  ).length;
  const blockedActionCount = Object.values(promotionQueues).filter(
    (queue) => queue.may_promote === false,
  ).length;
  const status =
    promotableActionCount === 0
      ? "blocked_valid_no_promotions_available"
      : "blocked_strict_review_required_before_promotion";

  return {
    artifact: "mvp_e2e_promotion_queue_report",
    artifact_version: "1.0",
    status,
    generated_at: new Date().toISOString(),
    input_refs: {
      source_import_readiness_ref: repoRelativeOrSanitized(sourceImportReadinessPath),
      ocr_benchmark_report_ref: repoRelativeOrSanitized(ocrBenchmarkReportPath),
      ocr_benchmark_metrics_ref: repoRelativeOrSanitized(ocrBenchmarkMetricsPath),
      alias_evaluator_prep_ref: repoRelativeOrSanitized(aliasEvaluatorPrepPath),
      live_e2e_doc_ref: repoRelativeOrSanitized(liveE2eDocPath),
    },
    current_evidence_summary: {
      source_import_status: sourceImportReadiness.status ?? "unknown",
      new_source_import_candidates: sourceImportReadiness.new_import_candidate_count ?? 0,
      ocr_benchmark_status: ocrBenchmarkReport.status ?? "unknown",
      ocr_benchmark_metrics_status: ocrBenchmarkMetrics.status ?? "unknown",
      usable_redacted_benchmark_receipts:
        ocrBenchmarkReport.label_counts?.usable_redacted_receipts ?? 0,
      ocr_benchmark_thresholds_pass:
        Object.values(ocrBenchmarkMetrics.threshold_results ?? {}).every(Boolean),
      alias_evaluator_prep_status: aliasEvaluatorPrep.status ?? "unknown",
      alias_review_candidates: aliasEvaluatorPrep.input_summary?.review_candidate_count ?? 0,
      controlled_fixture_live_smoke_available: controlledLiveProof.available,
      controlled_fixture_matched_products: controlledLiveProof.matched_products,
      controlled_fixture_unmatched_rows: controlledLiveProof.unmatched_rows,
    },
    promotion_counts: {
      queues_total: Object.keys(promotionQueues).length,
      promotable_now: promotableActionCount,
      blocked_now: blockedActionCount,
    },
    promotion_queues: promotionQueues,
    capability_flags: {
      mayWriteDb: false,
      mayImportSourceRows: false,
      mayImportStorePrices: false,
      mayAcceptOcrBenchmark: false,
      mayFeedRuntimeMatchingFromOcr: false,
      mayAutoAcceptAliases: false,
      mayActivateAliases: false,
      mayEnableFuzzyMatching: false,
      mayPromoteBroadLiveProof: false,
      controlledFixtureSmokeAvailable: controlledLiveProof.available,
    },
    next_batch_recommendation: [
      {
        task: "Railway GitHub source connection",
        lane: "Standard / Infra",
        reason: "source.repo is still null and requires dashboard GitHub source connection or API token-backed serviceConnect",
      },
      {
        task: "Broader official source evidence inspection",
        lane: "Strict",
        reason: "current selected proof stores have zero new safe import candidates",
      },
      {
        task: "Strict OCR acceptance decision",
        lane: "Standard tooling, Strict acceptance gate",
        reason: "ground truth labels and metrics can be present while OCR output still must not feed matching until a strict acceptance gate moves",
      },
      {
        task: "Alias review queue and evaluator promotion",
        lane: "Strict",
        reason: "one review-only alias candidate exists but has no activation/runtime permission",
      },
    ],
  };
}

function buildSourceQueue(sourceImportReadiness) {
  const newCandidateCount = sourceImportReadiness.new_import_candidate_count ?? 0;
  const mayPromote = newCandidateCount > 0;
  return {
    status: mayPromote
      ? "strict_import_review_required"
      : "blocked_no_new_safe_selected_store_candidates",
    may_promote: false,
    observed: {
      new_import_candidate_count: newCandidateCount,
      new_import_candidate_codes: sourceImportReadiness.new_import_candidate_codes ?? [],
      readiness_counts: sourceImportReadiness.readiness_counts ?? {},
    },
    blockers: mayPromote
      ? [
          "strict_import_plan_required",
          "selected_store_price_evidence_required",
          "evaluator_rerun_required",
        ]
      : [
          "no_new_two_chain_official_source_candidates",
          "broader_official_source_evidence_required",
          "manual_product_or_code_entry_not_allowed",
        ],
    next_required_evidence: [
      "official_public_source_rows_for_both_chains",
      "selected_store_price_rows_for_each_candidate",
      "source_review_record_before_import",
    ],
  };
}

function buildOcrQueue(ocrBenchmarkReport, ocrBenchmarkMetrics) {
  const ocrAccepted = ocrBenchmarkReport.capability_flags?.ocrBenchmarkAccepted === true;
  const parserAccepted = ocrBenchmarkReport.capability_flags?.parserAccepted === true;
  const mayFeedRuntime =
    ocrBenchmarkReport.capability_flags?.mayFeedRuntimeMatchingFromBenchmark === true;
  const usableRedactedReceipts = ocrBenchmarkReport.label_counts?.usable_redacted_receipts ?? 0;
  const labeledProductLines = ocrBenchmarkReport.label_counts?.labeled_product_lines ?? 0;
  const labeledReceipts =
    ocrBenchmarkReport.label_counts?.usable_redacted_receipts_with_labeled_product_lines ?? 0;
  const parserFeedRequests = ocrBenchmarkReport.label_counts?.parser_feed_requests ?? 0;
  const hasRequiredRedactedReceipts = usableRedactedReceipts >= 10;
  const hasRequiredReceiptLabels = labeledReceipts >= 10;
  const thresholdResults = ocrBenchmarkMetrics.threshold_results ?? {};
  const metricsComputed = ocrBenchmarkMetrics.status !== "blocked_metrics_not_computed";
  const allMetricThresholdsPass =
    metricsComputed && Object.values(thresholdResults).every(Boolean);
  const failedMetricNames = Object.entries(thresholdResults)
    .filter(([, passed]) => passed !== true)
    .map(([metricName]) => metricName);
  return {
    status:
      ocrAccepted && parserAccepted && mayFeedRuntime
        ? "strict_runtime_feed_review_required"
        : "blocked_ocr_benchmark_or_parser_not_accepted",
    may_promote: false,
    observed: {
      validation_valid: ocrBenchmarkReport.validation?.valid ?? null,
      usable_redacted_receipts: usableRedactedReceipts,
      labeled_product_lines: labeledProductLines,
      usable_redacted_receipts_with_labeled_product_lines: labeledReceipts,
      parser_feed_requests: parserFeedRequests,
      metrics_status: ocrBenchmarkMetrics.status ?? "unknown",
      metrics: ocrBenchmarkMetrics.metrics ?? {},
      metric_counts: ocrBenchmarkMetrics.metric_counts ?? {},
      threshold_results: thresholdResults,
    },
    blockers: [
      hasRequiredRedactedReceipts ? null : "redacted_ground_truth_receipts_required",
      hasRequiredReceiptLabels ? null : "human_product_line_labels_required",
      metricsComputed ? null : "provider_metrics_required",
      metricsComputed && !allMetricThresholdsPass ? "provider_metrics_thresholds_not_met" : null,
      allMetricThresholdsPass ? "strict_ocr_acceptance_slice_required_before_runtime_feed" : null,
      "may_feed_matching_default_false",
    ].filter(Boolean),
    next_required_evidence: [
      hasRequiredRedactedReceipts ? null : "at_least_10_real_redacted_receipts",
      hasRequiredReceiptLabels ? null : "human_product_line_price_total_labels",
      metricsComputed ? null : "product_line_precision_recall_metrics",
      metricsComputed ? null : "price_and_total_extraction_metrics",
      metricsComputed && !allMetricThresholdsPass
        ? `fix_failed_ocr_metric_thresholds:${failedMetricNames.join(",")}`
        : null,
      allMetricThresholdsPass ? "strict_ocr_acceptance_review" : null,
    ].filter(Boolean),
  };
}

function buildAliasQueue(aliasEvaluatorPrep) {
  const reviewCandidateCount = aliasEvaluatorPrep.input_summary?.review_candidate_count ?? 0;
  return {
    status:
      reviewCandidateCount > 0
        ? "blocked_review_only_alias_candidates"
        : "blocked_no_alias_candidates_ready",
    may_promote: false,
    observed: {
      review_candidate_count: reviewCandidateCount,
      source_import_candidate_count:
        aliasEvaluatorPrep.input_summary?.source_import_candidate_count ?? 0,
      ocr_benchmark_accepted: aliasEvaluatorPrep.input_summary?.ocr_benchmark_accepted === true,
      review_candidates: aliasEvaluatorPrep.review_candidates ?? [],
    },
    blockers: [
      "human_review_required",
      "source_evidence_required_for_alias_activation",
      "false_positive_evaluator_required_before_promotion",
      "strict_alias_promotion_slice_required",
    ],
    next_required_evidence: [
      "human_alias_review_decisions",
      "source_review_for_each_alias_candidate",
      "zero_false_positive_evaluator_result",
      "active_alias_uniqueness_and_ambiguity_checks",
    ],
  };
}

function buildDbImportQueue(sourceQueue) {
  return {
    status: "blocked_source_import_not_authorized",
    may_promote: false,
    observed: {
      source_queue_status: sourceQueue.status,
      source_queue_candidate_count: sourceQueue.observed.new_import_candidate_count,
    },
    blockers: [
      "source_import_readiness_has_no_promotable_candidates",
      "db_write_slice_requires_strict_review",
      "store_price_evidence_required_before_live_comparison",
    ],
    next_required_evidence: [
      "strict_import_approval_artifact",
      "dry_run_import_diff",
      "non_reset_live_db_verify",
    ],
  };
}

function buildEvaluatorQueue(sourceQueue, aliasQueue) {
  return {
    status: "blocked_no_new_import_or_alias_promotion_to_evaluate",
    may_promote: false,
    observed: {
      source_queue_status: sourceQueue.status,
      alias_queue_status: aliasQueue.status,
    },
    blockers: [
      "no_new_source_rows_imported",
      "no_aliases_activated",
      "zero_false_positive_result_required_before_runtime_promotion",
    ],
    next_required_evidence: [
      "db_evaluator_rerun_after_import_or_alias_review",
      "false_positives_equal_zero",
      "ambiguous_cases_remain_unmatched",
    ],
  };
}

function buildRuntimeQueue(ocrQueue, aliasQueue) {
  return {
    status: "blocked_runtime_alias_and_fuzzy_matching_not_authorized",
    may_promote: false,
    observed: {
      ocr_queue_status: ocrQueue.status,
      alias_queue_status: aliasQueue.status,
    },
    blockers: [
      "ocr_output_not_benchmark_accepted_for_matching",
      "aliases_not_activated",
      "fuzzy_matching_not_evaluator_approved",
    ],
    next_required_evidence: [
      "accepted_ocr_parser_feed_gate",
      "reviewed_active_aliases",
      "runtime_ambiguity_tests",
    ],
  };
}

function buildLiveProofQueue(controlledLiveProof, sourceQueue, ocrQueue, aliasQueue) {
  return {
    status: controlledLiveProof.available
      ? "controlled_fixture_proof_available_broad_live_proof_blocked"
      : "blocked_no_current_controlled_live_smoke",
    may_promote: false,
    observed: {
      controlled_fixture_live_smoke_available: controlledLiveProof.available,
      matched_products: controlledLiveProof.matched_products,
      unmatched_rows: controlledLiveProof.unmatched_rows,
      source_queue_status: sourceQueue.status,
      ocr_queue_status: ocrQueue.status,
      alias_queue_status: aliasQueue.status,
    },
    blockers: [
      "controlled_fixture_is_not_arbitrary_receipt_proof",
      "broader_source_coverage_blocked",
      "ocr_benchmark_not_accepted",
      "aliases_and_fuzzy_matching_not_promoted",
    ],
    next_required_evidence: [
      "expanded_official_source_coverage",
      "accepted_ocr_benchmark",
      "evaluator_zero_false_positives_after_any_expansion",
      "live_browser_smoke_after_each_promotion",
    ],
  };
}

function summarizeControlledLiveProof(liveE2eDoc) {
  const available =
    (liveE2eDoc.includes("upload-to-share") ||
      liveE2eDoc.includes("completed the share flow") ||
      liveE2eDoc.includes("upload -> chat -> reveal -> share")) &&
    (/(?:matched products|matched|products)["`:\s]+2/u.test(liveE2eDoc) ||
      /2\s+(?:matched products|matched)/u.test(liveE2eDoc)) &&
    (/(?:unmatched rows|unmatched|unmatched parsed OCR lines)["`:\s]+7/u.test(liveE2eDoc) ||
      /7\s+(?:unmatched rows|unmatched)/u.test(liveE2eDoc)) &&
    liveE2eDoc.includes("/share");
  return {
    available,
    matched_products: available ? 2 : 0,
    unmatched_rows: available ? 7 : 0,
  };
}

function loadJson(filePath) {
  return JSON.parse(readText(filePath));
}

function readText(filePath) {
  assert(existsSync(filePath), `Missing input file: ${repoRelativeOrSanitized(filePath)}`);
  return readFileSync(filePath, "utf8");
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
  console.log(`Usage: pnpm --dir web backend:mvp-e2e-promotion-queue [--source-import-readiness FILE] [--ocr-benchmark-report FILE] [--ocr-benchmark-metrics FILE] [--alias-evaluator-prep FILE] [--live-e2e-doc FILE]

Builds a read-only MVP E2E promotion queue. It never writes DB rows, imports
source/store-price data, accepts OCR benchmark output, activates aliases, enables
fuzzy matching, or promotes broad live proof.`);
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
