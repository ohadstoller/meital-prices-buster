import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import {
  createReportCliRunner,
  REPORT_CLI_TEST_TIMEOUT_MS,
} from "../../../../test-utils/report-cli";

const runCli = createReportCliRunner(
  "scripts/product-identity/receipt-corpus-global-exact-source-decision-report.ts",
);
const tempRoots: string[] = [];

afterEach(() => {
  for (const tempRoot of tempRoots.splice(0)) {
    rmSync(tempRoot, { force: true, recursive: true });
  }
});

describe(
  "receipt corpus global exact source decision report CLI",
  { timeout: REPORT_CLI_TEST_TIMEOUT_MS },
  () => {
    it("blocks exact-global import when official evidence is absent or not selected-store ready", () => {
      const tempRoot = createTempRoot();
      const paths = writeInputReports(tempRoot, {
        broaderSourceEvidence: broaderSourceEvidenceReport(),
        unmatchedClusterReport: unmatchedClusterReport(),
      });

      const result = runCli(argsFor(paths));
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(result.stderr).toBe("");
      expect(report).toMatchObject({
        artifact: "receipt_corpus_global_exact_source_decision_report",
        artifact_version: "1.0",
        status: "blocked_no_global_exact_import_candidates",
        counts: {
          blocked_missing_selected_store_source_price_proof_codes: 1,
          blocked_not_found_in_broader_sample_codes: 1,
          exact_global_cluster_rows: 3,
          exact_global_unique_codes: 2,
          private_or_chain_code_rows_waiting_after_this_decision: 20,
          review_only_selected_store_import_candidate_codes: 0,
        },
        capability_flags: {
          mayActivateAliases: false,
          mayClaimArbitraryHebrewReceiptSupport: false,
          mayEnableBroadFuzzyMatching: false,
          mayEnableRuntimeCandidateMatching: false,
          mayPromoteLiveProof: false,
          mayWriteDb: false,
        },
      });
      expect(report.blockers).toEqual(
        expect.arrayContaining([
          "no_global_exact_selected_store_import_candidates",
          "global_exact_codes_not_found_in_broader_source_evidence",
          "global_exact_codes_missing_selected_store_source_price_proof",
        ]),
      );
      expect(report.rows).toEqual([
        expect.objectContaining({
          code: "7290117264492",
          decision: expect.objectContaining({
            status: "blocked_not_found_in_broader_sample",
          }),
          found_broader_rows: 0,
          receipt_rows: expect.arrayContaining([
            expect.objectContaining({ row_id: "parsed_row_01" }),
            expect.objectContaining({ row_id: "parsed_row_02" }),
          ]),
        }),
        expect.objectContaining({
          code: "501141753976",
          decision: expect.objectContaining({
            status: "blocked_missing_selected_store_source_price_proof",
          }),
          found_broader_rows: 1,
        }),
      ]);
      expect(report.next_actions).toEqual([
        { action: "skip_global_exact_import_for_current_cluster", row_count: 3 },
        { action: "move_to_private_code_source_context_and_guarded_scorer", row_count: 20 },
        { action: "move_to_no_code_parser_and_guarded_scorer", row_count: 3 },
      ]);
    });

    it("surfaces review-only candidates without granting write capability", () => {
      const tempRoot = createTempRoot();
      const paths = writeInputReports(tempRoot, {
        broaderSourceEvidence: broaderSourceEvidenceReport({
          candidates: [
            broaderCandidate({
              code: "7290117264492",
              found: true,
              selectedStoreDecisionStatus: "strict_import_candidate",
            }),
          ],
        }),
        unmatchedClusterReport: unmatchedClusterReport({
          rows: [
            exactClusterRow({
              code: "7290117264492",
              rowId: "parsed_row_01",
            }),
          ],
        }),
      });

      const result = runCli(argsFor(paths));
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(report).toMatchObject({
        status: "review_only_global_exact_import_candidates_present",
        counts: {
          review_only_selected_store_import_candidate_codes: 1,
        },
        capability_flags: {
          mayWriteDb: false,
          mayEnableRuntimeCandidateMatching: false,
        },
      });
      expect(report.next_actions[0]).toEqual({
        action: "controlled_import_then_match_rate_gate",
        row_count: 1,
      });
    });

    it("fails closed when upstream capability flags are not false", () => {
      const tempRoot = createTempRoot();
      const paths = writeInputReports(tempRoot, {
        broaderSourceEvidence: broaderSourceEvidenceReport({
          capabilityFlags: {
            ...broaderSourceCapabilityFlags(),
            dbWritesAllowed: true,
          },
        }),
        unmatchedClusterReport: unmatchedClusterReport(),
      });

      const result = runCli(argsFor(paths));

      expect(result.status).toBe(1);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain(
        "dbWritesAllowed must be false for global exact source decisions.",
      );
    });
  },
);

interface InputReportPaths {
  broaderSourceEvidencePath: string;
  unmatchedClusterReportPath: string;
}

