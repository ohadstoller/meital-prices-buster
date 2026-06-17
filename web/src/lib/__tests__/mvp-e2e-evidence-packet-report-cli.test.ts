import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const scriptPath = path.join(
  process.cwd(),
  "scripts/backend-readiness/mvp-e2e-evidence-packet-report.mjs",
);
const tempRoots: string[] = [];

afterEach(() => {
  for (const tempRoot of tempRoots.splice(0)) {
    rmSync(tempRoot, { force: true, recursive: true });
  }
});

describe("MVP E2E evidence packet report CLI", () => {
  it("keeps source, OCR, alias, import, and live-proof work blocked while exposing review packets", () => {
    const tempRoot = createTempRoot();
    const sourceImportReadinessPath = writeJson(tempRoot, "source-import-readiness.json", {
      artifact: "receipt_source_import_readiness_report",
      status: "blocked_no_new_safe_import_candidates",
      new_import_candidate_count: 0,
      new_import_candidate_codes: [],
      readiness_counts: {
        already_seeded_keep_existing: 2,
        blocked_one_chain_only: 1,
      },
      candidates: [
        {
          code: "884912129512",
          code_shape: "global_upca_shape",
          readiness_bucket: "already_seeded_keep_existing",
          decision_status: "already_seeded_keep_existing",
          existing_seed_source_code: true,
          found_selected_store_rows: 2,
          selected_store_rows_required: 2,
          receipt_row_count: 1,
          selected_store_matches: [
            {
              chain_key: "shufersal",
              found: true,
              item_name: "דגני קוקו פבלס 311 גרם",
              price: 26.9,
              price_update_date: "2024-12-23",
              source_file: "PriceFull-shufersal.gz",
              source_row_ref: "PriceFull-shufersal.gz#row=1&ItemCode=884912129512",
              store_ref: "store_shufersal",
            },
            {
              chain_key: "rami_levy",
              found: true,
              item_name: "קוקו פבלס דגני בוקר",
              price: 21.9,
              price_update_date: "2026-04-07",
              source_file: "PriceFull-rami.gz",
              source_row_ref: "PriceFull-rami.gz#row=2&ItemCode=884912129512",
              store_ref: "store_rami_levy",
            },
          ],
        },
        {
          code: "7290016272796",
          code_shape: "global_ean13_shape",
          readiness_bucket: "blocked_one_chain_only",
          decision_status: "rejected_or_blocked",
          existing_seed_source_code: false,
          found_selected_store_rows: 1,
          selected_store_rows_required: 2,
          receipt_row_count: 1,
          selected_store_matches: [
            {
              chain_key: "shufersal",
              found: false,
              item_name: null,
              price: null,
              price_update_date: null,
              source_file: "PriceFull-shufersal.gz",
              source_row_ref: null,
              store_ref: "store_shufersal",
            },
            {
              chain_key: "rami_levy",
              found: true,
              item_name: "נייר טואלט רמי לוי 3",
              price: 29.9,
              price_update_date: "2025-02-09",
              source_file: "PriceFull-rami.gz",
              source_row_ref: "PriceFull-rami.gz#row=3&ItemCode=7290016272796",
              store_ref: "store_rami_levy",
            },
          ],
        },
      ],
    });
    const ocrBenchmarkReportPath = writeJson(tempRoot, "ocr-benchmark.json", {
      artifact: "ocr_benchmark_ground_truth_report",
      status: "blocked_ground_truth_labels_incomplete",
      label_counts: {
        usable_redacted_receipts: 0,
        labeled_product_lines: 0,
        usable_redacted_receipts_with_labeled_product_lines: 0,
        product_lines_with_expected_price: 0,
        receipts_with_expected_total: 0,
        parser_feed_requests: 0,
      },
      capability_flags: {
        ocrBenchmarkAccepted: false,
        parserAccepted: false,
        mayFeedRuntimeMatchingFromBenchmark: false,
      },
      blockers: ["redacted_ground_truth_receipts_required"],
    });
    const ocrBenchmarkMetricsPath = writeOcrBenchmarkMetrics(tempRoot, {
      status: "blocked_metrics_not_computed",
      threshold_results: {},
    });
    const aliasEvaluatorPrepPath = writeJson(tempRoot, "alias-evaluator-prep.json", {
      artifact: "alias_evaluator_prep_report",
      status: "blocked_alias_candidates_review_only_not_evaluator_ready",
      review_candidates: [
        {
          row_id: "parsed_row_01",
          receipt_code: "884912129512",
          canonical_key: "cp_cocoa_pebbles_cereal_311g",
          canonical_name: "דגני בוקר קוקו פבלס 311 גרם",
          score: 0.8295,
          score_band: "review_candidate",
          may_auto_accept: false,
          may_activate_alias: false,
          may_match_runtime: false,
        },
      ],
      capability_flags: {
        mayAutoAcceptAliases: false,
        mayActivateAliases: false,
        mayMatchRuntime: false,
        mayEnableFuzzyMatching: false,
        mayWriteDb: false,
      },
      blockers: ["false_positive_evaluator_required_before_promotion"],
    });
    const promotionQueuePath = writeJson(tempRoot, "promotion-queue.json", {
      artifact: "mvp_e2e_promotion_queue_report",
      status: "blocked_valid_no_promotions_available",
      promotion_counts: {
        promotable_now: 0,
        blocked_now: 7,
      },
    });
    const railwaySourceStatusPath = writeJson(tempRoot, "railway-source-status.json", {
      artifact: "railway_github_source_status",
      status: "blocked_not_connected",
      project_id: "project-id",
      service_name: "web",
      environment_name: "production",
      cli_user_email: "manager@studiohess.org",
      source_repo: null,
      web_source: null,
      dashboard_attempt: {
        target_repo_visible: true,
        completed: false,
        blocked_reason: "github_sudo_passkey_confirmation_required_for_ohadstoller",
      },
      followup_attempt: {
        chrome_profile_reached_exact_url: true,
        chrome_completed: false,
        chrome_blocked_reason: "ERR_BLOCKED_BY_CLIENT_for_railway_com",
        railway_cli_readback_completed: false,
        railway_cli_blocked_reason: "invalid_grant_requires_railway_login",
      },
      auth_cleanup_attempt: {
        railway_login_browserless_started: true,
        one_time_activation_code_recorded: false,
        railway_cli_auth_refreshed: false,
      },
      capability_flags: {
        githubAutoDeployConnected: false,
      },
      blockers: ["railway_web_source_repo_null"],
    });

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
          "--promotion-queue",
          promotionQueuePath,
          "--railway-source-status",
          railwaySourceStatusPath,
        ],
        { cwd: process.cwd(), encoding: "utf8" },
      ),
    );

    expect(report).toMatchObject({
      artifact: "mvp_e2e_evidence_packet_report",
      status: "blocked_valid_evidence_packets_not_import_ready",
      railway_source_connection: {
        connected: false,
        source_repo: null,
        dashboard_attempt: {
          target_repo_visible: true,
          completed: false,
        },
        followup_attempt: {
          chrome_completed: false,
          railway_cli_readback_completed: false,
        },
        auth_cleanup_attempt: {
          railway_cli_auth_refreshed: false,
        },
      },
      source_review_packets: {
        status: "blocked_no_new_strict_import_candidates",
        summary: {
          already_seeded_two_chain_packets: 1,
          one_chain_official_source_packets: 1,
          strict_import_candidate_packets: 0,
        },
      },
      ocr_benchmark_labeling_packet: {
        status: "blocked_ground_truth_labels_incomplete",
        label_counts: {
          receipts_total: 0,
          usable_redacted_receipts: 0,
        },
        label_gap: {
          receipts_needed: 10,
          product_line_label_receipts_needed: 10,
          parser_feed_requests_allowed_now: 0,
        },
      },
      alias_source_review_packets: {
        review_candidate_count: 1,
        capability_flags: {
          mayActivateAliases: false,
          mayMatchRuntime: false,
        },
      },
      controlled_import_eligibility: {
        eligible: false,
        controlled_import_runnable: false,
        strict_import_review_available: false,
        strict_import_candidate_count: 0,
      },
      live_proof_eligibility: {
        eligible: false,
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
        mayRunControlledImport: false,
        mayPromoteBroadLiveProof: false,
        mayReviewOfficialSourcePackets: true,
        mayCollectOcrBenchmarkLabels: true,
        mayReviewAliasCandidates: true,
      },
    });

    expect(report.controlled_import_eligibility.blockers).toContain(
      "no_new_strict_import_candidates",
    );
    expect(report.live_proof_eligibility.blockers).toEqual([
      "controlled_import_not_runnable",
      "ocr_benchmark_not_accepted",
      "alias_activation_not_permitted",
      "promotion_queue_has_zero_promotable_items",
    ]);
    expect(report.source_review_packets.already_seeded_two_chain_packets[0].source_rows).toHaveLength(
      2,
    );
    expect(report.source_review_packets.one_chain_official_source_packets[0].source_rows).toHaveLength(
      1,
    );
    expect(report.source_review_packets.one_chain_official_source_packets[0]).toMatchObject({
      packet_decision: "keep_blocked_missing_chain_evidence_or_broader_official_strategy",
    });
  });

  it("keeps controlled import non-runnable even when strict import review candidates exist", () => {
    const tempRoot = createTempRoot();
    const sourceImportReadinessPath = writeJson(tempRoot, "source-import-readiness.json", {
      artifact: "receipt_source_import_readiness_report",
      status: "blocked_has_strict_import_review_candidates",
      readiness_counts: {
        ready_for_strict_seed_import_review: 1,
      },
      candidates: [
        {
          code: "7290000000000",
          code_shape: "global_ean13_shape",
          readiness_bucket: "ready_for_strict_seed_import_review",
          decision_status: "accepted_for_seed_expansion",
          existing_seed_source_code: false,
          found_selected_store_rows: 2,
          selected_store_rows_required: 2,
          receipt_row_count: 1,
          selected_store_matches: [
            {
              chain_key: "shufersal",
              found: true,
              item_name: "מועמד בדיקה",
              price: 10,
              price_update_date: "2026-06-17",
              source_file: "PriceFull-shufersal.gz",
              source_row_ref: "PriceFull-shufersal.gz#row=10&ItemCode=7290000000000",
              store_ref: "store_shufersal",
            },
            {
              chain_key: "rami_levy",
              found: true,
              item_name: "מועמד בדיקה",
              price: 9,
              price_update_date: "2026-06-17",
              source_file: "PriceFull-rami.gz",
              source_row_ref: "PriceFull-rami.gz#row=11&ItemCode=7290000000000",
              store_ref: "store_rami_levy",
            },
          ],
        },
      ],
    });
    const ocrBenchmarkReportPath = writeJson(tempRoot, "ocr-benchmark.json", {
      artifact: "ocr_benchmark_ground_truth_report",
      status: "blocked_ground_truth_labels_incomplete",
      label_counts: {
        receipts_total: 10,
        usable_redacted_receipts: 0,
        labeled_product_lines: 0,
        usable_redacted_receipts_with_labeled_product_lines: 0,
        product_lines_with_expected_price: 0,
        receipts_with_expected_total: 0,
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
      status: "blocked_no_alias_candidates_ready_for_evaluator",
      review_candidates: [],
      capability_flags: {
        mayAutoAcceptAliases: false,
        mayActivateAliases: false,
        mayMatchRuntime: false,
        mayEnableFuzzyMatching: false,
        mayWriteDb: false,
      },
    });
    const promotionQueuePath = writeJson(tempRoot, "promotion-queue.json", {
      artifact: "mvp_e2e_promotion_queue_report",
      status: "blocked_valid_no_promotions_available",
      promotion_counts: {
        promotable_now: 0,
        blocked_now: 7,
      },
    });
    const railwaySourceStatusPath = writeJson(tempRoot, "railway-source-status.json", {
      artifact: "railway_github_source_status",
      status: "blocked_not_connected",
      source_repo: null,
      web_source: null,
      capability_flags: {
        githubAutoDeployConnected: false,
      },
      blockers: ["railway_web_source_repo_null"],
    });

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
          "--promotion-queue",
          promotionQueuePath,
          "--railway-source-status",
          railwaySourceStatusPath,
        ],
        { cwd: process.cwd(), encoding: "utf8" },
      ),
    );

    expect(report).toMatchObject({
      artifact: "mvp_e2e_evidence_packet_report",
      status: "blocked_strict_import_evaluator_review_required",
      source_review_packets: {
        status: "strict_import_review_candidates_present",
        summary: {
          strict_import_candidate_packets: 1,
        },
        strict_import_candidates: [
          {
            code: "7290000000000",
            packet_decision: "strict_import_review_required_before_db_write",
          },
        ],
      },
      controlled_import_eligibility: {
        eligible: false,
        controlled_import_runnable: false,
        strict_import_review_available: true,
        strict_import_candidate_count: 1,
        blockers: ["strict_import_slice_required_before_db_writes"],
      },
      capability_flags: {
        mayWriteDb: false,
        mayImportSourceRows: false,
        mayImportStorePrices: false,
        mayRunControlledImport: false,
        mayPromoteBroadLiveProof: false,
      },
    });
    expect(report.live_proof_eligibility.blockers).toContain("controlled_import_not_runnable");
  });
});

function createTempRoot() {
  const tempRoot = mkdtempSync(path.join(tmpdir(), "meital-e2e-evidence-packet-"));
  tempRoots.push(tempRoot);
  return tempRoot;
}

function writeJson(tempRoot: string, fileName: string, value: unknown) {
  const filePath = path.join(tempRoot, fileName);
  writeFileSync(filePath, JSON.stringify(value), "utf8");
  return filePath;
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
