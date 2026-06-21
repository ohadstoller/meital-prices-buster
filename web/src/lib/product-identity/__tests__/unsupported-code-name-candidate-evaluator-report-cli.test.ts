import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import {
  createReportCliRunner,
  REPORT_CLI_TEST_TIMEOUT_MS,
} from "../../../../test-utils/report-cli";

const runCli = createReportCliRunner(
  "scripts/product-identity/unsupported-code-name-candidate-evaluator-report.ts",
);
const tempRoots: string[] = [];

afterEach(() => {
  for (const tempRoot of tempRoots.splice(0)) {
    rmSync(tempRoot, { force: true, recursive: true });
  }
});

describe(
  "unsupported code name candidate evaluator report CLI",
  { timeout: REPORT_CLI_TEST_TIMEOUT_MS },
  () => {
    it("builds read-only guardrails for private-code name candidates without enabling runtime matching", () => {
      const tempRoot = createTempRoot();
      const offlineFuzzyPath = writeJson(tempRoot, "offline-fuzzy.json", offlineFuzzyReport({
        rowCandidates: [
          rowCandidate({
            code: "3834413",
            codeShape: "other_numeric_shape",
            topCandidates: [
              candidate({
                canonicalKey: "cp_catalog_laundry_gel",
                canonicalName: "גל כביסה פרסיל 2.5 ליטר",
                score: 0.7295,
                scoreBand: "review_candidate",
              }),
              candidate({
                canonicalKey: "cp_catalog_laundry_color",
                canonicalName: "גל כביסה פרסיל קולור 4 ליטר",
                score: 0.5462,
                scoreBand: "weak_candidate",
              }),
            ],
          }),
          rowCandidate({
            code: "8410376037883",
            codeShape: null,
            rowKey: "ignored_local_receipt_005:parsed_row_03:8410376037883",
            topCandidates: [
              candidate({
                canonicalKey: "cp_global_cookie",
                canonicalName: "עוגיות שוקולד ציפס ל",
                score: 0.9,
                scoreBand: "review_candidate",
              }),
            ],
          }),
        ],
      }));

      const result = runCli([
        "--offline-fuzzy-report",
        offlineFuzzyPath,
        "--format=json",
      ]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(result.stderr).toBe("");
      expect(report).toMatchObject({
        artifact: "unsupported_code_name_candidate_evaluator_report",
        status: "blocked_guardrails_ready_runtime_smoke_required",
        counts: {
          input_rows: 2,
          unsupported_candidate_rows: 1,
          guardrail_cases: 4,
          positive_guardrail_cases: 2,
          negative_guardrail_cases: 2,
          global_code_rows_excluded: 1,
        },
        capability_flags: {
          mayActivateAliases: false,
          mayClaimArbitraryHebrewReceiptSupport: false,
          mayEnableFuzzyMatching: false,
          mayEnableRuntimeCandidateMatching: false,
          mayPromoteLiveProof: false,
          mayWriteDb: false,
        },
        guardrail: {
          status: "guardrail_passed",
          counts: {
            falsePositives: 0,
            truePositiveMatches: 2,
            trueNegativeBlocks: 2,
            wrongCanonicalMatches: 0,
          },
        },
        guardrail_contract: {
          guardrail_capability_flags_are_readiness_only: true,
          local_ocr_browser_smoke_required_before_runtime_use: true,
          top_level_capability_flags_are_authoritative: true,
        },
      });
      expect(report.blockers).toEqual(
        expect.arrayContaining([
          "runtime_candidate_matching_not_enabled_by_this_report",
          "local_ocr_browser_smoke_required_before_runtime_use",
          "db_writes_not_allowed_by_this_report",
        ]),
      );
      expect(report.evaluated_rows).toHaveLength(1);
      expect(report.evaluated_rows[0]).toMatchObject({
        offline_row_key: "ignored_local_receipt_003:parsed_row_01:3834413",
        receipt_code: "3834413",
        top_name_candidate: {
          canonical_key: "cp_catalog_laundry_gel",
          canonical_name: "גל כביסה פרסיל 2.5 ליטר",
        },
        guardrail_case_ids: expect.arrayContaining([
          "unsupported-positive-no-code-1-cp_catalog_laundry_gel",
          "unsupported-positive-private-code-1-cp_catalog_laundry_gel",
          "unsupported-negative-near-miss-1-cp_catalog_laundry_color",
          "unsupported-negative-global-code-1-cp_catalog_laundry_gel",
        ]),
      });
    });

    it("fails closed when a near-miss candidate would create a false positive", () => {
      const tempRoot = createTempRoot();
      const offlineFuzzyPath = writeJson(tempRoot, "offline-fuzzy.json", offlineFuzzyReport({
        rowCandidates: [
          rowCandidate({
            code: "3834413",
            codeShape: "other_numeric_shape",
            topCandidates: [
              candidate({
                canonicalKey: "cp_catalog_laundry_gel",
                canonicalName: "גל כביסה פרסיל 2.5 ליטר",
                score: 0.7295,
                scoreBand: "review_candidate",
              }),
              candidate({
                canonicalKey: "cp_catalog_laundry_copy",
                canonicalName: "גל כביסה פרסיל 2.5 ליטר",
                score: 0.72,
                scoreBand: "review_candidate",
              }),
            ],
          }),
        ],
      }));

      const result = runCli([
        "--offline-fuzzy-report",
        offlineFuzzyPath,
        "--format=json",
      ]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(report).toMatchObject({
        status: "blocked_guardrail_failures_present",
        capability_flags: {
          mayEnableRuntimeCandidateMatching: false,
          mayWriteDb: false,
        },
        guardrail: {
          status: "guardrail_failed",
          counts: {
            falsePositives: 1,
          },
        },
      });
      expect(report.blockers).toContain("guardrail_false_positive_or_wrong_canonical");
    });

    it("evaluates private-code global suffix candidates while keeping runtime matching disabled", () => {
      const tempRoot = createTempRoot();
      const offlineFuzzyPath = writeJson(tempRoot, "offline-fuzzy.json", offlineFuzzyReport({
        rowCandidates: [
          rowCandidate({
            code: "3427154",
            codeShape: "other_numeric_shape",
            normalizedName: "שמן זית כתית",
            parsedName: "שמן זית כתית",
            receiptId: "ignored_local_receipt_019",
            rowId: "parsed_row_11",
            rowKey: "ignored_local_receipt_019:parsed_row_11:3427154",
            topCandidates: [
              candidate({
                barcodeAliases: ["7290003427154"],
                blockers: [
                  "offline_scoring_only_not_runtime_match",
                  "private_code_global_suffix_review_only",
                ],
                canonicalKey: "cp_olive_oil_suffix",
                canonicalName: "שמן זית כתית מעולה ט",
                hardGates: ["private_code_without_chain_context"],
                score: 0.3955,
                scoreBand: "review_candidate",
              }),
            ],
          }),
        ],
      }));

      const result = runCli([
        "--offline-fuzzy-report",
        offlineFuzzyPath,
        "--format=json",
      ]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(report).toMatchObject({
        status: "blocked_guardrails_ready_runtime_smoke_required",
        counts: {
          unsupported_candidate_rows: 1,
          positive_guardrail_cases: 1,
          negative_guardrail_cases: 1,
        },
        capability_flags: {
          mayEnableRuntimeCandidateMatching: false,
          mayEnableFuzzyMatching: false,
          mayWriteDb: false,
        },
        guardrail: {
          status: "guardrail_passed",
          counts: {
            falseNegatives: 0,
            falsePositives: 0,
            truePositiveMatches: 1,
            wrongCanonicalMatches: 0,
          },
        },
      });
      expect(report.blockers).not.toContain(
        "guardrail_false_negative_candidate_not_runtime_ready",
      );
      expect(report.evaluated_rows[0]).toMatchObject({
        offline_row_key: "ignored_local_receipt_019:parsed_row_11:3427154",
        receipt_code: "3427154",
        top_name_candidate: {
          canonical_key: "cp_olive_oil_suffix",
        },
      });
    });

    it("fails closed if the upstream offline fuzzy report advertises runtime matching", () => {
      const tempRoot = createTempRoot();
      const offlineFuzzyPath = writeJson(tempRoot, "offline-fuzzy.json", offlineFuzzyReport({
        capabilityFlags: {
          ...failClosedOfflineFuzzyFlags(),
          mayMatchRuntime: true,
        },
        rowCandidates: [],
      }));

      const result = runCli(["--offline-fuzzy-report", offlineFuzzyPath]);

      expect(result.status).not.toBe(0);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain("mayMatchRuntime must be false");
    });
  },
);

function createTempRoot() {
  const tempRoot = mkdtempSync(
    path.join(tmpdir(), "meital-unsupported-code-name-evaluator-"),
  );
  tempRoots.push(tempRoot);
  return tempRoot;
}

function writeJson(tempRoot: string, fileName: string, value: unknown) {
  const filePath = path.join(tempRoot, fileName);
  writeFileSync(filePath, JSON.stringify(value), "utf8");
  return filePath;
}

function offlineFuzzyReport({
  capabilityFlags = failClosedOfflineFuzzyFlags(),
  rowCandidates,
}: {
  capabilityFlags?: Record<string, unknown>;
  rowCandidates: ReturnType<typeof rowCandidate>[];
}) {
  return {
    artifact: "offline_fuzzy_imported_catalog_report",
    artifact_version: "1.0",
    status: "blocked_review_only_offline_fuzzy_imported_catalog",
    capability_flags: capabilityFlags,
    input_counts: {
      parsed_rows: rowCandidates.length,
      parsed_rows_with_names: rowCandidates.length,
      receipt_source_contexts_loaded: 0,
      receipt_source_contexts_applied: 0,
      catalog_canonical_products: 2,
      catalog_source_rows: 2,
      catalog_current_price_rows: 2,
      candidate_pairs_scored: rowCandidates.flatMap((row) => row.top_candidates).length,
    },
    row_candidates: rowCandidates,
  };
}

function failClosedOfflineFuzzyFlags() {
  return {
    mayAutoAcceptAliases: false,
    mayActivateAliases: false,
    mayMatchRuntime: false,
    mayEnableFuzzyMatching: false,
    mayWriteDb: false,
    mayPromoteLiveProof: false,
  };
}

function rowCandidate({
  code,
  codeShape,
  normalizedName = "גל כביסה פרסיל 2.5 ליטר",
  parsedName = "מבצע: גל כביסה פרסיל 2.5 ליטר",
  receiptId = "ignored_local_receipt_003",
  rowId = "parsed_row_01",
  rowKey = "ignored_local_receipt_003:parsed_row_01:3834413",
  topCandidates,
}: {
  code: string | null;
  codeShape: string | null;
  normalizedName?: string;
  parsedName?: string;
  receiptId?: string;
  rowId?: string;
  rowKey?: string;
  topCandidates: ReturnType<typeof candidate>[];
}) {
  return {
    chain_code: "7290027600007",
    chain_key: "shufersal",
    code,
    code_shape: codeShape,
    line_total: 29.9,
    normalized_name: normalizedName,
    parsed_name: parsedName,
    receipt_id: receiptId,
    row_id: rowId,
    row_key: rowKey,
    source_context_status: "ocr_header_chain_only_not_store_evidence",
    store_ref: null,
    top_candidates: topCandidates,
  };
}

function candidate({
  barcodeAliases,
  blockers = ["offline_scoring_only_not_runtime_match"],
  canonicalKey,
  canonicalName,
  hardGates = [],
  score,
  scoreBand,
}: {
  barcodeAliases?: string[];
  blockers?: string[];
  canonicalKey: string;
  canonicalName: string;
  hardGates?: string[];
  score: number;
  scoreBand: string;
}) {
  return {
    barcode_aliases:
      barcodeAliases ??
      [canonicalKey === "cp_catalog_laundry_gel" ? "7290016509786" : "7290016509809"],
    blockers,
    canonical_key: canonicalKey,
    canonical_name: canonicalName,
    canonical_product_id: canonicalKey,
    current_price_count: 1,
    hard_gates: hardGates,
    may_activate_alias: false,
    may_auto_accept: false,
    may_enable_fuzzy_matching: false,
    may_match_runtime: false,
    pair_id: `row->${canonicalKey}`,
    score,
    score_band: scoreBand,
    source_row_count: 1,
  };
}
