import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import {
  createReportCliRunner,
  REPORT_CLI_TEST_TIMEOUT_MS,
} from "../../../../test-utils/report-cli";

const runCli = createReportCliRunner(
  "scripts/product-identity/unsupported-code-name-candidate-report.ts",
);
const tempRoots: string[] = [];

afterEach(() => {
  for (const tempRoot of tempRoots.splice(0)) {
    rmSync(tempRoot, { force: true, recursive: true });
  }
});

describe(
  "unsupported code name candidate report CLI",
  { timeout: REPORT_CLI_TEST_TIMEOUT_MS },
  () => {
    it("surfaces private-code rows as name/package candidates without enabling runtime matching", () => {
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
                canonicalName: "גל כב.פרסיל קולור 2.5 ל",
                score: 0.5462,
                scoreBand: "weak_candidate",
              }),
            ],
          }),
          rowCandidate({
            code: "8410376037883",
            codeShape: "global_ean13_shape",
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
        artifact: "unsupported_code_name_candidate_report",
        status: "blocked_name_candidates_require_evaluator_guardrails",
        counts: {
          input_rows: 2,
          unsupported_or_missing_code_rows: 1,
          name_package_candidate_rows: 1,
          evaluator_ready_rows: 0,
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
      });
      expect(report.blockers).toContain("unsupported_receipt_code_ignored_as_source_truth");
      expect(report.blockers).toContain("evaluator_guardrails_required_before_runtime_use");
      expect(report.rows).toHaveLength(1);
      expect(report.rows[0]).toMatchObject({
        code_scope: "unsupported_or_missing_receipt_code",
        offline_row_key: "ignored_local_receipt_003:parsed_row_01:3834413",
        parsed_name: "גל כביסה פרסיל 2.5 ליטר",
        receipt_code: "3834413",
        receipt_code_shape: "other_numeric_shape",
        decision: {
          status: "review_only_name_package_candidate",
          next_action: "add_evaluator_positive_and_near_miss_cases_before_runtime_use",
        },
        top_name_candidate: {
          canonical_key: "cp_catalog_laundry_gel",
          canonical_name: "גל כביסה פרסיל 2.5 ליטר",
          score: 0.7295,
          score_gap_to_next: 0.1833,
          score_band: "review_candidate",
        },
      });
    });

    it("includes no-code rows but keeps them review-only", () => {
      const tempRoot = createTempRoot();
      const offlineFuzzyPath = writeJson(tempRoot, "offline-fuzzy.json", offlineFuzzyReport({
        rowCandidates: [
          rowCandidate({
            code: null,
            codeShape: "missing_code",
            rowKey: "ignored_local_receipt_001:parsed_row_01:no-code",
            topCandidates: [
              candidate({
                canonicalKey: "cp_catalog_schnitzel",
                canonicalName: "שניצל דק דק פרימיום",
                score: 0.66,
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
        counts: {
          unsupported_or_missing_code_rows: 1,
          missing_code_rows: 1,
          private_or_non_global_code_rows: 0,
          name_package_candidate_rows: 1,
        },
      });
      expect(report.rows[0]).toMatchObject({
        receipt_code: null,
        receipt_code_shape: "missing_code",
        decision: {
          status: "review_only_name_package_candidate",
        },
      });
    });

    it("surfaces private-code global suffix candidates separately from generic name/package candidates", () => {
      const tempRoot = createTempRoot();
      const offlineFuzzyPath = writeJson(tempRoot, "offline-fuzzy.json", offlineFuzzyReport({
        rowCandidates: [
          rowCandidate({
            code: "3427154",
            codeShape: "other_numeric_shape",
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
      expect(report.rows).toHaveLength(1);
      expect(report.rows[0]).toMatchObject({
        decision: {
          status: "review_only_private_code_global_suffix_candidate",
        },
        top_name_candidate: {
          canonical_key: "cp_olive_oil_suffix",
          hard_gates: ["private_code_without_chain_context"],
          score_band: "review_candidate",
        },
      });
      expect(report.rows[0].decision.blockers).toContain(
        "private_code_global_suffix_candidate_is_review_only",
      );
    });

    it("excludes barcode-shaped rows from name fallback even if upstream code_shape is missing", () => {
      const tempRoot = createTempRoot();
      const offlineFuzzyPath = writeJson(tempRoot, "offline-fuzzy.json", offlineFuzzyReport({
        rowCandidates: [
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
      expect(report).toMatchObject({
        status: "blocked_no_unsupported_code_name_candidates",
        counts: {
          input_rows: 1,
          global_code_rows_excluded: 1,
          unsupported_or_missing_code_rows: 0,
          name_package_candidate_rows: 0,
        },
      });
      expect(report.rows).toEqual([]);
    });

    it("fails closed if the upstream offline fuzzy report advertises runtime matching", () => {
      const tempRoot = createTempRoot();
      const badReport = offlineFuzzyReport({
        capabilityFlags: {
          ...failClosedOfflineFuzzyFlags(),
          mayMatchRuntime: true,
        },
        rowCandidates: [],
      });
      const offlineFuzzyPath = writeJson(tempRoot, "offline-fuzzy.json", badReport);

      const result = runCli(["--offline-fuzzy-report", offlineFuzzyPath]);

      expect(result.status).not.toBe(0);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain("mayMatchRuntime must be false");
    });

    it("fails closed if an upstream candidate advertises runtime use", () => {
      const tempRoot = createTempRoot();
      const badCandidate = candidate({
        canonicalKey: "cp_catalog_laundry_gel",
        canonicalName: "גל כביסה פרסיל 2.5 ליטר",
        score: 0.7295,
        scoreBand: "review_candidate",
      });
      const offlineFuzzyPath = writeJson(tempRoot, "offline-fuzzy.json", offlineFuzzyReport({
        rowCandidates: [
          rowCandidate({
            code: "3834413",
            codeShape: "other_numeric_shape",
            topCandidates: [
              {
                ...badCandidate,
                may_match_runtime: true,
              },
            ],
          }),
        ],
      }));

      const result = runCli(["--offline-fuzzy-report", offlineFuzzyPath]);

      expect(result.status).not.toBe(0);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain("may_match_runtime must be false");
    });
  },
);

function createTempRoot() {
  const tempRoot = mkdtempSync(path.join(tmpdir(), "meital-unsupported-code-name-"));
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
  rowKey = "ignored_local_receipt_003:parsed_row_01:3834413",
  topCandidates,
}: {
  code: string | null;
  codeShape: string | null;
  rowKey?: string;
  topCandidates: ReturnType<typeof candidate>[];
}) {
  return {
    chain_code: "7290027600007",
    chain_key: "shufersal",
    code,
    code_shape: codeShape,
    line_total: 29.9,
    normalized_name: "גל כביסה פרסיל 2.5 ליטר",
    parsed_name: "גל כביסה פרסיל 2.5 ליטר",
    receipt_id: "ignored_local_receipt_003",
    row_id: "parsed_row_01",
    row_key: rowKey,
    source_context_status: "ocr_header_chain_only_not_store_evidence",
    store_ref: null,
    top_candidates: topCandidates,
  };
}

function candidate({
  barcodeAliases = ["7290016509786"],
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
    barcode_aliases: barcodeAliases,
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
