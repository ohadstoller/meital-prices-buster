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
const DEFAULT_PROMOTION_QUEUE_PATH = path.join(
  REPO_ROOT,
  "docs/data/mvp-e2e-promotion-queue-2026-06-17.json",
);
const DEFAULT_RAILWAY_SOURCE_STATUS_PATH = path.join(
  REPO_ROOT,
  "docs/data/railway-github-source-status-2026-06-17.json",
);

const REQUIRED_OCR_BENCHMARK_RECEIPTS = 10;

function main() {
  const options = parseArgs(process.argv.slice(2));
  const sourceImportReadiness = loadJson(options.sourceImportReadinessPath);
  const ocrBenchmarkReport = loadJson(options.ocrBenchmarkReportPath);
  const ocrBenchmarkMetrics = loadJson(options.ocrBenchmarkMetricsPath);
  const aliasEvaluatorPrep = loadJson(options.aliasEvaluatorPrepPath);
  const promotionQueue = loadJson(options.promotionQueuePath);
  const railwaySourceStatus = loadJson(options.railwaySourceStatusPath);

  const report = buildReport({
    aliasEvaluatorPrep,
    aliasEvaluatorPrepPath: options.aliasEvaluatorPrepPath,
    ocrBenchmarkReport,
    ocrBenchmarkReportPath: options.ocrBenchmarkReportPath,
    ocrBenchmarkMetrics,
    ocrBenchmarkMetricsPath: options.ocrBenchmarkMetricsPath,
    promotionQueue,
    promotionQueuePath: options.promotionQueuePath,
    railwaySourceStatus,
    railwaySourceStatusPath: options.railwaySourceStatusPath,
    sourceImportReadiness,
    sourceImportReadinessPath: options.sourceImportReadinessPath,
  });

  console.log(JSON.stringify(report, null, 2));
}

