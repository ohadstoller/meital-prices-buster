import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import {
  createReportCliRunner,
  REPORT_CLI_TEST_TIMEOUT_MS,
} from "../../../../test-utils/report-cli";

const runCli = createReportCliRunner(
  "scripts/product-identity/private-code-store-context-decision-report.ts",
);
const tempRoots: string[] = [];

afterEach(() => {
  for (const tempRoot of tempRoots.splice(0)) {
    rmSync(tempRoot, { force: true, recursive: true });
  }
});

describe(
  "private-code store-context decision report CLI",
  { timeout: REPORT_CLI_TEST_TIMEOUT_MS },
  () => {
    it("blocks private-code runtime progression when the corpus has only chain context", () => {
      const tempRoot = createTempRoot();
      const overlayPath = writeJson(tempRoot, "overlay.json", sourceContextOverlay({
        contexts: [
          {
            chain_code: "7290027600007",
            chain_key: "shufersal",
            context_source: "manifest_retailer_or_chain",
            external_store_id: null,
            receipt_id: "ignored_local_receipt_003",
            source_context_status: "receipt_source_manifest_chain_only_not_store_evidence",
            store_context_match_method: null,
            store_ref: null,
          },
        ],
      }));
      const evaluatorPath = writeJson(tempRoot, "evaluator.json", evaluatorReport({
        evaluatorReadyRows: 0,
        reviewOnlyRows: 1,
        rowsWithStoreContext: 0,
      }));

      const result = runCli([
        "--source-context-overlay",
        overlayPath,
        "--private-code-evaluator",
        evaluatorPath,
        "--format=json",
      ]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(result.stderr).toBe("");
      expect(report).toMatchObject({
        artifact: "private_code_store_context_decision_report",
        status: "blocked_current_corpus_has_no_selected_store_context",
        counts: {
          chain_contexts: 1,
          selected_store_contexts: 0,
          contexts_matching_selected_store: 0,
          private_or_non_global_rows: 22,
          review_only_private_code_rows: 1,
          evaluator_ready_private_code_rows: 0,
        },
        decisions: {
          current_corpus_selected_store_context_ready: false,
          private_code_runtime_path_ready: false,
          recommended_next_policy:
            "collect_selected_store_receipt_or_widen_proof_store_scope",
        },
        capability_flags: {
          mayActivateAliases: false,
          mayClaimArbitraryHebrewReceiptSupport: false,
          mayEnableFuzzyMatching: false,
          mayEnableRuntimeCandidateMatching: false,
          mayPromoteLiveProof: false,
          mayUseChainOnlyPrivateCodesForRuntime: false,
          mayWriteDb: false,
        },
      });
      expect(report.blockers).toContain(
        "current_receipt_corpus_has_no_selected_store_context",
      );
      expect(report.blockers).toContain(
        "collect_selected_store_receipt_or_widen_proof_store_scope",
      );
    });

    it("still blocks when selected-store context exists but guardrail cases are missing", () => {
      const tempRoot = createTempRoot();
      const overlayPath = writeJson(tempRoot, "overlay.json", sourceContextOverlay({
        contexts: [
          {
            chain_code: "7290027600007",
            chain_key: "shufersal",
            context_source: "sanitized_header_text",
            external_store_id: "179",
            receipt_id: "ignored_local_receipt_003",
            source_context_status: "receipt_source_manifest_store_context_not_product_evidence",
            store_context_match_method: "selected_store_id",
            store_ref: "store_shufersal_express_ramat_gan_haraa_152",
          },
        ],
      }));
      const evaluatorPath = writeJson(tempRoot, "evaluator.json", evaluatorReport({
        evaluatorReadyRows: 1,
        reviewOnlyRows: 1,
        rowsWithStoreContext: 1,
      }));

      const result = runCli([
        "--source-context-overlay",
        overlayPath,
        "--private-code-evaluator",
        evaluatorPath,
        "--format=json",
      ]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(report).toMatchObject({
        status: "blocked_selected_store_private_code_guardrails_required",
        counts: {
          selected_store_contexts: 1,
          contexts_matching_selected_store: 1,
          evaluator_ready_private_code_rows: 1,
        },
        decisions: {
          current_corpus_selected_store_context_ready: true,
          private_code_runtime_path_ready: false,
          recommended_next_policy:
            "build_positive_negative_guardrail_cases_for_selected_store_private_codes",
        },
      });
      expect(report.blockers).toContain(
        "positive_negative_guardrail_cases_required_for_selected_store_private_codes",
      );
      expect(report.capability_flags.mayEnableRuntimeCandidateMatching).toBe(false);
    });

    it("fails closed if an input report advertises runtime or write capability", () => {
      const tempRoot = createTempRoot();
      const overlayPath = writeJson(tempRoot, "overlay.json", sourceContextOverlay({
        capabilityFlags: {
          ...overlayFlags(),
          mayEnableRuntimeMatching: true,
        },
        contexts: [],
      }));
      const evaluatorPath = writeJson(tempRoot, "evaluator.json", evaluatorReport({
        evaluatorReadyRows: 0,
        reviewOnlyRows: 0,
        rowsWithStoreContext: 0,
      }));

      const result = runCli([
        "--source-context-overlay",
        overlayPath,
        "--private-code-evaluator",
        evaluatorPath,
      ]);

      expect(result.status).not.toBe(0);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain("mayEnableRuntimeMatching must be false");
    });

    it("fails closed if source-context rows are malformed", () => {
      const tempRoot = createTempRoot();
      const overlayPath = writeJson(tempRoot, "overlay.json", {
        ...sourceContextOverlay({ contexts: [] }),
        contexts: [null],
      });
      const evaluatorPath = writeJson(tempRoot, "evaluator.json", evaluatorReport({
        evaluatorReadyRows: 0,
        reviewOnlyRows: 0,
        rowsWithStoreContext: 0,
      }));

      const result = runCli([
        "--source-context-overlay",
        overlayPath,
        "--private-code-evaluator",
        evaluatorPath,
      ]);

      expect(result.status).not.toBe(0);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain("contexts[0] must be an object");
    });

    it("fails closed when source-context counts drift from source rows", () => {
      const tempRoot = createTempRoot();
      const overlayPath = writeJson(tempRoot, "overlay.json", {
        ...sourceContextOverlay({
          contexts: [
            {
              chain_code: "7290027600007",
              chain_key: "shufersal",
              context_source: "manifest_retailer_or_chain",
              external_store_id: null,
              receipt_id: "ignored_local_receipt_003",
              source_context_status: "receipt_source_manifest_chain_only_not_store_evidence",
              store_context_match_method: null,
              store_ref: null,
            },
          ],
        }),
        counts: {
          contexts_emitted: 999,
          contexts_with_store_ref: 5,
          no_code_rows_with_store_context: 0,
          private_or_non_global_rows_with_store_context: 0,
          unsupported_chain_receipts: 0,
        },
      });
      const evaluatorPath = writeJson(tempRoot, "evaluator.json", evaluatorReport({
        evaluatorReadyRows: 0,
        reviewOnlyRows: 0,
        rowsWithStoreContext: 0,
      }));

      const result = runCli([
        "--source-context-overlay",
        overlayPath,
        "--private-code-evaluator",
        evaluatorPath,
      ]);

      expect(result.status).not.toBe(0);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain("contexts_emitted count mismatch");
    });

    it("fails closed when evaluator store-context counts drift from overlay counts", () => {
      const tempRoot = createTempRoot();
      const overlayPath = writeJson(tempRoot, "overlay.json", sourceContextOverlay({
        contexts: [
          {
            chain_code: "7290027600007",
            chain_key: "shufersal",
            context_source: "sanitized_header_text",
            external_store_id: "179",
            receipt_id: "ignored_local_receipt_003",
            source_context_status: "receipt_source_manifest_store_context_not_product_evidence",
            store_context_match_method: "selected_store_id",
            store_ref: "store_shufersal_express_ramat_gan_haraa_152",
          },
        ],
      }));
      const evaluatorPath = writeJson(tempRoot, "evaluator.json", evaluatorReport({
        evaluatorReadyRows: 1,
        reviewOnlyRows: 1,
        rowsWithStoreContext: 0,
      }));

      const result = runCli([
        "--source-context-overlay",
        overlayPath,
        "--private-code-evaluator",
        evaluatorPath,
      ]);

      expect(result.status).not.toBe(0);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain("private_or_non_global_rows_with_store_context count mismatch");
    });

    it("does not count selected-store ids without selected-store provenance", () => {
      const tempRoot = createTempRoot();
      const overlayPath = writeJson(tempRoot, "overlay.json", sourceContextOverlay({
        contexts: [
          {
            chain_code: "7290027600007",
            chain_key: "shufersal",
            context_source: "manifest_retailer_or_chain",
            external_store_id: "179",
            receipt_id: "ignored_local_receipt_003",
            source_context_status: "receipt_source_manifest_chain_only_not_store_evidence",
            store_context_match_method: null,
            store_ref: "store_shufersal_express_ramat_gan_haraa_152",
          },
        ],
      }));
      const evaluatorPath = writeJson(tempRoot, "evaluator.json", evaluatorReport({
        evaluatorReadyRows: 0,
        reviewOnlyRows: 1,
        rowsWithStoreContext: 1,
      }));

      const result = runCli([
        "--source-context-overlay",
        overlayPath,
        "--private-code-evaluator",
        evaluatorPath,
        "--format=json",
      ]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(report).toMatchObject({
        status: "blocked_current_corpus_has_no_selected_store_context",
        counts: {
          contexts_matching_selected_store: 0,
          selected_store_contexts: 0,
        },
        decisions: {
          current_corpus_selected_store_context_ready: false,
          recommended_next_policy:
            "collect_selected_store_receipt_or_widen_proof_store_scope",
        },
      });
    });

    it("fails closed when evaluator missing/store context totals are inconsistent", () => {
      const tempRoot = createTempRoot();
      const overlayPath = writeJson(tempRoot, "overlay.json", sourceContextOverlay({
        contexts: [],
      }));
      const evaluator = evaluatorReport({
        evaluatorReadyRows: 0,
        reviewOnlyRows: 0,
        rowsWithStoreContext: 0,
      });
      const evaluatorPath = writeJson(tempRoot, "evaluator.json", {
        ...evaluator,
        counts: {
          ...evaluator.counts,
          private_or_non_global_receipt_rows: 21,
        },
      });

      const result = runCli([
        "--source-context-overlay",
        overlayPath,
        "--private-code-evaluator",
        evaluatorPath,
      ]);

      expect(result.status).not.toBe(0);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain("private_or_non_global_receipt_rows count mismatch");
    });
  },
);

function createTempRoot() {
  const tempRoot = mkdtempSync(path.join(tmpdir(), "meital-store-context-decision-"));
  tempRoots.push(tempRoot);
  return tempRoot;
}

function writeJson(tempRoot: string, fileName: string, value: unknown) {
  const filePath = path.join(tempRoot, fileName);
  writeFileSync(filePath, JSON.stringify(value), "utf8");
  return filePath;
}

function sourceContextOverlay({
  capabilityFlags = overlayFlags(),
  contexts,
}: {
  capabilityFlags?: Record<string, unknown>;
  contexts: Array<Record<string, unknown>>;
}) {
  return {
    artifact: "receipt_source_context_overlay",
    capability_flags: capabilityFlags,
    contexts,
    counts: {
      contexts_emitted: contexts.length,
      contexts_with_store_ref: contexts.filter((context) => context.store_ref).length,
      no_code_rows_with_store_context: 0,
      private_or_non_global_rows_with_store_context: contexts.filter(
        (context) => context.store_ref,
      ).length,
      unsupported_chain_receipts: 0,
    },
    status: "blocked_context_only_not_matching_evidence",
  };
}

function evaluatorReport({
  evaluatorReadyRows,
  reviewOnlyRows,
  rowsWithStoreContext,
}: {
  evaluatorReadyRows: number;
  reviewOnlyRows: number;
  rowsWithStoreContext: number;
}) {
  return {
    artifact: "private_code_chain_only_evaluator_report",
    capability_flags: {
      mayActivateAliases: false,
      mayClaimArbitraryHebrewReceiptSupport: false,
      mayEnableFuzzyMatching: false,
      mayEnableRuntimeCandidateMatching: false,
      mayPromoteLiveProof: false,
      mayWriteDb: false,
    },
    counts: {
      evaluator_ready_rows: evaluatorReadyRows,
      private_or_non_global_receipt_rows: 22,
      review_only_candidate_rows: reviewOnlyRows,
      rows_missing_store_context: 22 - rowsWithStoreContext,
      rows_with_chain_context: 22,
      rows_with_store_context: rowsWithStoreContext,
    },
    status: "blocked_chain_only_private_code_candidates_require_store_context",
  };
}

function overlayFlags() {
  return {
    mayEnableFuzzyMatching: false,
    mayEnableRuntimeMatching: false,
    mayPromoteLiveProof: false,
    mayWriteDb: false,
  };
}
