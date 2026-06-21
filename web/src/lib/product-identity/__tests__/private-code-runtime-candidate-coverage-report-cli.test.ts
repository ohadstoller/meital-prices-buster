import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import {
  createReportCliRunner,
  REPORT_CLI_TEST_TIMEOUT_MS,
} from "../../../../test-utils/report-cli";

const runCli = createReportCliRunner(
  "scripts/product-identity/private-code-runtime-candidate-coverage-report.ts",
);
const tempRoots: string[] = [];

afterEach(() => {
  for (const tempRoot of tempRoots.splice(0)) {
    rmSync(tempRoot, { force: true, recursive: true });
  }
});

describe(
  "private-code runtime candidate coverage report CLI",
  { timeout: REPORT_CLI_TEST_TIMEOUT_MS },
  () => {
    it("keeps private-code fuzzy candidates blocked when every top candidate is hard-gated", () => {
      const tempRoot = createTempRoot();
      const broaderSourcePath = writeJson(tempRoot, "broader-source.json", {
        artifact: "broader_source_evidence_inspection_report",
        capability_flags: failClosedBroaderFlags(),
        candidates: [
          {
            decision: { status: "blocked_private_or_non_global_code" },
            receipt_rows: [
              {
                receipt_id: "ignored_local_receipt_001",
                row_id: "parsed_row_01",
                code: "3833648",
                code_shape: "other_numeric_shape",
                line_total: 18.9,
                receipt_line_total: 18.9,
                receipt_quantity: 1,
                receipt_unit_price: 18.9,
                name: "שעועית לבנה 1 קג",
                matched_seed_source: false,
                unmatched_reason: "no_seed_source_match",
              },
            ],
          },
        ],
      });
      const offlineFuzzyPath = writeJson(tempRoot, "offline-fuzzy.json", {
        artifact: "offline_fuzzy_imported_catalog_report",
        capability_flags: failClosedOfflineFlags(),
        row_candidates: [
          {
            row_key: "ignored_local_receipt_001:parsed_row_01:3833648",
            receipt_id: "ignored_local_receipt_001",
            row_id: "parsed_row_01",
            code: "3833648",
            code_shape: "other_numeric_shape",
            parsed_name: "מבצע: שעועית לבנה 1 קג",
            normalized_name: "שעועית לבנה 1 קג",
            top_candidates: [
              blockedCandidate({
                canonicalKey: "cp_catalog_7290008343626",
                canonicalName: "פלאפל 1קג",
                hardGates: [
                  "token_overlap_too_low",
                  "private_code_without_chain_context",
                  "ambiguous_score_tie",
                ],
              }),
            ],
          },
        ],
      });

      const result = runCli([
        "--broader-source-evidence",
        broaderSourcePath,
        "--offline-fuzzy-report",
        offlineFuzzyPath,
      ]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(result.stderr).toBe("");
      expect(report).toMatchObject({
        artifact: "private_code_runtime_candidate_coverage_report",
        artifact_version: "1.1",
        status: "blocked_no_evaluator_ready_private_code_candidates",
        counts: {
          private_or_non_global_candidate_codes: 1,
          private_or_non_global_receipt_rows: 1,
          offline_rows_found: 1,
          rows_missing_chain_context: 1,
          rows_with_all_candidates_blocked: 1,
          rows_with_review_candidates: 0,
          private_code_hard_gate_candidate_pairs: 1,
          ambiguous_score_tie_candidate_pairs: 1,
          token_overlap_too_low_candidate_pairs: 1,
        },
        capability_flags: {
          mayActivateAliases: false,
          mayClaimArbitraryHebrewReceiptSupport: false,
          mayEnableFuzzyMatching: false,
          mayEnableRuntimeCandidateMatching: false,
          mayPromoteLiveProof: false,
          mayWriteDb: false,
        },
        next_required_data: {
          blocked_rows_by_required_input: {
            candidate_quality_improvement: 0,
            same_corpus_offline_fuzzy_row: 0,
            receipt_source_context: 1,
            source_review_evaluator_packet: 0,
          },
          primary_unlock: "receipt_source_context",
          safe_next_actions: ["collect_receipt_chain_or_store_context"],
          must_not_do: [
            "do_not_manually_enter_private_receipt_codes_as_product_truth",
            "do_not_treat_receipt_chain_or_store_context_as_product_identity",
            "do_not_activate_aliases_from_this_report",
            "do_not_enable_runtime_matching_from_this_report",
            "do_not_enable_fuzzy_matching_from_this_report",
            "do_not_write_db_rows_from_this_report",
            "do_not_claim_arbitrary_hebrew_receipt_support",
          ],
        },
      });
      expect(report.rows[0]).toMatchObject({
        receipt_code: "3833648",
        next_required_data: {
          evidence_role: "receipt_source_context_only_not_product_truth",
          required_input: "receipt_source_context",
          safe_next_action: "collect_receipt_chain_or_store_context",
        },
        source_context: {
          chain_context_available: false,
          receipt_code_scope: "private_or_non_global_code",
          runtime_candidate_allowed_by_report: false,
          source_context_required: true,
        },
        receipt_quantity: 1,
        receipt_unit_price: 18.9,
        decision: {
          status: "blocked_no_evaluator_ready_candidate",
          next_action: "keep_unmatched_or_filtered",
        },
      });
    });

    it("moves chain-independent review-only private-code candidates to evaluator packets", () => {
      const tempRoot = createTempRoot();
      const broaderSourcePath = writeJson(tempRoot, "broader-source.json", {
        artifact: "broader_source_evidence_inspection_report",
        capability_flags: failClosedBroaderFlags(),
        candidates: [
          {
            decision: { status: "blocked_private_or_non_global_code" },
            receipt_rows: [
              {
                receipt_id: "ignored_local_receipt_003",
                row_id: "parsed_row_01",
                code: "3834413",
                code_shape: "other_numeric_shape",
                name: "גל כביסה פרסיל 2.5 ליטר",
              },
            ],
          },
        ],
      });
      const offlineFuzzyPath = writeJson(tempRoot, "offline-fuzzy.json", {
        artifact: "offline_fuzzy_imported_catalog_report",
        capability_flags: failClosedOfflineFlags(),
        row_candidates: [
          {
            row_key: "ignored_local_receipt_003:parsed_row_01:3834413",
            receipt_id: "ignored_local_receipt_003",
            row_id: "parsed_row_01",
            code: "3834413",
            code_shape: "other_numeric_shape",
            parsed_name: "מבצע: גל כביסה פרסיל 2.5 ליטר",
            normalized_name: "גל כביסה פרסיל 25 ליטר",
            top_candidates: [
              reviewCandidate({
                canonicalKey: "cp_catalog_7290000000000",
                canonicalName: "גל כביסה פרסיל 2.5 ליטר",
              }),
            ],
          },
        ],
      });

      const result = runCli([
        "--broader-source-evidence",
        broaderSourcePath,
        "--offline-fuzzy-report",
        offlineFuzzyPath,
      ]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(report).toMatchObject({
        status: "review_only_private_code_candidates_present",
        counts: {
          rows_with_review_candidates: 1,
          rows_with_strong_review_candidates: 0,
        },
        next_required_data: {
          blocked_rows_by_required_input: {
            candidate_quality_improvement: 0,
            same_corpus_offline_fuzzy_row: 0,
            receipt_source_context: 0,
            source_review_evaluator_packet: 1,
          },
          primary_unlock: "source_review_evaluator_packet",
          safe_next_actions: ["prepare_separate_read_only_evaluator_packet"],
        },
      });
      expect(report.blockers).toContain("separate_evaluator_gate_required_for_review_candidates");
      expect(report.blockers).toContain("private_code_rows_require_chain_or_source_context");
      expect(report.rows[0].decision).toMatchObject({
        status: "review_only_private_code_candidate_present",
        next_action: "separate_evaluator_review_required",
      });
      expect(report.rows[0].next_required_data).toMatchObject({
        evidence_role: "evaluator_packet_only",
        required_input: "source_review_evaluator_packet",
        safe_next_action: "prepare_separate_read_only_evaluator_packet",
      });
      expect(report.rows[0].top_candidates[0]).toMatchObject({
        may_match_runtime: false,
        may_enable_fuzzy_matching: false,
        may_activate_alias: false,
      });
    });

    it("propagates receipt chain context for private-code rows without enabling runtime matching", () => {
      const tempRoot = createTempRoot();
      const broaderSourcePath = writeJson(tempRoot, "broader-source.json", {
        artifact: "broader_source_evidence_inspection_report",
        capability_flags: failClosedBroaderFlags(),
        candidates: [
          {
            decision: { status: "blocked_private_or_non_global_code" },
            receipt_rows: [
              {
                receipt_id: "ignored_local_receipt_005",
                row_id: "parsed_row_01",
                code: "2118195",
                code_shape: "other_numeric_shape",
                name: "ליפטון ילו לייבל100ש1.5*",
                receipt_chain_key: "rami_levy",
                receipt_chain_context_source: "receipt_header",
              },
            ],
          },
        ],
      });
      const offlineFuzzyPath = writeJson(tempRoot, "offline-fuzzy.json", {
        artifact: "offline_fuzzy_imported_catalog_report",
        capability_flags: failClosedOfflineFlags(),
        row_candidates: [
          {
            row_key: "ignored_local_receipt_005:parsed_row_01:2118195",
            receipt_id: "ignored_local_receipt_005",
            row_id: "parsed_row_01",
            code: "2118195",
            code_shape: "other_numeric_shape",
            parsed_name: "ליפטון ילו לייבל100ש1.5*",
            normalized_name: "ליפטון ילו לייבל 100 15",
            top_candidates: [
              blockedCandidate({
                canonicalKey: "cp_catalog_7290000000001",
                canonicalName: "ליפטון ילו לייבל 100 שקיקים",
                hardGates: ["private_code_without_chain_context"],
              }),
            ],
          },
        ],
      });

      const result = runCli([
        "--broader-source-evidence",
        broaderSourcePath,
        "--offline-fuzzy-report",
        offlineFuzzyPath,
      ]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(report).toMatchObject({
        status: "blocked_no_evaluator_ready_private_code_candidates",
        counts: {
          rows_missing_chain_context: 0,
          rows_with_chain_context: 1,
        },
        next_required_data: {
          blocked_rows_by_required_input: {
            candidate_quality_improvement: 1,
          },
          primary_unlock: "candidate_quality_improvement",
        },
        capability_flags: {
          mayEnableFuzzyMatching: false,
          mayEnableRuntimeCandidateMatching: false,
          mayWriteDb: false,
        },
      });
      expect(report.blockers).not.toContain("private_code_rows_require_chain_or_source_context");
      expect(report.blockers).not.toContain("private_code_rows_require_store_context");
      expect(report.rows[0]).toMatchObject({
        source_context: {
          chain_context_available: true,
          receipt_chain_context_source: "receipt_header",
          receipt_chain_key: "rami_levy",
          receipt_code_scope: "private_or_non_global_code",
          runtime_candidate_allowed_by_report: false,
          source_context_required: true,
        },
      });
      expect(report.rows[0].decision.blockers).not.toContain(
        "private_code_without_store_context",
      );
      expect(report.rows[0].decision.blockers).not.toContain(
        "private_code_without_chain_context",
      );
      expect(report.rows[0].next_required_data).toMatchObject({
        evidence_role: "offline_scoring_refresh_only",
        required_input: "candidate_quality_improvement",
        safe_next_action: "improve_parser_or_source_context_before_runtime_use",
      });
    });

    it("asks for the same-corpus offline fuzzy row when coverage is stale", () => {
      const tempRoot = createTempRoot();
      const broaderSourcePath = writeJson(tempRoot, "broader-source.json", {
        artifact: "broader_source_evidence_inspection_report",
        capability_flags: failClosedBroaderFlags(),
        candidates: [
          {
            decision: { status: "blocked_private_or_non_global_code" },
            receipt_rows: [
              {
                receipt_id: "ignored_local_receipt_009",
                row_id: "parsed_row_01",
                code: "3839999",
                code_shape: "other_numeric_shape",
                name: "מוצר בלי שורת סקור",
              },
            ],
          },
        ],
      });
      const offlineFuzzyPath = writeJson(tempRoot, "offline-fuzzy.json", {
        artifact: "offline_fuzzy_imported_catalog_report",
        capability_flags: failClosedOfflineFlags(),
        row_candidates: [],
      });

      const result = runCli([
        "--broader-source-evidence",
        broaderSourcePath,
        "--offline-fuzzy-report",
        offlineFuzzyPath,
      ]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(report.next_required_data).toMatchObject({
        blocked_rows_by_required_input: {
          same_corpus_offline_fuzzy_row: 1,
        },
        primary_unlock: "same_corpus_offline_fuzzy_row",
        safe_next_actions: ["rerun_offline_fuzzy_for_same_corpus"],
      });
      expect(report.rows[0]).toMatchObject({
        decision: {
          next_action: "regenerate_offline_fuzzy_report_for_same_corpus",
          status: "blocked_no_offline_fuzzy_row",
        },
        next_required_data: {
          evidence_role: "offline_scoring_refresh_only",
          required_input: "same_corpus_offline_fuzzy_row",
          safe_next_action: "rerun_offline_fuzzy_for_same_corpus",
        },
      });
    });

    it("keeps stale same-corpus coverage ahead of composite-line classification", () => {
      const tempRoot = createTempRoot();
      const broaderSourcePath = writeJson(tempRoot, "broader-source.json", {
        artifact: "broader_source_evidence_inspection_report",
        capability_flags: failClosedBroaderFlags(),
        candidates: [
          {
            decision: { status: "blocked_private_or_non_global_code" },
            receipt_rows: [
              {
                receipt_id: "ignored_local_receipt_009",
                row_id: "parsed_row_02",
                code: "3839998",
                code_shape: "other_numeric_shape",
                name: "עגבניות מרוסק/מחית/חומוס",
              },
            ],
          },
        ],
      });
      const offlineFuzzyPath = writeJson(tempRoot, "offline-fuzzy.json", {
        artifact: "offline_fuzzy_imported_catalog_report",
        capability_flags: failClosedOfflineFlags(),
        row_candidates: [],
      });

      const result = runCli([
        "--broader-source-evidence",
        broaderSourcePath,
        "--offline-fuzzy-report",
        offlineFuzzyPath,
      ]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(report.next_required_data).toMatchObject({
        blocked_rows_by_required_input: {
          same_corpus_offline_fuzzy_row: 1,
          composite_receipt_line_resolution: 0,
        },
        largest_blocker_bucket: "same_corpus_offline_fuzzy_row",
        primary_unlock: "same_corpus_offline_fuzzy_row",
        safe_next_actions: ["rerun_offline_fuzzy_for_same_corpus"],
      });
      expect(report.rows[0]).toMatchObject({
        decision: {
          blockers: ["offline_fuzzy_report_missing_matching_receipt_row"],
          next_action: "regenerate_offline_fuzzy_report_for_same_corpus",
          status: "blocked_no_offline_fuzzy_row",
        },
        next_required_data: {
          required_input: "same_corpus_offline_fuzzy_row",
          safe_next_action: "rerun_offline_fuzzy_for_same_corpus",
        },
      });
    });

    it("surfaces review-only candidates for evaluator packets after selected-store context exists", () => {
      const tempRoot = createTempRoot();
      const broaderSourcePath = writeJson(tempRoot, "broader-source.json", {
        artifact: "broader_source_evidence_inspection_report",
        capability_flags: failClosedBroaderFlags(),
        candidates: [
          {
            decision: { status: "blocked_private_or_non_global_code" },
            receipt_rows: [
              {
                receipt_id: "ignored_local_receipt_010",
                row_id: "parsed_row_01",
                code: "3834413",
                code_shape: "other_numeric_shape",
                name: "גל כביסה פרסיל 2.5 ליטר",
                receipt_chain_key: "shufersal",
                receipt_store_ref: "179",
              },
            ],
          },
        ],
      });
      const offlineFuzzyPath = writeJson(tempRoot, "offline-fuzzy.json", {
        artifact: "offline_fuzzy_imported_catalog_report",
        capability_flags: failClosedOfflineFlags(),
        row_candidates: [
          {
            row_key: "ignored_local_receipt_010:parsed_row_01:3834413",
            receipt_id: "ignored_local_receipt_010",
            row_id: "parsed_row_01",
            code: "3834413",
            code_shape: "other_numeric_shape",
            parsed_name: "גל כביסה פרסיל 2.5 ליטר",
            normalized_name: "גל כביסה פרסיל 25 ליטר",
            chain_key: "shufersal",
            store_ref: "179",
            top_candidates: [
              reviewCandidate({
                canonicalKey: "cp_catalog_7290000000000",
                canonicalName: "גל כביסה פרסיל 2.5 ליטר",
              }),
            ],
          },
        ],
      });

      const result = runCli([
        "--broader-source-evidence",
        broaderSourcePath,
        "--offline-fuzzy-report",
        offlineFuzzyPath,
      ]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(report.next_required_data).toMatchObject({
        blocked_rows_by_required_input: {
          receipt_source_context: 0,
          source_review_evaluator_packet: 1,
        },
        primary_unlock: "source_review_evaluator_packet",
        safe_next_actions: ["prepare_separate_read_only_evaluator_packet"],
      });
      expect(report.rows[0].source_context).toMatchObject({
        chain_context_available: true,
        store_context_available: true,
      });
      expect(report.rows[0].next_required_data).toMatchObject({
        evidence_role: "evaluator_packet_only",
        required_input: "source_review_evaluator_packet",
        safe_next_action: "prepare_separate_read_only_evaluator_packet",
      });
    });

    it("routes slash-separated composite receipt labels to parser split or filter work", () => {
      const tempRoot = createTempRoot();
      const broaderSourcePath = writeJson(tempRoot, "broader-source.json", {
        artifact: "broader_source_evidence_inspection_report",
        capability_flags: failClosedBroaderFlags(),
        candidates: [
          {
            decision: { status: "blocked_private_or_non_global_code" },
            receipt_rows: [
              {
                receipt_id: "ignored_local_receipt_011",
                row_id: "parsed_row_01",
                code: "3290801",
                code_shape: "other_numeric_shape",
                name: "קוקטייל זיתים/מרוקאי/חרוזית 27",
                receipt_chain_key: "shufersal",
              },
            ],
          },
        ],
      });
      const offlineFuzzyPath = writeJson(tempRoot, "offline-fuzzy.json", {
        artifact: "offline_fuzzy_imported_catalog_report",
        capability_flags: failClosedOfflineFlags(),
        row_candidates: [
          {
            row_key: "ignored_local_receipt_011:parsed_row_01:3290801",
            receipt_id: "ignored_local_receipt_011",
            row_id: "parsed_row_01",
            code: "3290801",
            code_shape: "other_numeric_shape",
            parsed_name: "קוקטייל זיתים/מרוקאי/חרוזית 27",
            normalized_name: "קוקטייל זיתים מרוקאי חרוזית 27",
            chain_key: "shufersal",
            top_candidates: [
              blockedCandidate({
                canonicalKey: "cp_catalog_7290119772544",
                canonicalName: "שוופס קוקטייל לימונערק",
                hardGates: ["token_overlap_too_low", "ambiguous_score_tie"],
              }),
            ],
          },
        ],
      });

      const result = runCli([
        "--broader-source-evidence",
        broaderSourcePath,
        "--offline-fuzzy-report",
        offlineFuzzyPath,
      ]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(report.next_required_data).toMatchObject({
        blocked_rows_by_required_input: {
          composite_receipt_line_resolution: 1,
        },
        largest_blocker_bucket: "composite_receipt_line_resolution",
        primary_unlock: "composite_receipt_line_resolution",
        safe_next_actions: ["split_or_filter_composite_receipt_line"],
      });
      expect(report.rows[0]).toMatchObject({
        decision: {
          blockers: expect.arrayContaining([
            "composite_or_option_receipt_line",
            "runtime_matching_not_enabled_by_this_report",
          ]),
          next_action: "keep_unmatched_or_filtered",
          status: "blocked_no_evaluator_ready_candidate",
        },
        next_required_data: {
          evidence_role: "receipt_line_quality_only",
          required_input: "composite_receipt_line_resolution",
          safe_next_action: "split_or_filter_composite_receipt_line",
        },
      });
      expect(report.rows[0].top_candidates[0]).toMatchObject({
        may_match_runtime: false,
        may_enable_fuzzy_matching: false,
        may_activate_alias: false,
      });
    });

    it("fails closed if an input report advertises writable or runtime capabilities", () => {
      const tempRoot = createTempRoot();
      const broaderSourcePath = writeJson(tempRoot, "broader-source.json", {
        artifact: "broader_source_evidence_inspection_report",
        capability_flags: {
          ...failClosedBroaderFlags(),
          dbWritesAllowed: true,
        },
        candidates: [],
      });
      const offlineFuzzyPath = writeJson(tempRoot, "offline-fuzzy.json", {
        artifact: "offline_fuzzy_imported_catalog_report",
        capability_flags: failClosedOfflineFlags(),
        row_candidates: [],
      });

      const result = runCli([
        "--broader-source-evidence",
        broaderSourcePath,
        "--offline-fuzzy-report",
        offlineFuzzyPath,
      ]);

      expect(result.status).not.toBe(0);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain("dbWritesAllowed must be false");
    });

    it("fails closed if broader evidence used manual product entry", () => {
      const tempRoot = createTempRoot();
      const broaderSourcePath = writeJson(tempRoot, "broader-source.json", {
        artifact: "broader_source_evidence_inspection_report",
        capability_flags: {
          ...failClosedBroaderFlags(),
          manualProductEntryUsed: true,
        },
        candidates: [],
      });
      const offlineFuzzyPath = writeJson(tempRoot, "offline-fuzzy.json", {
        artifact: "offline_fuzzy_imported_catalog_report",
        capability_flags: failClosedOfflineFlags(),
        row_candidates: [],
      });

      const result = runCli([
        "--broader-source-evidence",
        broaderSourcePath,
        "--offline-fuzzy-report",
        offlineFuzzyPath,
      ]);

      expect(result.status).not.toBe(0);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain("manualProductEntryUsed must be false");
    });

    it("fails closed if an offline candidate advertises runtime matching capability", () => {
      const tempRoot = createTempRoot();
      const broaderSourcePath = writeJson(tempRoot, "broader-source.json", {
        artifact: "broader_source_evidence_inspection_report",
        capability_flags: failClosedBroaderFlags(),
        candidates: [
          {
            decision: { status: "blocked_private_or_non_global_code" },
            receipt_rows: [
              {
                receipt_id: "ignored_local_receipt_001",
                row_id: "parsed_row_01",
                code: "3833648",
                code_shape: "other_numeric_shape",
                name: "שעועית לבנה 1 קג",
              },
            ],
          },
        ],
      });
      const badCandidate = blockedCandidate({
        canonicalKey: "cp_catalog_7290008343626",
        canonicalName: "פלאפל 1קג",
        hardGates: ["private_code_without_chain_context"],
      });
      const offlineFuzzyPath = writeJson(tempRoot, "offline-fuzzy.json", {
        artifact: "offline_fuzzy_imported_catalog_report",
        capability_flags: failClosedOfflineFlags(),
        row_candidates: [
          {
            row_key: "ignored_local_receipt_001:parsed_row_01:3833648",
            receipt_id: "ignored_local_receipt_001",
            row_id: "parsed_row_01",
            code: "3833648",
            code_shape: "other_numeric_shape",
            parsed_name: "מבצע: שעועית לבנה 1 קג",
            normalized_name: "שעועית לבנה 1 קג",
            top_candidates: [
              {
                ...badCandidate,
                may_match_runtime: true,
              },
            ],
          },
        ],
      });

      const result = runCli([
        "--broader-source-evidence",
        broaderSourcePath,
        "--offline-fuzzy-report",
        offlineFuzzyPath,
      ]);

      expect(result.status).not.toBe(0);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain("may_match_runtime must be false");
    });
  },
);

function createTempRoot() {
  const tempRoot = mkdtempSync(path.join(tmpdir(), "meital-private-code-coverage-"));
  tempRoots.push(tempRoot);
  return tempRoot;
}

function writeJson(tempRoot: string, fileName: string, value: unknown) {
  const filePath = path.join(tempRoot, fileName);
  writeFileSync(filePath, JSON.stringify(value), "utf8");
  return filePath;
}

function failClosedBroaderFlags() {
  return {
    aliasActivationAllowed: false,
    broadLiveProofAllowed: false,
    dbWritesAllowed: false,
    evaluatorPromotionAllowed: false,
    fuzzyMatchingAllowed: false,
    manualProductEntryUsed: false,
    ocrBenchmarkAccepted: false,
    sourceRowsAcceptedByThisReport: false,
    storePriceImportAllowed: false,
  };
}

function failClosedOfflineFlags() {
  return {
    mayAutoAcceptAliases: false,
    mayActivateAliases: false,
    mayMatchRuntime: false,
    mayEnableFuzzyMatching: false,
    mayWriteDb: false,
    mayPromoteLiveProof: false,
  };
}

function blockedCandidate({
  canonicalKey,
  canonicalName,
  hardGates,
}: {
  canonicalKey: string;
  canonicalName: string;
  hardGates: string[];
}) {
  return candidate({
    canonicalKey,
    canonicalName,
    hardGates,
    scoreBand: "blocked",
  });
}

function reviewCandidate({
  canonicalKey,
  canonicalName,
}: {
  canonicalKey: string;
  canonicalName: string;
}) {
  return candidate({
    canonicalKey,
    canonicalName,
    hardGates: ["private_code_without_chain_context"],
    scoreBand: "review_candidate",
  });
}

function candidate({
  canonicalKey,
  canonicalName,
  hardGates,
  scoreBand,
}: {
  canonicalKey: string;
  canonicalName: string;
  hardGates: string[];
  scoreBand: string;
}) {
  return {
    pair_id: `private-code->${canonicalKey}`,
    canonical_product_id: "101",
    canonical_key: canonicalKey,
    canonical_name: canonicalName,
    barcode_aliases: ["7290000000000"],
    current_price_count: 2,
    source_row_count: 2,
    score: scoreBand === "blocked" ? 0.41 : 0.88,
    score_band: scoreBand,
    hard_gates: hardGates,
    blockers: ["offline_scoring_only_not_runtime_match"],
    may_auto_accept: false,
    may_activate_alias: false,
    may_match_runtime: false,
    may_enable_fuzzy_matching: false,
  };
}
