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
        label_gap: {
          receipts_needed: 10,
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
      "controlled_import_not_eligible",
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
