import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import {
  createReportCliRunner,
  REPORT_CLI_TEST_TIMEOUT_MS,
} from "../../../../test-utils/report-cli";

const runCli = createReportCliRunner(
  "scripts/product-identity/private-code-source-independent-evaluator-report.ts",
);
const tempRoots: string[] = [];

afterEach(() => {
  for (const tempRoot of tempRoots.splice(0)) {
    rmSync(tempRoot, { force: true, recursive: true });
  }
});

describe(
  "private-code source-independent evaluator handoff report CLI",
  { timeout: REPORT_CLI_TEST_TIMEOUT_MS },
  () => {
    it("maps private-code review candidates to evaluator guardrails without enabling runtime matching", () => {
      const tempRoot = createTempRoot();
      const coveragePath = writeJson(tempRoot, "coverage.json", coverageReport({
        rows: [reviewCandidateCoverageRow()],
      }));
      const evaluatorPath = writeJson(tempRoot, "evaluator.json", evaluatorReport());

      const result = runCli([
        "--private-code-coverage",
        coveragePath,
        "--unsupported-code-name-evaluator",
        evaluatorPath,
        "--format=json",
      ]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(result.stderr).toBe("");
      expect(report).toMatchObject({
        artifact: "private_code_source_independent_evaluator_handoff_report",
        status: "blocked_evaluator_ready_runtime_smoke_required",
        counts: {
          private_review_candidate_rows: 1,
          evaluator_mapped_review_rows: 1,
          evaluator_missing_review_rows: 0,
          evaluator_wrong_candidate_rows: 0,
          guardrail_cases: 6,
          guardrail_false_positives: 0,
          guardrail_wrong_canonical_matches: 0,
          guardrail_true_positive_matches: 2,
          guardrail_true_negative_blocks: 4,
        },
        capability_flags: failClosedFlags(),
      });
      expect(report.blockers).toEqual(
        expect.arrayContaining([
          "private_receipt_code_ignored_as_source_truth",
          "receipt_chain_or_store_context_not_product_identity",
          "runtime_candidate_matching_not_enabled_by_this_report",
          "local_ocr_browser_smoke_required_before_runtime_use",
        ]),
      );
      expect(report.rows[0]).toMatchObject({
        evaluator_status: "evaluator_guardrails_passed_runtime_smoke_required",
        offline_row_key: "ignored_local_receipt_003:parsed_row_01:3834413",
        source_context: {
          chain_context_available: true,
          store_context_available: false,
        },
        top_source_independent_candidate: {
          canonical_key: "cp_catalog_search_single_shufersal_179_7290016509786",
          canonical_name: "גל כביסה פרסיל 2.5 ליטר",
        },
      });
    });

    it("blocks when a private-code review candidate is missing from the evaluator", () => {
      const tempRoot = createTempRoot();
      const coveragePath = writeJson(tempRoot, "coverage.json", coverageReport({
        rows: [reviewCandidateCoverageRow()],
      }));
      const evaluatorPath = writeJson(tempRoot, "evaluator.json", evaluatorReport({
        evaluatedRows: [],
      }));

      const result = runCli([
        "--private-code-coverage",
        coveragePath,
        "--unsupported-code-name-evaluator",
        evaluatorPath,
      ]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(report).toMatchObject({
        status: "blocked_evaluator_missing_private_review_candidates",
        counts: {
          evaluator_missing_review_rows: 1,
          evaluator_mapped_review_rows: 0,
        },
      });
      expect(report.blockers).toContain("private_review_candidates_missing_from_evaluator");
      expect(report.rows[0]).toMatchObject({
        evaluator_status: "missing_from_evaluator",
      });
    });

    it("blocks when the evaluator maps the row to a different canonical candidate", () => {
      const tempRoot = createTempRoot();
      const coveragePath = writeJson(tempRoot, "coverage.json", coverageReport({
        rows: [reviewCandidateCoverageRow()],
      }));
      const evaluatorPath = writeJson(tempRoot, "evaluator.json", evaluatorReport({
        evaluatedRows: [
          evaluatorRow({
            canonicalKey: "cp_wrong_laundry_product",
          }),
        ],
      }));

      const result = runCli([
        "--private-code-coverage",
        coveragePath,
        "--unsupported-code-name-evaluator",
        evaluatorPath,
      ]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(report).toMatchObject({
        status: "blocked_evaluator_candidate_mismatch_present",
        counts: {
          evaluator_wrong_candidate_rows: 1,
        },
      });
      expect(report.blockers).toContain("private_review_candidate_evaluator_mismatch");
      expect(report.rows[0]).toMatchObject({
        evaluator_status: "wrong_evaluator_candidate",
      });
    });

    it("blocks when evaluator guardrails fail", () => {
      const tempRoot = createTempRoot();
      const coveragePath = writeJson(tempRoot, "coverage.json", coverageReport({
        rows: [reviewCandidateCoverageRow()],
      }));
      const evaluatorPath = writeJson(tempRoot, "evaluator.json", evaluatorReport({
        guardrailStatus: "guardrail_failed",
        falsePositives: 1,
      }));

      const result = runCli([
        "--private-code-coverage",
        coveragePath,
        "--unsupported-code-name-evaluator",
        evaluatorPath,
      ]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(report).toMatchObject({
        status: "blocked_guardrail_failures_present",
        counts: {
          guardrail_false_positives: 1,
        },
      });
      expect(report.blockers).toContain("guardrail_false_positive_or_wrong_canonical");
    });

    it("calculates gate counts before limiting displayed rows", () => {
      const tempRoot = createTempRoot();
      const secondCoverageRow = reviewCandidateCoverageRow({
        offlineRowKey: "ignored_local_receipt_003:parsed_row_02:3834414",
        receiptCode: "3834414",
      });
      const coveragePath = writeJson(tempRoot, "coverage.json", coverageReport({
        rows: [reviewCandidateCoverageRow(), secondCoverageRow],
      }));
      const evaluatorPath = writeJson(tempRoot, "evaluator.json", evaluatorReport({
        evaluatedRows: [evaluatorRow()],
      }));

      const result = runCli([
        "--private-code-coverage",
        coveragePath,
        "--unsupported-code-name-evaluator",
        evaluatorPath,
        "--max-rows",
        "1",
      ]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(report).toMatchObject({
        status: "blocked_evaluator_missing_private_review_candidates",
        counts: {
          private_review_candidate_rows: 2,
          evaluator_mapped_review_rows: 1,
          evaluator_missing_review_rows: 1,
        },
      });
      expect(report.rows).toHaveLength(1);
    });

    it("fails closed when an upstream report advertises runtime matching", () => {
      const tempRoot = createTempRoot();
      const coveragePath = writeJson(tempRoot, "coverage.json", coverageReport({
        capabilityFlags: {
          ...failClosedFlags(),
          mayEnableRuntimeCandidateMatching: true,
        },
        rows: [reviewCandidateCoverageRow()],
      }));
      const evaluatorPath = writeJson(tempRoot, "evaluator.json", evaluatorReport());

      const result = runCli([
        "--private-code-coverage",
        coveragePath,
        "--unsupported-code-name-evaluator",
        evaluatorPath,
      ]);

      expect(result.status).not.toBe(0);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain("mayEnableRuntimeCandidateMatching must be false");
    });
  },
);

function createTempRoot() {
  const tempRoot = mkdtempSync(
    path.join(tmpdir(), "meital-private-code-source-independent-evaluator-"),
  );
  tempRoots.push(tempRoot);
  return tempRoot;
}

function writeJson(tempRoot: string, fileName: string, value: unknown) {
  const filePath = path.join(tempRoot, fileName);
  writeFileSync(filePath, JSON.stringify(value), "utf8");
  return filePath;
}

function coverageReport({
  capabilityFlags = failClosedFlags(),
  rows,
}: {
  capabilityFlags?: Record<string, unknown>;
  rows: ReturnType<typeof reviewCandidateCoverageRow>[];
}) {
  return {
    artifact: "private_code_runtime_candidate_coverage_report",
    artifact_version: "1.0",
    capability_flags: capabilityFlags,
    rows,
  };
}

function reviewCandidateCoverageRow({
  offlineRowKey = "ignored_local_receipt_003:parsed_row_01:3834413",
  receiptCode = "3834413",
}: {
  offlineRowKey?: string;
  receiptCode?: string;
} = {}) {
  return {
    decision: {
      status: "review_only_private_code_candidate_present",
    },
    offline_row_key: offlineRowKey,
    parsed_name: "גל כביסה פרסיל 2.5 ליטר",
    receipt_code: receiptCode,
    receipt_code_shape: "other_numeric_shape",
    receipt_id: "ignored_local_receipt_003",
    row_id: "parsed_row_01",
    source_context: {
      chain_context_available: true,
      receipt_chain_context_source: "ocr_header_chain_only_not_store_evidence",
      receipt_chain_key: "shufersal",
      receipt_store_ref: null,
      runtime_candidate_allowed_by_report: false,
      store_context_available: false,
    },
    top_candidates: [
      candidate(),
      candidate({
        canonicalKey: "cp_catalog_search_global_7290016509809",
        canonicalName: "גל כב.פרסיל קולור 2.5 ל",
        score: 0.5462,
        scoreBand: "weak_candidate",
      }),
    ],
  };
}

function candidate({
  canonicalKey = "cp_catalog_search_single_shufersal_179_7290016509786",
  canonicalName = "גל כביסה פרסיל 2.5 ליטר",
  score = 0.7295,
  scoreBand = "review_candidate",
}: {
  canonicalKey?: string;
  canonicalName?: string;
  score?: number;
  scoreBand?: string;
} = {}) {
  return {
    barcode_aliases: ["7290016509786"],
    canonical_key: canonicalKey,
    canonical_name: canonicalName,
    canonical_product_id: canonicalKey,
    current_price_count: 1,
    hard_gates: [],
    may_activate_alias: false,
    may_auto_accept: false,
    may_enable_fuzzy_matching: false,
    may_match_runtime: false,
    score,
    score_band: scoreBand,
    source_row_count: 1,
  };
}

function evaluatorReport({
  evaluatedRows = [evaluatorRow()],
  falsePositives = 0,
  guardrailStatus = "guardrail_passed",
}: {
  evaluatedRows?: ReturnType<typeof evaluatorRow>[];
  falsePositives?: number;
  guardrailStatus?: string;
} = {}) {
  return {
    artifact: "unsupported_code_name_candidate_evaluator_report",
    artifact_version: "1.0",
    capability_flags: failClosedFlags(),
    evaluated_rows: evaluatedRows,
    guardrail: {
      status: guardrailStatus,
      counts: {
        falseNegatives: 0,
        falsePositives,
        totalCases: 6,
        trueNegativeBlocks: 4 - falsePositives,
        truePositiveMatches: 2,
        wrongCanonicalMatches: 0,
      },
    },
    status:
      guardrailStatus === "guardrail_passed"
        ? "blocked_guardrails_ready_runtime_smoke_required"
        : "blocked_guardrail_failures_present",
  };
}

function evaluatorRow({
  canonicalKey = "cp_catalog_search_single_shufersal_179_7290016509786",
}: {
  canonicalKey?: string;
} = {}) {
  return {
    guardrail_case_ids: [
      `unsupported-positive-no-code-1-${canonicalKey}`,
      `unsupported-positive-private-code-1-${canonicalKey}`,
    ],
    offline_row_key: "ignored_local_receipt_003:parsed_row_01:3834413",
    top_name_candidate: {
      canonical_key: canonicalKey,
      canonical_name: "גל כביסה פרסיל 2.5 ליטר",
    },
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
