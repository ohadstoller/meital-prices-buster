import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import {
  createReportCliRunner,
  REPORT_CLI_TEST_TIMEOUT_MS,
} from "../../../../test-utils/report-cli";

const runCli = createReportCliRunner(
  "scripts/product-identity/guardrail-ready-runtime-candidate-smoke-report.ts",
);
const tempRoots: string[] = [];

afterEach(() => {
  for (const tempRoot of tempRoots.splice(0)) {
    rmSync(tempRoot, { force: true, recursive: true });
  }
});

describe(
  "guardrail ready runtime candidate smoke report CLI",
  { timeout: REPORT_CLI_TEST_TIMEOUT_MS },
  () => {
    it("smokes guardrail-passed missing-code name candidates without enabling broad runtime matching", () => {
      const tempRoot = createTempRoot();
      const evaluatorPath = writeJson(
        tempRoot,
        "unsupported-code-name-evaluator.json",
        evaluatorReport({
          evaluatedRows: [
            evaluatedRow({
              receiptCode: null,
              rowKey: "ignored_local_receipt_003:parsed_row_01:missing_code",
            }),
          ],
        }),
      );

      const result = runCli([
        "--unsupported-name-candidate-evaluator-report",
        evaluatorPath,
        "--format=json",
      ]);

      expect(result.status).toBe(0);
      expect(result.stderr).toBe("");
      const report = JSON.parse(result.stdout);
      expect(report).toMatchObject({
        artifact: "guardrail_ready_runtime_candidate_smoke_report",
        status: "passed_runtime_candidate_smoke",
        counts: {
          evaluator_rows: 1,
          runtime_candidate_matches: 1,
          runtime_candidate_unmatched_rows: 0,
          customer_facing_cheaper_rows: 0,
        },
        capability_flags: {
          mayActivateAliases: false,
          mayClaimArbitraryHebrewReceiptSupport: false,
          mayEnableBroadFuzzyMatching: false,
          mayEnableRuntimeCandidateMatchingByDefault: false,
          mayPromoteLiveProof: false,
          mayWriteDb: false,
        },
        runtime_smoke_contract: {
          explicit_runtime_flags_used: true,
          live_price_comparison_disabled: true,
          smoke_does_not_count_as_corpus_majority_match: true,
        },
      });
      expect(report.rows).toEqual([
        expect.objectContaining({
          offline_row_key: "ignored_local_receipt_003:parsed_row_01:missing_code",
          receipt_code: null,
          smoke_status: "matched_runtime_candidate",
          match_type: "runtime_candidate",
          diagnostic: expect.objectContaining({
            status: "found_stale_or_no_comparable_price",
            reason: "matched_without_live_price_comparison",
          }),
        }),
      ]);
      expect(report.blockers).toEqual(
        expect.arrayContaining([
          "runtime_candidate_smoke_is_read_only",
          "runtime_candidate_matching_not_enabled_by_default",
          "corpus_majority_gate_requires_separate_match_rate_rerun",
        ]),
      );
    });

    it("fails closed for private-code rows that still require exact source evidence", () => {
      const tempRoot = createTempRoot();
      const evaluatorPath = writeJson(
        tempRoot,
        "unsupported-code-name-evaluator.json",
        evaluatorReport({
          evaluatedRows: [
            evaluatedRow({
              receiptCode: "3834413",
              rowKey: "ignored_local_receipt_003:parsed_row_01:3834413",
            }),
          ],
        }),
      );

      const result = runCli([
        "--unsupported-name-candidate-evaluator-report",
        evaluatorPath,
        "--format=json",
      ]);

      expect(result.status).toBe(0);
      expect(result.stderr).toBe("");
      const report = JSON.parse(result.stdout);
      expect(report).toMatchObject({
        artifact: "guardrail_ready_runtime_candidate_smoke_report",
        status: "failed_runtime_candidate_smoke",
        counts: {
          evaluator_rows: 1,
          runtime_candidate_matches: 0,
          runtime_candidate_unmatched_rows: 1,
          customer_facing_cheaper_rows: 0,
        },
      });
      expect(report.rows).toEqual([
        expect.objectContaining({
          offline_row_key: "ignored_local_receipt_003:parsed_row_01:3834413",
          receipt_code: "3834413",
          smoke_status: "runtime_candidate_not_matched",
          match_type: null,
          diagnostic: expect.objectContaining({
            status: "no_safe_match",
            reason: "no_seed_source_match",
          }),
        }),
      ]);
    });

    it("fails closed when evaluator guardrail evidence is not clean", () => {
      const tempRoot = createTempRoot();
      const evaluatorPath = writeJson(
        tempRoot,
        "unsupported-code-name-evaluator.json",
        evaluatorReport({
          evaluatedRows: [evaluatedRow({})],
          status: "blocked_guardrail_failures_present",
          guardrail: {
            status: "guardrail_failed",
            counts: {
              falseNegatives: 0,
              falsePositives: 1,
              totalCases: 2,
              trueNegativeBlocks: 0,
              truePositiveMatches: 1,
              wrongCanonicalMatches: 0,
            },
          },
        }),
      );

      const result = runCli([
        "--unsupported-name-candidate-evaluator-report",
        evaluatorPath,
        "--format=json",
      ]);

      expect(result.status).toBe(0);
      const report = JSON.parse(result.stdout);
      expect(report).toMatchObject({
        status: "blocked_guardrail_evidence_not_clean",
        counts: {
          evaluator_rows: 1,
          runtime_candidate_matches: 0,
        },
      });
      expect(report.blockers).toContain("guardrail_false_positive_or_wrong_canonical");
    });
  },
);

