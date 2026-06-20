import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import {
  createReportCliRunner,
  REPORT_CLI_TEST_TIMEOUT_MS,
} from "../../../../test-utils/report-cli";

const runCli = createReportCliRunner(
  "scripts/product-identity/full-catalog-runtime-readiness-report.ts",
);
const tempRoots: string[] = [];

afterEach(() => {
  for (const tempRoot of tempRoots.splice(0)) {
    rmSync(tempRoot, { force: true, recursive: true });
  }
});

describe(
  "full catalog runtime readiness report CLI",
  { timeout: REPORT_CLI_TEST_TIMEOUT_MS },
  () => {
    it("summarizes catalog searchability while keeping runtime candidate matching gated", () => {
      const tempRoot = createTempRoot();
      const stagingReport = writeJson(tempRoot, "staging.json", {
        artifactKind: "official_catalog_staging_report",
        mode: "read-only",
        capabilityFlags: {
          aliasActivationAllowed: false,
          canonicalWritesAllowed: false,
          fuzzyMatchingAllowed: false,
          liveProofPromoted: false,
          sourceTruthWritesAllowed: false,
        },
        counts: {
          code_kind_counts: {
            chain_private: 3,
            global_ean13: 10,
            global_upca: 2,
            invalid: 1,
          },
          duplicate_rows: 1,
          source_files: 2,
          source_rows_seen: 17,
          staging_rows: 16,
          warnings: 1,
        },
        sourceFiles: [
          {
            chain_key: "shufersal",
            external_store_id: "179",
            source_file: "PriceFull7290027600007-007-179-20260618-030825.gz",
            snapshot_date: "2026-06-18",
            staging_row_count: 6,
            warning_count: 0,
          },
          {
            chain_key: "rami_levy",
            external_store_id: "055",
            source_file: "PriceFull7290058140886-055-202606181800.gz",
            snapshot_date: "2026-06-18",
            staging_row_count: 10,
            warning_count: 1,
          },
        ],
      });
      const verifyReport = writeJson(tempRoot, "verify.json", {
        artifactKind: "selected_store_catalog_expansion_report",
        mode: "verify-only",
        status: "verification_completed",
        capabilityFlags: {
          activeAliasesWritten: false,
          aliasActivationAllowed: false,
          canonicalProductsWritten: false,
          fuzzyMatchingAllowed: false,
          liveProofPromoted: false,
          sourceProductsWritten: false,
          stagingRowsWritten: false,
          storePricesWritten: false,
        },
        counts: {
          accepted_candidates: 5,
          accepted_source_rows: 10,
          accepted_store_prices: 10,
          rejected_candidates: 20,
          selected_source_files: 2,
          selected_stores: 2,
        },
        databaseCounts: {
          active_aliases_for_expanded_barcodes: 0,
          canonical_products: 5,
          inactive_product_aliases: 5,
          source_products: 10,
          store_prices: 10,
        },
      });
      const fuzzyReport = writeJson(tempRoot, "fuzzy.json", {
        artifact: "offline_fuzzy_imported_catalog_report",
        status: "blocked_review_only_offline_fuzzy_imported_catalog",
        input_counts: {
          parsed_rows: 4,
          catalog_canonical_products: 5,
          catalog_source_rows: 10,
          catalog_current_price_rows: 10,
          candidate_pairs_scored: 20,
        },
        rows_with_review_candidates: 1,
        rows_with_strong_review_candidates: 0,
        ambiguous_pair_count: 2,
        capability_flags: {
          mayAutoAcceptAliases: false,
          mayActivateAliases: false,
          mayMatchRuntime: false,
          mayEnableFuzzyMatching: false,
          mayWriteDb: false,
          mayPromoteLiveProof: false,
        },
      });
      const privateCodeExactSourceReport = writeJson(
        tempRoot,
        "private-code-exact-source.json",
        {
          artifact: "private_code_exact_source_evidence_report",
          status: "blocked_no_exact_chain_private_source_candidates",
          counts: {
            exact_same_chain_source_rows: 0,
            private_code_rows: 22,
            review_only_exact_chain_private_source_candidates: 0,
            rows_with_chain_context: 22,
            rows_with_exact_same_chain_source_code: 0,
          },
          capability_flags: {
            mayEnableExactPrivateSourceCodeRuntimeMatching: false,
          },
        },
      );

      const result = runCli([
        "--staging-report",
        stagingReport,
        "--catalog-verify",
        verifyReport,
        "--offline-fuzzy-report",
        fuzzyReport,
        "--private-code-exact-source-evidence",
        privateCodeExactSourceReport,
      ]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(result.stderr).toBe("");
      expect(report).toMatchObject({
        artifact: "full_catalog_runtime_readiness_report",
        artifactVersion: "1.2",
        status: "local_runtime_exact_code_eligible_runtime_candidates_blocked",
        counts: {
          importedCanonicalProducts: 5,
          importedSourceProducts: 10,
          importedStorePrices: 10,
          searchableSourceCodeRows: 10,
          stagedGlobalCodeRows: 12,
          stagedRows: 16,
        },
        candidateScorer: {
          implementationStatus: "implemented_db_independent",
          offlineRowsWithReviewCandidates: 1,
          offlineAmbiguousPairCount: 2,
        },
        privateCodeExactSource: {
          status: "blocked_no_exact_chain_private_source_candidates",
          exactSameChainSourceRows: 0,
          privateCodeRows: 22,
          reviewOnlyExactChainPrivateSourceCandidates: 0,
          rowsWithChainContext: 22,
          rowsWithExactSameChainSourceCode: 0,
          mayEnableExactPrivateSourceCodeRuntimeMatching: false,
        },
        promotionContract: {
          currentState: "local_runtime_exact_code_eligible",
          states: {
            localRuntimeExactCodeEligible: true,
            liveRuntimeExactCodeEligible: false,
            customerFacingCheaperEligible: false,
          },
        },
        capabilityFlags: {
          catalogSearchableByExactCode: true,
          mayUseForLocalRuntimeExactCodeLookup: true,
          mayUseForLiveRuntimeExactCodeLookup: false,
          mayUseForCustomerFacingCheaperEvidence: false,
          runtimeCandidateScorerImplemented: true,
          apiRuntimeCandidateMatchingEnabled: false,
          apiRuntimeCandidateMatchingWired: true,
          mayPersistRuntimeCandidateMatches: false,
          mayPromoteBroadLiveProof: false,
        },
      });
      expect(report.blockers).toEqual(
        expect.arrayContaining([
          "live_exact_code_deploy_smoke_pending",
          "private_code_exact_source_overlap_missing",
          "runtime_candidate_matching_disabled_by_default",
          "runtime_candidate_guardrail_env_flag_required",
        ]),
      );
    });

    it("fails closed if exact private-code evidence advertises runtime enablement", () => {
      const tempRoot = createTempRoot();
      const stagingReport = writeJson(tempRoot, "staging.json", {
        counts: { code_kind_counts: {}, staging_rows: 0 },
      });
      const verifyReport = writeJson(tempRoot, "verify.json", {
        databaseCounts: { canonical_products: 0, source_products: 0, store_prices: 0 },
      });
      const fuzzyReport = writeJson(tempRoot, "fuzzy.json", {
        rows_with_review_candidates: 0,
        rows_with_strong_review_candidates: 0,
        ambiguous_pair_count: 0,
      });
      const privateCodeExactSourceReport = writeJson(
        tempRoot,
        "private-code-exact-source.json",
        {
          artifact: "private_code_exact_source_evidence_report",
          status: "review_only_exact_chain_private_source_candidates_present",
          counts: {
            exact_same_chain_source_rows: 1,
            private_code_rows: 1,
            review_only_exact_chain_private_source_candidates: 1,
            rows_with_chain_context: 1,
            rows_with_exact_same_chain_source_code: 1,
          },
          capability_flags: {
            mayEnableExactPrivateSourceCodeRuntimeMatching: true,
          },
        },
      );

      const result = runCli([
        "--staging-report",
        stagingReport,
        "--catalog-verify",
        verifyReport,
        "--offline-fuzzy-report",
        fuzzyReport,
        "--private-code-exact-source-evidence",
        privateCodeExactSourceReport,
      ]);

      expect(result.status).not.toBe(0);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain(
        "Private-code exact source evidence must not enable runtime matching",
      );
    });
  },
);

function createTempRoot(): string {
  const tempRoot = mkdtempSync(path.join(tmpdir(), "full-catalog-runtime-"));
  tempRoots.push(tempRoot);
  return tempRoot;
}

function writeJson(tempRoot: string, fileName: string, value: unknown): string {
  const filePath = path.join(tempRoot, fileName);
  writeFileSync(filePath, JSON.stringify(value, null, 2));
  return filePath;
}