function parseArgs(args) {
  const options = {
    aliasEvaluatorPrepPath: DEFAULT_ALIAS_EVALUATOR_PREP_PATH,
    ocrBenchmarkReportPath: DEFAULT_OCR_BENCHMARK_REPORT_PATH,
    ocrBenchmarkMetricsPath: DEFAULT_OCR_BENCHMARK_METRICS_PATH,
    promotionQueuePath: DEFAULT_PROMOTION_QUEUE_PATH,
    railwaySourceStatusPath: DEFAULT_RAILWAY_SOURCE_STATUS_PATH,
    sourceImportReadinessPath: DEFAULT_SOURCE_IMPORT_READINESS_PATH,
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

    if (arg === "--promotion-queue") {
      options.promotionQueuePath = path.resolve(requireNextArg(args, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--railway-source-status") {
      options.railwaySourceStatusPath = path.resolve(requireNextArg(args, index, arg));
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
  promotionQueue,
  promotionQueuePath,
  railwaySourceStatus,
  railwaySourceStatusPath,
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
  assert(
    promotionQueue?.artifact === "mvp_e2e_promotion_queue_report",
    "Promotion queue input must be mvp_e2e_promotion_queue_report.",
  );
  assert(
    railwaySourceStatus?.artifact === "railway_github_source_status",
    "Railway source status input must be railway_github_source_status.",
  );

  const sourcePackets = buildSourcePackets(sourceImportReadiness);
  const ocrPacket = buildOcrBenchmarkPacket(ocrBenchmarkReport, ocrBenchmarkMetrics);
  const aliasPackets = buildAliasPackets(aliasEvaluatorPrep);
  const promotionCounts = promotionQueue.promotion_counts ?? {};
  const strictImportCandidateCount = sourcePackets.strict_import_candidates.length;
  const promotableQueueCount = promotionCounts.promotable_now ?? 0;
  const strictImportReviewAvailable = strictImportCandidateCount > 0;
  const controlledImportRunnable = false;
  const liveProofEligible =
    controlledImportRunnable &&
    ocrPacket.capability_flags.ocrBenchmarkAccepted === true &&
    aliasPackets.capability_flags.mayActivateAliases === true &&
    promotableQueueCount > 0;
  const status = strictImportReviewAvailable
    ? "blocked_strict_import_evaluator_review_required"
    : "blocked_valid_evidence_packets_not_import_ready";

  return {
    artifact: "mvp_e2e_evidence_packet_report",
    artifact_version: "1.0",
    status,
    generated_at: new Date().toISOString(),
    input_refs: {
      alias_evaluator_prep_ref: repoRelativeOrSanitized(aliasEvaluatorPrepPath),
      ocr_benchmark_report_ref: repoRelativeOrSanitized(ocrBenchmarkReportPath),
      ocr_benchmark_metrics_ref: repoRelativeOrSanitized(ocrBenchmarkMetricsPath),
      promotion_queue_ref: repoRelativeOrSanitized(promotionQueuePath),
      railway_source_status_ref: repoRelativeOrSanitized(railwaySourceStatusPath),
      source_import_readiness_ref: repoRelativeOrSanitized(sourceImportReadinessPath),
    },
    railway_source_connection: {
      status: railwaySourceStatus.status,
      project_id: railwaySourceStatus.project_id ?? null,
      service_name: railwaySourceStatus.service_name ?? null,
      environment_name: railwaySourceStatus.environment_name ?? null,
      cli_user_email: railwaySourceStatus.cli_user_email ?? null,
      source_repo: railwaySourceStatus.source_repo ?? null,
      web_source: railwaySourceStatus.web_source ?? null,
      dashboard_attempt: railwaySourceStatus.dashboard_attempt ?? null,
      followup_attempt: railwaySourceStatus.followup_attempt ?? null,
      auth_cleanup_attempt: railwaySourceStatus.auth_cleanup_attempt ?? null,
      source_connection_retry: railwaySourceStatus.source_connection_retry ?? null,
      connected: railwaySourceStatus.capability_flags?.githubAutoDeployConnected === true,
      blockers: railwaySourceStatus.blockers ?? [],
    },
    source_review_packets: sourcePackets,
    ocr_benchmark_labeling_packet: ocrPacket,
    alias_source_review_packets: aliasPackets,
    controlled_import_eligibility: {
      eligible: controlledImportRunnable,
      controlled_import_runnable: controlledImportRunnable,
      strict_import_review_available: strictImportReviewAvailable,
      strict_import_candidate_count: strictImportCandidateCount,
      required_before_import: [
        "strict_source_review_packet_approval",
        "selected_store_price_evidence_for_each_candidate",
        "db_import_plan_and_dry_run",
        "db_source_of_truth_evaluator_rerun",
        "zero_false_positives",
      ],
      blockers: strictImportReviewAvailable
        ? ["strict_import_slice_required_before_db_writes"]
        : [
            strictImportCandidateCount === 0 ? "no_new_strict_import_candidates" : null,
          ].filter(Boolean),
    },
    live_proof_eligibility: {
      eligible: liveProofEligible,
      required_before_live_proof: [
        "controlled_import_verified",
        "ocr_benchmark_accepted",
        "alias_activation_approved_by_evaluator",
        "promotion_queue_has_promotable_items",
        "deployed_browser_smoke_with_real_api",
      ],
      blockers: liveProofEligible
        ? ["strict_live_smoke_required_before_broad_claim"]
        : [
            controlledImportRunnable ? null : "controlled_import_not_runnable",
            ocrPacket.capability_flags.ocrBenchmarkAccepted === false
              ? "ocr_benchmark_not_accepted"
              : null,
            aliasPackets.capability_flags.mayActivateAliases === false
              ? "alias_activation_not_permitted"
              : null,
            promotableQueueCount === 0 ? "promotion_queue_has_zero_promotable_items" : null,
          ].filter(Boolean),
    },
    capability_flags: {
      mayConnectRailwaySourceFromThisReport: false,
      mayWriteDb: false,
      mayImportSourceRows: false,
      mayImportStorePrices: false,
      mayAcceptOcrBenchmark: false,
      mayFeedRuntimeMatchingFromOcr: false,
      mayAutoAcceptAliases: false,
      mayActivateAliases: false,
      mayEnableFuzzyMatching: false,
      mayRunControlledImport: false,
      mayPromoteBroadLiveProof: false,
      mayReviewOfficialSourcePackets: true,
      mayCollectOcrBenchmarkLabels: true,
      mayReviewAliasCandidates: aliasPackets.review_candidate_count > 0,
    },
    next_batch_recommendation: [
      {
        task: "Railway GitHub source connection",
        lane: "Standard / Infra",
        reason: "source.repo is still null and requires dashboard GitHub source connection or API token-backed serviceConnect",
      },
      {
        task: "Broader official source/store strategy",
        lane: "Strict planning",
        reason: "current selected stores expose no new two-chain import candidates; one-chain packets need a broader official evidence policy",
      },
      {
        task: "Strict OCR acceptance decision",
        lane: "Standard tooling, Strict acceptance",
        reason:
          ocrPacket.label_counts.usable_redacted_receipts_with_labeled_product_lines >=
          REQUIRED_OCR_BENCHMARK_RECEIPTS
            ? `${ocrPacket.label_counts.usable_redacted_receipts_with_labeled_product_lines} usable redacted receipt candidates have product-line labels; metrics status is ${ocrPacket.metrics_status}; strict acceptance is still required before OCR can feed matching`
            : `${ocrPacket.label_counts.usable_redacted_receipts} usable redacted receipt candidates are present; human product-line, price, and total labels are still needed before metrics can clear`,
      },
      {
        task: "Alias/source-review decision packet",
        lane: "Strict",
        reason: "review-only alias candidates need source evidence and zero-false-positive evaluator gates before activation",
      },
    ],
  };
}

function buildSourcePackets(sourceImportReadiness) {
  const candidates = Array.isArray(sourceImportReadiness.candidates)
    ? sourceImportReadiness.candidates
    : [];
  const alreadySeeded = candidates.filter(
    (candidate) => candidate.readiness_bucket === "already_seeded_keep_existing",
  );
  const oneChainOnly = candidates.filter(
    (candidate) => candidate.readiness_bucket === "blocked_one_chain_only",
  );
  const strictImportCandidates = candidates.filter(
    (candidate) => candidate.readiness_bucket === "ready_for_strict_seed_import_review",
  );

  return {
    status:
      strictImportCandidates.length > 0
        ? "strict_import_review_candidates_present"
        : "blocked_no_new_strict_import_candidates",
    summary: {
      candidates_total: candidates.length,
      already_seeded_two_chain_packets: alreadySeeded.length,
      one_chain_official_source_packets: oneChainOnly.length,
      strict_import_candidate_packets: strictImportCandidates.length,
      readiness_counts: sourceImportReadiness.readiness_counts ?? {},
    },
    already_seeded_two_chain_packets: alreadySeeded.map(toSourcePacket),
    one_chain_official_source_packets: oneChainOnly.map(toSourcePacket),
    strict_import_candidates: strictImportCandidates.map(toSourcePacket),
    blockers: strictImportCandidates.length > 0
      ? [
          "strict_import_plan_required_before_db_writes",
          "selected_store_price_evidence_required",
          "evaluator_rerun_required",
        ]
      : [
          "no_new_two_chain_source_candidate_for_import",
          "one_chain_candidates_need_missing_chain_evidence",
          "private_or_non_global_codes_not_importable",
        ],
  };
}

function toSourcePacket(candidate) {
  const packetStatus = candidate.readiness_bucket ?? "unknown";
  return {
    code: candidate.code,
    code_shape: candidate.code_shape ?? null,
    packet_status: packetStatus,
    packet_decision: packetDecision(packetStatus),
    decision_status: candidate.decision_status ?? null,
    reason: candidate.reason ?? candidate.decision_reason ?? null,
    existing_seed_source_code: candidate.existing_seed_source_code === true,
    receipt_row_count: candidate.receipt_row_count ?? 0,
    found_selected_store_rows: candidate.found_selected_store_rows ?? 0,
    selected_store_rows_required: candidate.selected_store_rows_required ?? 0,
    source_rows: (candidate.selected_store_matches ?? [])
      .filter((match) => match?.found === true)
      .map((match) => ({
        chain_key: match.chain_key,
        item_name: match.item_name ?? null,
        price: match.price ?? null,
        price_update_date: match.price_update_date ?? null,
        source_file: match.source_file ?? null,
        source_row_ref: match.source_row_ref ?? null,
        store_ref: match.store_ref ?? null,
      })),
  };
}

function packetDecision(packetStatus) {
  if (packetStatus === "already_seeded_keep_existing") {
    return "keep_existing_seeded_two_chain_packet_no_new_import";
  }
  if (packetStatus === "blocked_one_chain_only") {
    return "keep_blocked_missing_chain_evidence_or_broader_official_strategy";
  }
  if (packetStatus === "ready_for_strict_seed_import_review") {
    return "strict_import_review_required_before_db_write";
  }
  return "exclude_from_controlled_import_current_scope";
}

function buildOcrBenchmarkPacket(ocrBenchmarkReport, ocrBenchmarkMetrics) {
  const labelCounts = ocrBenchmarkReport.label_counts ?? {};
  const usableReceipts = labelCounts.usable_redacted_receipts ?? 0;
  const labeledProductLines = labelCounts.labeled_product_lines ?? 0;
  const labeledReceipts = labelCounts.usable_redacted_receipts_with_labeled_product_lines ?? 0;
  const parserFeedRequests = labelCounts.parser_feed_requests ?? 0;
  const thresholdResults = ocrBenchmarkMetrics.threshold_results ?? {};
  const metricsComputed = ocrBenchmarkMetrics.status !== "blocked_metrics_not_computed";
  const allMetricThresholdsPass =
    metricsComputed && Object.values(thresholdResults).every(Boolean);
  return {
    status:
      usableReceipts < REQUIRED_OCR_BENCHMARK_RECEIPTS ||
      labeledReceipts < REQUIRED_OCR_BENCHMARK_RECEIPTS
        ? "blocked_ground_truth_labels_incomplete"
        : ocrBenchmarkMetrics.status ?? "blocked_metrics_required_before_acceptance",
    metrics_status: ocrBenchmarkMetrics.status ?? "unknown",
    target: {
      required_usable_redacted_receipts: REQUIRED_OCR_BENCHMARK_RECEIPTS,
      parser_feed_default: false,
    },
    label_counts: {
      receipts_total: labelCounts.receipts_total ?? 0,
      usable_redacted_receipts: usableReceipts,
      labeled_product_lines: labeledProductLines,
      usable_redacted_receipts_with_labeled_product_lines: labeledReceipts,
      product_lines_with_expected_price: labelCounts.product_lines_with_expected_price ?? 0,
      receipts_with_expected_total: labelCounts.receipts_with_expected_total ?? 0,
      parser_feed_requests: parserFeedRequests,
    },
    metrics: ocrBenchmarkMetrics.metrics ?? {},
    metric_counts: ocrBenchmarkMetrics.metric_counts ?? {},
    threshold_results: thresholdResults,
    label_gap: {
      receipts_needed: Math.max(0, REQUIRED_OCR_BENCHMARK_RECEIPTS - usableReceipts),
      product_line_label_receipts_needed: Math.max(
        0,
        REQUIRED_OCR_BENCHMARK_RECEIPTS - labeledReceipts,
      ),
      parser_feed_requests_allowed_now: 0,
    },
    capability_flags: {
      ocrBenchmarkAccepted: ocrBenchmarkReport.capability_flags?.ocrBenchmarkAccepted === true,
      parserAccepted: ocrBenchmarkReport.capability_flags?.parserAccepted === true,
      mayFeedRuntimeMatchingFromBenchmark:
        ocrBenchmarkReport.capability_flags?.mayFeedRuntimeMatchingFromBenchmark === true,
    },
    blockers:
      metricsComputed && allMetricThresholdsPass
        ? [
            "strict_ocr_acceptance_slice_required_before_runtime_feed",
            "benchmark_acceptance_may_feed_matching_remains_false",
          ]
        : (ocrBenchmarkMetrics.blockers ?? ocrBenchmarkReport.blockers ?? [
            "redacted_ground_truth_receipts_required",
            "provider_output_metrics_not_computed",
            "parser_false_positive_gate_required",
          ]),
  };
}

function buildAliasPackets(aliasEvaluatorPrep) {
  const reviewCandidates = Array.isArray(aliasEvaluatorPrep.review_candidates)
    ? aliasEvaluatorPrep.review_candidates
    : [];
  return {
    status: aliasEvaluatorPrep.status ?? "unknown",
    review_candidate_count: reviewCandidates.length,
    review_candidates: reviewCandidates.map((candidate) => ({
      row_id: candidate.row_id,
      receipt_code: candidate.receipt_code ?? null,
      receipt_name: candidate.receipt_name ?? null,
      canonical_key: candidate.canonical_key,
      canonical_name: candidate.canonical_name,
      score: candidate.score,
      score_band: candidate.score_band,
      may_auto_accept: candidate.may_auto_accept === true,
      may_activate_alias: candidate.may_activate_alias === true,
      may_match_runtime: candidate.may_match_runtime === true,
    })),
    evaluator_handoff: aliasEvaluatorPrep.evaluator_handoff ?? {},
    capability_flags: {
      mayAutoAcceptAliases: aliasEvaluatorPrep.capability_flags?.mayAutoAcceptAliases === true,
      mayActivateAliases: aliasEvaluatorPrep.capability_flags?.mayActivateAliases === true,
      mayMatchRuntime: aliasEvaluatorPrep.capability_flags?.mayMatchRuntime === true,
      mayEnableFuzzyMatching: aliasEvaluatorPrep.capability_flags?.mayEnableFuzzyMatching === true,
      mayWriteDb: aliasEvaluatorPrep.capability_flags?.mayWriteDb === true,
    },
    blockers: aliasEvaluatorPrep.blockers ?? [
      "source_evidence_not_ready_for_alias_activation",
      "false_positive_evaluator_required_before_promotion",
    ],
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
  console.log(`Usage: pnpm --dir web backend:mvp-e2e-evidence-packet [--source-import-readiness FILE] [--ocr-benchmark-report FILE] [--ocr-benchmark-metrics FILE] [--alias-evaluator-prep FILE] [--promotion-queue FILE] [--railway-source-status FILE]

Builds a read-only source/OCR/alias evidence packet report for the next MVP E2E
batch. It does not connect Railway GitHub sources, write the database, import
source/store-price rows, accept OCR benchmark output, activate aliases, enable
fuzzy matching, or promote broad live proof.`);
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