function createTempRoot() {
  const tempRoot = mkdtempSync(path.join(tmpdir(), "meital-global-exact-decision-"));
  tempRoots.push(tempRoot);
  return tempRoot;
}

function writeInputReports(
  tempRoot: string,
  reports: {
    broaderSourceEvidence: unknown;
    unmatchedClusterReport: unknown;
  },
): InputReportPaths {
  return {
    broaderSourceEvidencePath: writeJson(
      tempRoot,
      "broader-source-evidence.json",
      reports.broaderSourceEvidence,
    ),
    unmatchedClusterReportPath: writeJson(
      tempRoot,
      "unmatched-clusters.json",
      reports.unmatchedClusterReport,
    ),
  };
}

function argsFor(paths: InputReportPaths) {
  return [
    "--unmatched-cluster-report",
    paths.unmatchedClusterReportPath,
    "--broader-source-evidence",
    paths.broaderSourceEvidencePath,
    "--format=json",
  ];
}

function writeJson(tempRoot: string, filename: string, value: unknown) {
  const filePath = path.join(tempRoot, filename);
  writeFileSync(filePath, JSON.stringify(value), "utf8");
  return filePath;
}

function unmatchedClusterReport({
  rows = [
    exactClusterRow({ code: "7290117264492", rowId: "parsed_row_01" }),
    exactClusterRow({ code: "7290117264492", rowId: "parsed_row_02" }),
    exactClusterRow({ code: "501141753976", rowId: "parsed_row_03" }),
    {
      cluster: "private_or_chain_code_needs_source_context_or_scorer",
      parsed_name: "קוד פרטי",
      receipt_code: "1234567",
      receipt_code_shape: "other_numeric_shape",
      receipt_id: "ignored_local_receipt_001",
      row_id: "parsed_row_04",
    },
  ],
}: {
  rows?: Array<Record<string, unknown>>;
} = {}) {
  return {
    artifact: "receipt_corpus_unmatched_cluster_report",
    capability_flags: {
      mayActivateAliases: false,
      mayClaimArbitraryHebrewReceiptSupport: false,
      mayEnableBroadFuzzyMatching: false,
      mayEnableRuntimeCandidateMatching: false,
      mayPromoteLiveProof: false,
      mayWriteDb: false,
    },
    cluster_counts: {
      exact_global_code_missing_official_source: rows.filter(
        (row) => row.cluster === "exact_global_code_missing_official_source",
      ).length,
      no_code_name_only_needs_parser_or_scorer: 3,
      private_or_chain_code_needs_source_context_or_scorer: 20,
    },
    rows,
  };
}

function exactClusterRow({
  code,
  rowId,
}: {
  code: string;
  rowId: string;
}) {
  return {
    cluster: "exact_global_code_missing_official_source",
    parsed_name: "גלובלי חסר",
    receipt_code: code,
    receipt_code_shape: code.length === 12 ? "global_upca_shape" : "global_ean13_shape",
    receipt_id: "ignored_local_receipt_001",
    row_id: rowId,
  };
}

function broaderSourceEvidenceReport({
  capabilityFlags = broaderSourceCapabilityFlags(),
  candidates = [
    broaderCandidate({ code: "7290117264492", found: false }),
    broaderCandidate({ code: "501141753976", found: true }),
  ],
}: {
  capabilityFlags?: Record<string, unknown>;
  candidates?: Array<Record<string, unknown>>;
} = {}) {
  return {
    artifact: "broader_source_evidence_inspection_report",
    capability_flags: capabilityFlags,
    candidates,
  };
}

function broaderCandidate({
  code,
  found,
  selectedStoreDecisionStatus = "rejected_or_blocked",
}: {
  code: string;
  found: boolean;
  selectedStoreDecisionStatus?: string;
}) {
  return {
    broader_source_matches: [
      {
        chain_key: "rami_levy",
        external_store_id: "001",
        found,
        item_name: found ? "מוצר מקור רשמי" : null,
        price: found ? 10 : null,
        source_file: "PriceFull7290058140886-001-202606211200.gz",
        source_row_ref: found ? "1" : null,
      },
    ],
    code,
    code_shape: code.length === 12 ? "global_upca_shape" : "global_ean13_shape",
    selected_store_readiness: {
      decision_reason:
        selectedStoreDecisionStatus === "strict_import_candidate"
          ? "selected_store_source_rows_found_2_of_2"
          : "selected_store_source_rows_found_0_of_2",
      decision_status: selectedStoreDecisionStatus,
      found_selected_store_rows: selectedStoreDecisionStatus === "strict_import_candidate" ? 2 : 0,
      readiness_bucket:
        selectedStoreDecisionStatus === "strict_import_candidate"
          ? "strict_import_candidate"
          : "blocked_not_found_in_selected_official_sources",
      selected_store_rows_required: 2,
    },
  };
}

function broaderSourceCapabilityFlags() {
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
