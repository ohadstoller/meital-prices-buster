import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const scriptPath = path.join(
  process.cwd(),
  "scripts/backend-readiness/mvp-e2e-promotion-queue-report.mjs",
);
const tempRoots: string[] = [];

afterEach(() => {
  for (const tempRoot of tempRoots.splice(0)) {
    rmSync(tempRoot, { force: true, recursive: true });
  }
});

describe("MVP E2E promotion queue report CLI", () => {
  it("keeps current source, OCR, alias, import, runtime, and live-proof gates blocked", () => {
    const tempRoot = createTempRoot();
    const sourceImportReadinessPath = writeJson(tempRoot, "source-import-readiness.json", {
      artifact: "receipt_source_import_readiness_report",
      status: "blocked_no_new_safe_import_candidates",
      new_import_candidate_count: 0,
      new_import_candidate_codes: [],
      readiness_counts: {
        blocked_one_chain_only: 4,
        already_seeded_keep_existing: 2,
      },
      capability_flags: {
        dbWritesAllowed: false,
        storePriceImportAllowed: false,
      },
    });
    const ocrBenchmarkReportPath = writeJson(tempRoot, "ocr-benchmark.json", {
      artifact: "ocr_benchmark_ground_truth_report",
      status: "blocked_ground_truth_labels_incomplete",
      validation: {
        valid: true,
      },
      label_counts: {
        usable_redacted_receipts: 0,
        labeled_product_lines: 0,
        usable_redacted_receipts_with_labeled_product_lines: 0,
        parser_feed_requests: 0,
      },
      capability_flags: {
        ocrBenchmarkAccepted: false,
        parserAccepted: false,
        mayFeedRuntimeMatchingFromBenchmark: false,
      },
    });
    const ocrBenchmarkMetricsPath = writeOcrBenchmarkMetrics(tempRoot, {
      status: "blocked_metrics_not_computed",
      threshold_results: {},
    });
    const aliasEvaluatorPrepPath = writeJson(tempRoot, "alias-evaluator-prep.json", {
      artifact: "alias_evaluator_prep_report",
      status: "blocked_alias_candidates_review_only_not_evaluator_ready",
      input_summary: {
        review_candidate_count: 1,
        source_import_candidate_count: 0,
        ocr_benchmark_accepted: false,
      },
      review_candidates: [
        {
          row_id: "parsed_row_03",
          receipt_code: "884912129512",
          canonical_key: "cp_cocoa_pebbles_cereal_311g",
          score_band: "review_candidate",
          may_activate_alias: false,
          may_match_runtime: false,
        },
      ],
      capability_flags: {
        mayWriteDb: false,
        mayActivateAliases: false,
        mayEnableFuzzyMatching: false,
      },
    });
    const liveE2eDocPath = writeText(
      tempRoot,
      "live-e2e.md",
      "Full browser upload -> chat -> reveal -> share proof: 2 matched products, 7 unmatched rows, finalPath /share.",
    );

    const report = JSON.parse(
      execFileSync(
        "node",
        [
          scriptPath,
          "--source-import-readiness",
          sourceImportReadinessPath,
          "--ocr-benchmark-report",
          ocrBenchmarkReportPath,
          "--ocr-benchmark-metrics",
          ocrBenchmarkMetricsPath,
          "--alias-evaluator-prep",
          aliasEvaluatorPrepPath,
          "--live-e2e-doc",
          liveE2eDocPath,
        ],
        { cwd: process.cwd(), encoding: "utf8" },
      ),
    ) as {
      promotion_queues: Record<string, { blockers: string[]; may_promote: boolean; status: string }>;
      [key: string]: unknown;
    };

    expect(report).toMatchObject({
      artifact: "mvp_e2e_promotion_queue_report",
      status: "blocked_valid_no_promotions_available",
      current_evidence_summary: {
        new_source_import_candidates: 0,
        usable_redacted_benchmark_receipts: 0,
        alias_review_candidates: 1,
        controlled_fixture_live_smoke_available: true,
        controlled_fixture_matched_products: 2,
        controlled_fixture_unmatched_rows: 7,
      },
      promotion_counts: {
        promotable_now: 0,
      },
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
        controlledFixtureSmokeAvailable: true,
      },
    });

    expect(
      Object.values(report.promotion_queues).every(
        (queue: { may_promote: boolean }) => queue.may_promote === false,
      ),
    ).toBe(true);
    expect(report.promotion_queues.source_coverage.blockers).toContain(
      "no_new_two_chain_official_source_candidates",
    );
    expect(report.promotion_queues.ocr_benchmark.blockers).toContain(
      "redacted_ground_truth_receipts_required",
    );
    expect(report.promotion_queues.ocr_benchmark.blockers).toContain(
      "provider_metrics_required",
    );
    expect(report.promotion_queues.alias_review.blockers).toContain(
      "false_positive_evaluator_required_before_promotion",
    );
    expect(report.promotion_queues.live_proof.status).toBe(
      "controlled_fixture_proof_available_broad_live_proof_blocked",
    );
  });

  it("does not ask for more redacted receipts once 10 usable candidates exist", () => {
    const tempRoot = createTempRoot();
    const sourceImportReadinessPath = writeJson(tempRoot, "source-import-readiness.json", {
      artifact: "receipt_source_import_readiness_report",
      status: "blocked_no_new_safe_import_candidates",
      new_import_candidate_count: 0,
      new_import_candidate_codes: [],
    });
    const ocrBenchmarkReportPath = writeJson(tempRoot, "ocr-benchmark.json", {
      artifact: "ocr_benchmark_ground_truth_report",
      status: "blocked_ground_truth_labels_incomplete",
      validation: {
        valid: true,
      },
      label_counts: {
        usable_redacted_receipts: 10,
        labeled_product_lines: 0,
        usable_redacted_receipts_with_labeled_product_lines: 0,
        parser_feed_requests: 0,
      },
      capability_flags: {
        ocrBenchmarkAccepted: false,
        parserAccepted: false,
        mayFeedRuntimeMatchingFromBenchmark: false,
      },
    });
    const ocrBenchmarkMetricsPath = writeOcrBenchmarkMetrics(tempRoot, {
      status: "blocked_metrics_not_computed",
      threshold_results: {},
    });
    const aliasEvaluatorPrepPath = writeJson(tempRoot, "alias-evaluator-prep.json", {
      artifact: "alias_evaluator_prep_report",
      status: "blocked_alias_candidates_review_only_not_evaluator_ready",
      input_summary: {
        review_candidate_count: 1,
        source_import_candidate_count: 0,
        ocr_benchmark_accepted: false,
      },
      review_candidates: [],
    });
    const liveE2eDocPath = writeText(
      tempRoot,
      "live-e2e.md",
      "Full browser upload -> chat -> reveal -> share proof: 2 matched products, 7 unmatched rows, finalPath /share.",
    );

    const report = JSON.parse(
      execFileSync(
        "node",
        [
          scriptPath,
          "--source-import-readiness",
          sourceImportReadinessPath,
          "--ocr-benchmark-report",
          ocrBenchmarkReportPath,
          "--ocr-benchmark-metrics",
          ocrBenchmarkMetricsPath,
          "--alias-evaluator-prep",
          aliasEvaluatorPrepPath,
          "--live-e2e-doc",
          liveE2eDocPath,
        ],
        { cwd: process.cwd(), encoding: "utf8" },
      ),
    ) as {
      promotion_queues: Record<
        string,
        { blockers: string[]; next_required_evidence: string[]; may_promote: boolean }
      >;
      [key: string]: unknown;
    };

    expect(report.promotion_queues.ocr_benchmark.blockers).not.toContain(
      "redacted_ground_truth_receipts_required",
    );
    expect(report.promotion_queues.ocr_benchmark.blockers).toContain(
      "human_product_line_labels_required",
    );
    expect(report.promotion_queues.ocr_benchmark.next_required_evidence).not.toContain(
      "at_least_10_real_redacted_receipts",
    );
    expect(report.promotion_queues.ocr_benchmark.next_required_evidence).toContain(
      "human_product_line_price_total_labels",
    );
    expect(report.promotion_queues.ocr_benchmark.may_promote).toBe(false);
  });

  it("keeps passing OCR metrics blocked on strict acceptance and runtime feed review", () => {
    const tempRoot = createTempRoot();
    const sourceImportReadinessPath = writeJson(tempRoot, "source-import-readiness.json", {
      artifact: "receipt_source_import_readiness_report",
      status: "blocked_no_new_safe_import_candidates",
      new_import_candidate_count: 0,
      new_import_candidate_codes: [],
    });
    const ocrBenchmarkReportPath = writeJson(tempRoot, "ocr-benchmark.json", {
      artifact: "ocr_benchmark_ground_truth_report",
      status: "blocked_metrics_not_computed",
      validation: {
        valid: true,
      },
      label_counts: {
        usable_redacted_receipts: 10,
        labeled_product_lines: 36,
        usable_redacted_receipts_with_labeled_product_lines: 10,
        parser_feed_requests: 0,
      },
      capability_flags: {
        ocrBenchmarkAccepted: false,
        parserAccepted: false,
        mayFeedRuntimeMatchingFromBenchmark: false,
      },
    });
    const ocrBenchmarkMetricsPath = writeOcrBenchmarkMetrics(tempRoot, {
      status: "blocked_metrics_pass_strict_acceptance_required",
      metrics: {
        product_line_precision: 1,
        product_line_recall: 1,
        exact_item_price_extraction: 1,
        receipt_total_detection: 1,
        parser_row_pairing_false_positives: 0,
      },
      threshold_results: {
        product_line_precision: true,
        product_line_recall: true,
        exact_item_price_extraction: true,
        receipt_total_detection: true,
        parser_row_pairing_false_positives: true,
      },
    });
    const aliasEvaluatorPrepPath = writeJson(tempRoot, "alias-evaluator-prep.json", {
      artifact: "alias_evaluator_prep_report",
      status: "blocked_alias_candidates_review_only_not_evaluator_ready",
      input_summary: {
        review_candidate_count: 1,
        source_import_candidate_count: 0,
        ocr_benchmark_accepted: false,
      },
      review_candidates: [],
    });
    const liveE2eDocPath = writeText(
      tempRoot,
      "live-e2e.md",
      "Full browser upload -> chat -> reveal -> share proof: 2 matched products, 7 unmatched rows, finalPath /share.",
    );

    const report = JSON.parse(
      execFileSync(
        "node",
        [
          scriptPath,
          "--source-import-readiness",
          sourceImportReadinessPath,
          "--ocr-benchmark-report",
          ocrBenchmarkReportPath,
          "--ocr-benchmark-metrics",
          ocrBenchmarkMetricsPath,
          "--alias-evaluator-prep",
          aliasEvaluatorPrepPath,
          "--live-e2e-doc",
          liveE2eDocPath,
        ],
        { cwd: process.cwd(), encoding: "utf8" },
      ),
    ) as {
      promotion_queues: Record<
        string,
        { blockers: string[]; next_required_evidence: string[]; may_promote: boolean }
      >;
      [key: string]: unknown;
    };

    expect(report.promotion_queues.ocr_benchmark.blockers).toEqual([
      "strict_ocr_acceptance_slice_required_before_runtime_feed",
      "may_feed_matching_default_false",
    ]);
    expect(report.promotion_queues.ocr_benchmark.next_required_evidence).toEqual([
      "strict_ocr_acceptance_review",
    ]);
    expect(report.promotion_queues.ocr_benchmark.may_promote).toBe(false);
  });
});

function createTempRoot() {
  const tempRoot = mkdtempSync(path.join(tmpdir(), "meital-promotion-queue-"));
  tempRoots.push(tempRoot);
  return tempRoot;
}

function writeJson(tempRoot: string, fileName: string, value: unknown) {
  return writeText(tempRoot, fileName, JSON.stringify(value));
}

function writeOcrBenchmarkMetrics(
  tempRoot: string,
  value: {
    metrics?: Record<string, number>;
    status: string;
    threshold_results: Record<string, boolean>;
  },
) {
  return writeJson(tempRoot, "ocr-benchmark-metrics.json", {
    artifact: "ocr_benchmark_metrics_report",
    metric_counts: {},
    metrics: value.metrics ?? {},
    status: value.status,
    threshold_results: value.threshold_results,
  });
}

function writeText(tempRoot: string, fileName: string, value: string) {
  const filePath = path.join(tempRoot, fileName);
  writeFileSync(filePath, value, "utf8");
  return filePath;
}
