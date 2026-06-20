import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import {
  createReportCliRunner,
  REPORT_CLI_TEST_TIMEOUT_MS,
} from "../../../../test-utils/report-cli";

const runCli = createReportCliRunner(
  "scripts/product-identity/private-code-chain-only-evaluator-report.ts",
);
const tempRoots: string[] = [];

afterEach(() => {
  for (const tempRoot of tempRoots.splice(0)) {
    rmSync(tempRoot, { force: true, recursive: true });
  }
});

describe(
  "private-code chain-only evaluator report CLI",
  { timeout: REPORT_CLI_TEST_TIMEOUT_MS },
  () => {
    it("keeps chain-only private-code review candidates blocked without selected-store context", () => {
      const tempRoot = createTempRoot();
      const coveragePath = writeJson(tempRoot, "coverage.json", coverageReport({
        rows: [
          reviewCandidateRow({
            chainContextAvailable: true,
            storeContextAvailable: false,
          }),
        ],
      }));

      const result = runCli([
        "--private-code-coverage",
        coveragePath,
        "--format=json",
      ]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(result.stderr).toBe("");
      expect(report).toMatchObject({
        artifact: "private_code_chain_only_evaluator_report",
        status: "blocked_chain_only_private_code_candidates_require_store_context",
        counts: {
          private_or_non_global_receipt_rows: 1,
          review_only_candidate_rows: 1,
          review_candidate_pairs: 1,
          evaluator_ready_rows: 0,
          positive_guardrail_cases: 0,
          negative_guardrail_cases: 0,
          rows_with_chain_context: 1,
          rows_with_store_context: 0,
          rows_missing_store_context: 1,
        },
        capability_flags: {
          mayActivateAliases: false,
          mayClaimArbitraryHebrewReceiptSupport: false,
          mayEnableFuzzyMatching: false,
          mayEnableRuntimeCandidateMatching: false,
          mayPromoteLiveProof: false,
          mayWriteDb: false,
        },
      });
      expect(report.blockers).toContain(
        "private_code_rows_require_selected_store_context",
      );
      expect(report.blockers).toContain(
        "no_store_context_private_code_review_candidates_are_evaluator_ready",
      );
      expect(report.review_rows[0]).toMatchObject({
        offline_row_key: "ignored_local_receipt_003:parsed_row_01:3834413",
        evaluator_status: "blocked_missing_store_context",
        top_review_candidate: {
          canonical_key: "cp_catalog_search_single_shufersal_179_7290016509786",
          score_band: "review_candidate",
        },
      });
    });

    it("stays blocked when there are no private-code review candidates", () => {
      const tempRoot = createTempRoot();
      const coveragePath = writeJson(tempRoot, "coverage.json", coverageReport({
        rows: [
          blockedCandidateRow({
            chainContextAvailable: true,
            storeContextAvailable: false,
          }),
        ],
      }));

      const result = runCli([
        "--private-code-coverage",
        coveragePath,
        "--format=json",
      ]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(report).toMatchObject({
        status: "blocked_no_private_code_review_candidates",
        counts: {
          review_only_candidate_rows: 0,
          review_candidate_pairs: 0,
          evaluator_ready_rows: 0,
        },
      });
      expect(report.blockers).toContain("no_private_code_review_candidates");
      expect(report.review_rows).toEqual([]);
    });

    it("fails closed if the private-code coverage report advertises runtime matching", () => {
      const tempRoot = createTempRoot();
      const badCoverage = coverageReport({
        capabilityFlags: {
          ...failClosedCoverageFlags(),
          mayEnableRuntimeCandidateMatching: true,
        },
        rows: [],
      });
      const coveragePath = writeJson(tempRoot, "coverage.json", badCoverage);

      const result = runCli(["--private-code-coverage", coveragePath]);

      expect(result.status).not.toBe(0);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain(
        "mayEnableRuntimeCandidateMatching must be false",
      );
    });

    it("requires every upstream safety capability flag to be explicitly false", () => {
      const tempRoot = createTempRoot();
      const badCoverage = coverageReport({
        capabilityFlags: {
          ...failClosedCoverageFlags(),
          mayWriteDb: "false",
        },
        rows: [],
      });
      const coveragePath = writeJson(tempRoot, "coverage.json", badCoverage);

      const result = runCli(["--private-code-coverage", coveragePath]);

      expect(result.status).not.toBe(0);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain("mayWriteDb must be false");
    });

    it("fails closed if a coverage row allows runtime candidates", () => {
      const tempRoot = createTempRoot();
      const row = reviewCandidateRow({
        chainContextAvailable: true,
        storeContextAvailable: false,
      });
      const coveragePath = writeJson(tempRoot, "coverage.json", coverageReport({
        rows: [
          {
            ...row,
            source_context: {
              ...row.source_context,
              runtime_candidate_allowed_by_report: true,
            },
          },
        ],
      }));

      const result = runCli(["--private-code-coverage", coveragePath]);

      expect(result.status).not.toBe(0);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain(
        "runtime_candidate_allowed_by_report must be false",
      );
    });

    it("fails closed if evidence rows or top candidates are malformed", () => {
      const tempRoot = createTempRoot();
      const malformedRowsPath = writeJson(tempRoot, "malformed-rows.json", {
        ...coverageReport({ rows: [] }),
        rows: [null],
      });
      const malformedCandidatesPath = writeJson(tempRoot, "malformed-candidates.json", {
        ...coverageReport({ rows: [] }),
        rows: [
          {
            ...reviewCandidateRow({
              chainContextAvailable: true,
              storeContextAvailable: false,
            }),
            top_candidates: [null],
          },
        ],
      });

      const malformedRowsResult = runCli([
        "--private-code-coverage",
        malformedRowsPath,
      ]);
      const malformedCandidatesResult = runCli([
        "--private-code-coverage",
        malformedCandidatesPath,
      ]);

      expect(malformedRowsResult.status).not.toBe(0);
      expect(malformedRowsResult.stderr).toContain("rows[0] must be an object");
      expect(malformedCandidatesResult.status).not.toBe(0);
      expect(malformedCandidatesResult.stderr).toContain(
        "top_candidates[0] must be an object",
      );
    });

    it("calculates gate counts before limiting review-row display", () => {
      const tempRoot = createTempRoot();
      const secondRow = reviewCandidateRow({
        chainContextAvailable: true,
        storeContextAvailable: true,
      });
      const coveragePath = writeJson(tempRoot, "coverage.json", coverageReport({
        rows: [
          reviewCandidateRow({
            chainContextAvailable: true,
            storeContextAvailable: false,
          }),
          {
            ...secondRow,
            offline_row_key: "ignored_local_receipt_003:parsed_row_02:3834414",
            receipt_code: "3834414",
            row_id: "parsed_row_02",
          },
        ],
      }));

      const result = runCli([
        "--private-code-coverage",
        coveragePath,
        "--max-rows",
        "1",
        "--format=json",
      ]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(report).toMatchObject({
        status: "blocked_private_code_review_candidates_require_guardrail_cases",
        counts: {
          evaluator_ready_rows: 1,
          review_only_candidate_rows: 2,
          rows_with_store_context: 1,
        },
      });
      expect(report.review_rows).toHaveLength(1);
      expect(report.capability_flags).toMatchObject({
        mayEnableRuntimeCandidateMatching: false,
        mayEnableFuzzyMatching: false,
        mayWriteDb: false,
      });
    });
  },
);

function createTempRoot() {
  const tempRoot = mkdtempSync(path.join(tmpdir(), "meital-private-code-evaluator-"));
  tempRoots.push(tempRoot);
  return tempRoot;
}

function writeJson(tempRoot: string, fileName: string, value: unknown) {
  const filePath = path.join(tempRoot, fileName);
  writeFileSync(filePath, JSON.stringify(value), "utf8");
  return filePath;
}

function coverageReport({
  capabilityFlags = failClosedCoverageFlags(),
  rows,
}: {
  capabilityFlags?: Record<string, unknown>;
  rows: Array<ReturnType<typeof reviewCandidateRow>>;
}) {
  return {
    artifact: "private_code_runtime_candidate_coverage_report",
    artifact_version: "1.0",
    blockers: ["private_code_rows_require_store_context"],
    capability_flags: capabilityFlags,
    counts: {
      candidate_pairs_listed: rows.flatMap((row) => row.top_candidates).length,
      private_or_non_global_receipt_rows: rows.length,
      rows_missing_store_context: rows.filter(
        (row) => !row.source_context.store_context_available,
      ).length,
      rows_with_chain_context: rows.filter(
        (row) => row.source_context.chain_context_available,
      ).length,
      rows_with_review_candidates: rows.filter((row) =>
        row.top_candidates.some((candidate) => candidate.score_band === "review_candidate"),
      ).length,
      rows_with_store_context: rows.filter(
        (row) => row.source_context.store_context_available,
      ).length,
      rows_with_strong_review_candidates: 0,
    },
    rows,
    status: "review_only_private_code_candidates_present",
  };
}

function failClosedCoverageFlags() {
  return {
    mayActivateAliases: false,
    mayClaimArbitraryHebrewReceiptSupport: false,
    mayEnableFuzzyMatching: false,
    mayEnableRuntimeCandidateMatching: false,
    mayPromoteLiveProof: false,
    mayWriteDb: false,
  };
}

function reviewCandidateRow({
  chainContextAvailable,
  storeContextAvailable,
}: {
  chainContextAvailable: boolean;
  storeContextAvailable: boolean;
}) {
  return coverageRow({
    chainContextAvailable,
    candidateRow: {
      ...createCandidate(),
      score_band: "review_candidate",
      hard_gates: [],
    },
    decisionStatus: "review_only_private_code_candidate_present",
    storeContextAvailable,
  });
}

function blockedCandidateRow({
  chainContextAvailable,
  storeContextAvailable,
}: {
  chainContextAvailable: boolean;
  storeContextAvailable: boolean;
}) {
  return coverageRow({
    chainContextAvailable,
    candidateRow: {
      ...createCandidate(),
      score_band: "blocked",
      hard_gates: ["private_code_without_store_context"],
    },
    decisionStatus: "blocked_no_evaluator_ready_candidate",
    storeContextAvailable,
  });
}

function coverageRow({
  candidateRow,
  chainContextAvailable,
  decisionStatus,
  storeContextAvailable,
}: {
  candidateRow: ReturnType<typeof createCandidate>;
  chainContextAvailable: boolean;
  decisionStatus: string;
  storeContextAvailable: boolean;
}) {
  return {
    decision: {
      blockers: ["private_code_candidate_is_review_only"],
      next_action: "separate_evaluator_review_required",
      status: decisionStatus,
    },
    offline_fuzzy_row_found: true,
    offline_row_key: "ignored_local_receipt_003:parsed_row_01:3834413",
    parsed_name: "גל כביסה פרסיל 2.5 ליטר",
    receipt_code: "3834413",
    receipt_code_shape: "other_numeric_shape",
    receipt_id: "ignored_local_receipt_003",
    row_id: "parsed_row_01",
    source_context: {
      chain_context_available: chainContextAvailable,
      receipt_chain_code: chainContextAvailable ? "7290027600007" : null,
      receipt_chain_context_source: chainContextAvailable
        ? "receipt_source_manifest_chain_only_not_store_evidence"
        : null,
      receipt_chain_key: chainContextAvailable ? "shufersal" : null,
      receipt_code_scope: "private_or_non_global_code",
      receipt_store_ref: storeContextAvailable ? "shufersal:179" : null,
      runtime_candidate_allowed_by_report: false,
      source_context_required: true,
      store_context_available: storeContextAvailable,
    },
    top_candidates: [candidateRow],
  };
}

function createCandidate() {
  return {
    barcode_aliases: ["7290016509786"],
    blockers: ["private_code_chain_only_review_only"],
    canonical_key: "cp_catalog_search_single_shufersal_179_7290016509786",
    canonical_name: "גל כביסה פרסיל 2.5 ליטר",
    canonical_product_id: "cp_catalog_search_single_shufersal_179_7290016509786",
    current_price_count: 1,
    hard_gates: [] as string[],
    may_activate_alias: false,
    may_auto_accept: false,
    may_enable_fuzzy_matching: false,
    may_match_runtime: false,
    pair_id:
      "ignored_local_receipt_003:parsed_row_01:3834413->cp:cp_catalog_search_single_shufersal_179_7290016509786",
    score: 0.7295,
    score_band: "review_candidate",
    source_row_count: 1,
  };
}
