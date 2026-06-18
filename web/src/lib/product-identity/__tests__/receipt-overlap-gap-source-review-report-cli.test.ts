import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import {
  createReportCliRunner,
  REPORT_CLI_TEST_TIMEOUT_MS,
} from "../../../../test-utils/report-cli";

const runCli = createReportCliRunner(
  "scripts/product-identity/receipt-overlap-gap-source-review-report.ts",
);
const tempRoots: string[] = [];

afterEach(() => {
  for (const tempRoot of tempRoots.splice(0)) {
    rmSync(tempRoot, { force: true, recursive: true });
  }
});

describe(
  "receipt-overlap gap source-review report CLI",
  { timeout: REPORT_CLI_TEST_TIMEOUT_MS },
  () => {
    it("keeps one-store-only cheaper exact-code gaps review-only without enabling writes", () => {
      const tempRoot = createTempRoot();
      const candidateReportPath = writeJson(tempRoot, "candidate-report.json", {
        artifact: "source_backed_alias_candidate_report",
        capability_flags: failClosedCandidateFlags(),
        coverage_gap_rows: [
          coverageGapRow({
            code: "8410376037883",
            chainKey: "rami_levy",
            sourceRowRef:
              "PriceFull7290058140886-055-202606181800.gz#row=1&ItemCode=8410376037883",
            storeCode: "055",
            itemPrice: 11.9,
            lineTotal: 37.2,
          }),
        ],
      });
      const stagingReportPath = writeJson(tempRoot, "staging-report.json", {
        artifactKind: "official_catalog_staging_report",
        capabilityFlags: failClosedStagingFlags(),
        stagingRows: [
          stagingRow({
            chainCode: "7290058140886",
            chainKey: "rami_levy",
            code: "8410376037883",
            itemPrice: 11.9,
            storeCode: "055",
          }),
        ],
      });

      const result = runCli([
        "--candidate-report",
        candidateReportPath,
        "--staging-report",
        stagingReportPath,
      ]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(result.stderr).toBe("");
      expect(report).toMatchObject({
        artifact: "receipt_overlap_gap_source_review_report",
        status: "blocked_no_barcode_compatible_two_selected_store_gap_candidates",
        counts: {
          alias_activation_candidates: 0,
          barcode_compatible_two_selected_store_candidates: 0,
          canonical_source_expansion_candidates: 0,
          gap_count: 1,
          one_store_exact_code_cheaper_candidates: 1,
          one_selected_store_only_gaps: 1,
          strictly_cheaper_official_price_gap_candidates: 1,
        },
        capability_flags: {
          mayActivateAliases: false,
          mayEnableFuzzyMatching: false,
          mayRunOcrE2eReleaseGateAsPromotion: false,
          mayWriteCanonicalProducts: false,
          mayWriteSourceProducts: false,
          mayWriteStorePrices: false,
        },
      });
      expect(report.gap_decisions[0]).toMatchObject({
        receipt_code: "8410376037883",
        missing_selected_stores: [
          {
            chain_key: "shufersal",
            chain_code: "7290027600007",
            store_code: "179",
          },
        ],
        evidence_quality: {
          barcode_compatible_two_selected_store_evidence: false,
          cheapest_one_store_exact_code_price: {
            chain_key: "rami_levy",
            item_price: 11.9,
            line_total: 37.2,
            savings: 25.3,
            store_code: "055",
          },
          one_store_exact_code_price_is_cheaper: true,
        },
        decisions: {
          canonical_source_expansion_candidate: false,
          cheaper_finding_status: "reviewable_one_store_exact_code_cheaper_evidence",
          gold_coverage_status: "blocked_one_selected_store_only",
          may_activate_alias: false,
          may_write_db: false,
          review_decision: "keep_review_only_one_store_cheaper_exact_code_evidence",
        },
      });
    });

    it("blocks one-store exact-code gaps when the official price is not cheaper", () => {
      const tempRoot = createTempRoot();
      const candidateReportPath = writeJson(tempRoot, "candidate-report.json", {
        artifact: "source_backed_alias_candidate_report",
        capability_flags: failClosedCandidateFlags(),
        coverage_gap_rows: [
          coverageGapRow({
            code: "7290000189192",
            chainKey: "shufersal",
            sourceRowRef:
              "PriceFull7290027600007-007-179-20260618-030825.gz#row=1&ItemCode=7290000189192",
            storeCode: "179",
            itemPrice: 24.9,
            lineTotal: 15.9,
          }),
        ],
      });
      const stagingReportPath = writeJson(tempRoot, "staging-report.json", {
        artifactKind: "official_catalog_staging_report",
        capabilityFlags: failClosedStagingFlags(),
        stagingRows: [
          stagingRow({
            chainCode: "7290027600007",
            chainKey: "shufersal",
            code: "7290000189192",
            itemPrice: 24.9,
            storeCode: "179",
          }),
        ],
      });

      const result = runCli([
        "--candidate-report",
        candidateReportPath,
        "--staging-report",
        stagingReportPath,
      ]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(result.stderr).toBe("");
      expect(report.counts).toMatchObject({
        one_store_exact_code_cheaper_candidates: 0,
        one_selected_store_only_gaps: 1,
        strictly_cheaper_official_price_gap_candidates: 0,
      });
      expect(report.gap_decisions[0]).toMatchObject({
        evidence_quality: {
          cheapest_one_store_exact_code_price: null,
          one_store_exact_code_price_is_cheaper: false,
        },
        decisions: {
          cheaper_finding_status: "blocked_no_strictly_cheaper_official_price",
          may_activate_alias: false,
          may_write_db: false,
          review_decision: "keep_blocked_missing_selected_store_evidence",
        },
      });
    });

    it("does not mark non-global source evidence as a cheaper exact-code candidate", () => {
      const tempRoot = createTempRoot();
      const candidateReportPath = writeJson(tempRoot, "candidate-report.json", {
        artifact: "source_backed_alias_candidate_report",
        capability_flags: failClosedCandidateFlags(),
        coverage_gap_rows: [
          coverageGapRow({
            code: "12345",
            chainKey: "rami_levy",
            sourceRowRef: "PriceFull7290058140886-055.gz#row=1&ItemCode=12345",
            storeCode: "055",
            itemPrice: 4.9,
            lineTotal: 12.9,
          }),
        ],
      });
      const stagingReportPath = writeJson(tempRoot, "staging-report.json", {
        artifactKind: "official_catalog_staging_report",
        capabilityFlags: failClosedStagingFlags(),
        stagingRows: [
          stagingRow({
            chainCode: "7290058140886",
            chainKey: "rami_levy",
            code: "12345",
            isGlobalBarcode: false,
            itemPrice: 4.9,
            normalizedCode: "12345",
            storeCode: "055",
          }),
        ],
      });

      const result = runCli([
        "--candidate-report",
        candidateReportPath,
        "--staging-report",
        stagingReportPath,
      ]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(result.stderr).toBe("");
      expect(report.counts).toMatchObject({
        one_store_exact_code_cheaper_candidates: 0,
        strictly_cheaper_official_price_gap_candidates: 0,
      });
      expect(report.gap_decisions[0]).toMatchObject({
        evidence_quality: {
          all_selected_rows_global_barcode: false,
          cheapest_one_store_exact_code_price: null,
          one_store_exact_code_price_is_cheaper: false,
        },
        decisions: {
          cheaper_finding_status: "blocked_non_global_barcode_source_evidence",
          may_activate_alias: false,
          may_write_db: false,
        },
      });
    });

    it("marks two selected-store barcode evidence as review-only and keeps writes disabled", () => {
      const tempRoot = createTempRoot();
      const candidateReportPath = writeJson(tempRoot, "candidate-report.json", {
        artifact: "source_backed_alias_candidate_report",
        capability_flags: failClosedCandidateFlags(),
        coverage_gap_rows: [
          coverageGapRow({
            code: "7290000189192",
            chainKey: "shufersal",
            sourceRowRef:
              "PriceFull7290027600007-007-179-20260618-030825.gz#row=1&ItemCode=7290000189192",
            storeCode: "179",
          }),
        ],
      });
      const stagingReportPath = writeJson(tempRoot, "staging-report.json", {
        artifactKind: "official_catalog_staging_report",
        capabilityFlags: failClosedStagingFlags(),
        stagingRows: [
          stagingRow({
            chainCode: "7290027600007",
            chainKey: "shufersal",
            code: "7290000189192",
            storeCode: "179",
          }),
          stagingRow({
            chainCode: "7290058140886",
            chainKey: "rami_levy",
            code: "7290000189192",
            storeCode: "055",
          }),
        ],
      });

      const result = runCli([
        "--candidate-report",
        candidateReportPath,
        "--staging-report",
        stagingReportPath,
      ]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(result.stderr).toBe("");
      expect(report).toMatchObject({
        status: "review_only_two_selected_store_gap_candidates_present",
        counts: {
          barcode_compatible_two_selected_store_candidates: 1,
          canonical_source_expansion_candidates: 1,
          strictly_cheaper_official_price_gap_candidates: 0,
        },
        capability_flags: {
          mayActivateAliases: false,
          mayEnableFuzzyMatching: false,
          mayWriteCanonicalProducts: false,
          mayWriteProductAliases: false,
          mayWriteSourceProducts: false,
          mayWriteStorePrices: false,
        },
      });
      expect(report.gap_decisions[0]).toMatchObject({
        decisions: {
          canonical_source_expansion_candidate: true,
          cheaper_finding_status: "blocked_no_strictly_cheaper_official_price",
          gold_coverage_status: "reviewable_two_selected_store_barcode_evidence",
          may_activate_alias: false,
          may_write_db: false,
          review_decision: "keep_review_only_two_store_evidence",
        },
      });
    });

    it("fails closed when official staging claims alias activation is allowed", () => {
      const tempRoot = createTempRoot();
      const candidateReportPath = writeJson(tempRoot, "candidate-report.json", {
        artifact: "source_backed_alias_candidate_report",
        capability_flags: failClosedCandidateFlags(),
        coverage_gap_rows: [],
      });
      const stagingReportPath = writeJson(tempRoot, "staging-report.json", {
        artifactKind: "official_catalog_staging_report",
        capabilityFlags: {
          ...failClosedStagingFlags(),
          aliasActivationAllowed: true,
        },
        stagingRows: [],
      });

      const result = runCli([
        "--candidate-report",
        candidateReportPath,
        "--staging-report",
        stagingReportPath,
      ]);

      expect(result.status).not.toBe(0);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain("aliasActivationAllowed must be false");
    });
  },
);

function createTempRoot() {
  const tempRoot = mkdtempSync(path.join(tmpdir(), "meital-receipt-gap-source-review-"));
  tempRoots.push(tempRoot);
  return tempRoot;
}
function writeJson(tempRoot: string, fileName: string, value: unknown) {
  const filePath = path.join(tempRoot, fileName);
  writeFileSync(filePath, JSON.stringify(value), "utf8");
  return filePath;
}

function coverageGapRow({
  chainKey,
  code,
  itemPrice = 15.9,
  lineTotal = 15.9,
  sourceRowRef,
  storeCode,
}: {
  chainKey: string;
  code: string;
  itemPrice?: number;
  lineTotal?: number;
  sourceRowRef: string;
  storeCode: string;
}) {
  return {
    receipt_code: code,
    receipt_code_shape: "global_ean13_shape",
    receipt_refs: [
      {
        line_total: lineTotal,
        parsed_name: "בדיקת מוצר",
        receipt_id: "ignored_local_receipt_023",
        row_id: "parsed_row_01",
      },
    ],
    source_evidence_refs: [sourceRowRef],
    source_rows: [
      {
        chain_key: chainKey,
        item_code: code,
        item_name: "בדיקת מוצר",
        item_price: itemPrice,
        price_update_date: "2026-06-18",
        source_file: sourceRowRef.split("#")[0],
        source_row_ref: sourceRowRef,
        store_code: storeCode,
      },
    ],
    pruned_candidate_score_count: 3,
    hard_gate_counts: {
      global_barcode_mismatch: 3,
    },
  };
}

function stagingRow({
  chainCode,
  chainKey,
  code,
  isGlobalBarcode = true,
  itemPrice = 15.9,
  normalizedCode = code,
  storeCode,
}: {
  chainCode: string;
  chainKey: string;
  code: string;
  isGlobalBarcode?: boolean;
  itemPrice?: number;
  normalizedCode?: string;
  storeCode: string;
}) {
  return {
    chain_code: chainCode,
    chain_key: chainKey,
    code_classification: {
      barcodeKind: "global_ean13",
      isGlobalBarcode,
      isWeighted: false,
      normalizedCode,
    },
    item_code: code,
    item_name: "בדיקת מוצר",
    item_price: itemPrice,
    price_update_date: "2026-06-18",
    source_file: `PriceFull${chainCode}-${storeCode}.gz`,
    source_row_ref: `PriceFull${chainCode}-${storeCode}.gz#row=1&ItemCode=${code}`,
    store_code: storeCode,
  };
}

function failClosedCandidateFlags() {
  return {
    mayActivateAliases: false,
    mayEnableFuzzyMatching: false,
    mayPromoteLiveProof: false,
    mayWriteDb: false,
  };
}

function failClosedStagingFlags() {
  return {
    aliasActivationAllowed: false,
    canonicalWritesAllowed: false,
    fuzzyMatchingAllowed: false,
    liveProofPromoted: false,
    productAliasesWritten: false,
    sourceProductsWritten: false,
    sourceTruthWritesAllowed: false,
    storePricesWritten: false,
  };
}