function createTempRoot() {
  const tempRoot = mkdtempSync(
    path.join(tmpdir(), "meital-guardrail-runtime-smoke-"),
  );
  tempRoots.push(tempRoot);
  return tempRoot;
}

function writeJson(tempRoot: string, fileName: string, value: unknown) {
  const filePath = path.join(tempRoot, fileName);
  writeFileSync(filePath, JSON.stringify(value), "utf8");
  return filePath;
}

function evaluatorReport({
  evaluatedRows,
  guardrail = {
    status: "guardrail_passed",
    counts: {
      falseNegatives: 0,
      falsePositives: 0,
      totalCases: 2,
      trueNegativeBlocks: 1,
      truePositiveMatches: 1,
      wrongCanonicalMatches: 0,
    },
  },
  status = "blocked_guardrails_ready_runtime_smoke_required",
}: {
  evaluatedRows: ReturnType<typeof evaluatedRow>[];
  guardrail?: {
    status: "guardrail_failed" | "guardrail_passed";
    counts: {
      falseNegatives: number;
      falsePositives: number;
      totalCases: number;
      trueNegativeBlocks: number;
      truePositiveMatches: number;
      wrongCanonicalMatches: number;
    };
  };
  status?: string;
}) {
  return {
    artifact: "unsupported_code_name_candidate_evaluator_report",
    artifact_version: "1.0",
    blockers: [
      "unsupported_code_name_candidate_evaluator_report_is_read_only",
      "local_ocr_browser_smoke_required_before_runtime_use",
    ],
    capability_flags: failClosedFlags(),
    counts: {
      global_code_rows_excluded: 0,
      guardrail_cases: guardrail.counts.totalCases,
      input_rows: evaluatedRows.length,
      negative_guardrail_cases: guardrail.counts.trueNegativeBlocks,
      positive_guardrail_cases: guardrail.counts.truePositiveMatches,
      unsupported_candidate_rows: evaluatedRows.length,
    },
    evaluated_rows: evaluatedRows,
    generated_at: "2026-06-21T00:00:00.000Z",
    guardrail,
    guardrail_contract: {
      guardrail_capability_flags_are_readiness_only: true,
      local_ocr_browser_smoke_required_before_runtime_use: true,
      top_level_capability_flags_are_authoritative: true,
    },
    input_refs: {
      offline_fuzzy_report_ref: "docs/data/offline-fuzzy-test.json",
    },
    status,
  };
}

function failClosedFlags() {
  return {
    mayActivateAliases: false,
    mayClaimArbitraryHebrewReceiptSupport: false,
    mayEnableFuzzyMatching: false,
    mayEnableRuntimeCandidateMatching: false,
    mayPromoteLiveProof: false,
    mayWriteDb: false,
  };
}

function evaluatedRow({
  receiptCode = "3834413",
  rowKey = "ignored_local_receipt_003:parsed_row_01:3834413",
}: {
  receiptCode?: string | null;
  rowKey?: string;
}) {
  return {
    guardrail_case_ids: [
      "unsupported-positive-private-code-1-cp_catalog_laundry_gel",
      "unsupported-negative-near-miss-1-cp_catalog_laundry_color",
    ],
    line_total: 29.9,
    normalized_name: "גל כביסה פרסיל 2.5 ליטר",
    offline_row_key: rowKey,
    receipt_code: receiptCode,
    receipt_code_shape: receiptCode ? "other_numeric_shape" : "missing_code",
    receipt_id: "ignored_local_receipt_003",
    row_id: "parsed_row_01",
    top_name_candidate: {
      barcode_aliases: ["7290016509786"],
      canonical_key: "cp_catalog_laundry_gel",
      canonical_name: "גל כביסה פרסיל 2.5 ליטר",
      current_price_count: 1,
      score: 0.84,
      score_band: "review_candidate",
      source_row_count: 1,
    },
  };
}
