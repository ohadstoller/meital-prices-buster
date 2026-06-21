import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import {
  createReportCliRunner,
  REPORT_CLI_TEST_TIMEOUT_MS,
} from "../../../../test-utils/report-cli";

const runCli = createReportCliRunner(
  "scripts/product-identity/scan-source-price-gap-report.ts",
);
const tempRoots: string[] = [];

afterEach(() => {
  for (const tempRoot of tempRoots.splice(0)) {
    rmSync(tempRoot, { force: true, recursive: true });
  }
});

describe(
  "scan source/price gap report CLI",
  { timeout: REPORT_CLI_TEST_TIMEOUT_MS },
  () => {
    it("turns a live scan response into fail-closed source and price work queues", () => {
      const tempRoot = createTempRoot();
      const scanResponsePath = writeJson(tempRoot, "scan-response.json", {
        capabilityFlags: {
          broadFuzzyMatchingEnabled: false,
          guardedRuntimeCandidateMatchingEnabled: true,
          runtimeCandidateMatchingEnabled: true,
        },
        products: [
          {
            id: "matched_1",
            name: "עוגיות שוקולד ציפס",
            barcode: "8410376037883",
            pricePaid: 12.4,
            receiptLineTotal: 37.2,
            receiptQuantity: 3,
            receiptUnitPrice: 12.4,
            priceComparisonBasis: "receipt_unit_price",
            matchType: "source_code",
          },
        ],
        matchDiagnostics: [
          {
            lineId: "missing_price_1",
            status: "found_stale_or_no_comparable_price",
            reason: "matched_source_price_missing",
            canonicalProductId: "cp_1",
            matchKind: "source_code",
          },
          {
            lineId: "not_cheaper_1",
            status: "found_not_cheaper",
            reason: "matched_source_not_cheaper",
            canonicalProductId: "cp_2",
            matchKind: "source_code",
            selectedPrice: 14.9,
          },
          {
            lineId: "runtime_price_1",
            status: "found_stale_or_no_comparable_price",
            reason: "matched_runtime_candidate_price_missing",
            canonicalProductId: "cp_3",
            matchKind: "runtime_candidate",
          },
          {
            lineId: "ambiguous_price_1",
            status: "no_safe_match",
            reason: "ambiguous_receipt_unit_price",
            canonicalProductId: "cp_4",
            matchKind: "source_code",
          },
        ],
        unmatchedProducts: [
          {
            id: "missing_price_1",
            name: "פריכיות פלפל שחור 30 גרם",
            barcode: "7290110560300",
            pricePaid: 8.19,
            receiptLineTotal: 8.19,
            priceComparisonBasis: "line_total",
            reason: "matched_source_price_missing",
          },
          {
            id: "missing_price_blocked_1",
            name: "פריכיות מלח ים 30 גרם",
            barcode: "7290110560317",
            pricePaid: 0,
            priceComparisonBasis: "blocked_multiplier",
            reason: "matched_source_price_missing",
          },
          {
            id: "not_cheaper_1",
            name: "חרוזית קוקטייל זיתים",
            barcode: "7290113193017",
            pricePaid: 13.9,
            receiptLineTotal: 13.9,
            priceComparisonBasis: "line_total",
            reason: "matched_source_not_cheaper",
          },
          {
            id: "runtime_price_1",
            name: "אפונה 500 גרם",
            barcode: "3643684",
            pricePaid: 0,
            priceComparisonBasis: "blocked_columnar_price",
            reason: "matched_runtime_candidate_price_missing",
          },
          {
            id: "ambiguous_price_1",
            name: "ביצים שופרסל 12 יחידות",
            barcode: "7296073224709",
            pricePaid: 0,
            priceComparisonBasis: "blocked_columnar_price",
            reason: "ambiguous_receipt_unit_price",
          },
          {
            id: "staging_import_1",
            name: "חטיף חלבון",
            barcode: "7290018043295",
            pricePaid: 9.9,
            receiptLineTotal: 9.9,
            priceComparisonBasis: "line_total",
            reason: "no_seed_source_match",
          },
          {
            id: "global_gap_1",
            name: "מוצר גלובלי חסר",
            barcode: "7290110560324",
            pricePaid: 7.9,
            receiptLineTotal: 7.9,
            priceComparisonBasis: "line_total",
            reason: "no_seed_source_match",
          },
          {
            id: "ocr_line_99",
            name: "מס הזמנה",
            barcode: "520022732",
            pricePaid: 0,
            priceComparisonBasis: "blocked_columnar_price",
            reason: "no_seed_source_match",
          },
        ],
      });
      const stagingReportPath = writeJson(tempRoot, "staging.json", officialStagingReport([
        stagingRow({ code: "7290110560300", itemName: "פריכיות פלפל שחור 30 גרם" }),
        stagingRow({ code: "7290110560317", itemName: "פריכיות מלח ים 30 גרם" }),
        stagingRow({ code: "7290018043295", itemName: "חטיף חלבון" }),
      ]));

      const result = runCli([
        "--scan-response",
        scanResponsePath,
        "--staging-report",
        stagingReportPath,
        "--provenance-ref",
        "docs/data/live-nearby-layout-price-evidence-canary-2026-06-21.json",
      ]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(result.stderr).toBe("");
      expect(report).toMatchObject({
        artifact: "scan_source_price_gap_report",
        artifact_version: "1.0",
        status: "diagnostic_only_store_price_refresh_candidates_present",
        counts: {
          ambiguous_or_blocked_price_rows: 1,
          customer_facing_cheaper_rows: 1,
          exact_code_selected_staging_candidates: 1,
          private_or_header_context_rows: 1,
          located_but_not_cheaper_rows: 1,
          matched_source_price_missing_rows: 2,
          no_selected_staging_source_rows: 1,
          runtime_candidate_price_missing_rows: 1,
          rows_with_comparable_receipt_price: 5,
          rows_with_provided_staging_evidence: 3,
          total_scan_rows: 9,
        },
        input_refs: {
          provenance_ref:
            "docs/data/live-nearby-layout-price-evidence-canary-2026-06-21.json",
        },
        capability_flags: {
          mayActivateAliases: false,
          mayEnableBroadFuzzyMatching: false,
          mayPromoteArbitraryReceiptSupport: false,
          mayPromoteLiveProof: false,
          mayWriteCanonicalProducts: false,
          mayWriteSourceProducts: false,
          mayWriteStorePrices: false,
        },
      });
      expect(report.next_actions).toMatchObject({
        consider_controlled_source_import_from_selected_staging: 1,
        review_private_code_or_header_context: 1,
        inspect_broader_official_catalog_or_name_candidate: 1,
        keep_customer_facing_cheaper: 1,
        keep_located_not_cheaper: 1,
        refresh_store_prices_after_price_evidence: 1,
        refresh_store_prices_for_matched_source: 1,
        repair_receipt_price_evidence: 1,
        review_runtime_candidate_price_coverage: 1,
      });
      expect(report.rows).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            line_id: "missing_price_1",
            next_action: "refresh_store_prices_for_matched_source",
            staging_evidence: expect.objectContaining({ provided_staging_row_count: 1 }),
          }),
          expect.objectContaining({
            line_id: "missing_price_blocked_1",
            next_action: "refresh_store_prices_after_price_evidence",
          }),
          expect.objectContaining({
            line_id: "staging_import_1",
            next_action: "consider_controlled_source_import_from_selected_staging",
          }),
          expect.objectContaining({
            line_id: "ocr_line_99",
            code_scope: expect.objectContaining({ barcode_kind: "chain_private" }),
            next_action: "review_private_code_or_header_context",
          }),
        ]),
      );
    });

    it("fails closed if the staging report permits truth writes or fuzzy promotion", () => {
      const tempRoot = createTempRoot();
      const scanResponsePath = writeJson(tempRoot, "scan-response.json", {
        products: [],
        unmatchedProducts: [],
      });
      const stagingReportPath = writeJson(
        tempRoot,
        "staging.json",
        officialStagingReport([], { canonicalWritesAllowed: true }),
      );

      const result = runCli([
        "--scan-response",
        scanResponsePath,
        "--staging-report",
        stagingReportPath,
      ]);

      expect(result.status).toBe(1);
      expect(result.stderr).toContain(
        "Staging report capability flag must be present and false: canonicalWritesAllowed",
      );
    });

    it("fails closed if the staging report omits a required capability flag", () => {
      const tempRoot = createTempRoot();
      const scanResponsePath = writeJson(tempRoot, "scan-response.json", {
        products: [],
        unmatchedProducts: [],
      });
      const stagingReport = officialStagingReport([]);
      delete (stagingReport.capabilityFlags as Record<string, unknown>).storePricesWritten;
      const stagingReportPath = writeJson(tempRoot, "staging.json", stagingReport);

      const result = runCli([
        "--scan-response",
        scanResponsePath,
        "--staging-report",
        stagingReportPath,
      ]);

      expect(result.status).toBe(1);
      expect(result.stderr).toContain(
        "Staging report capability flag must be present and false: storePricesWritten",
      );
    });

    it("fails closed if the staging report has a non-boolean capability flag", () => {
      const tempRoot = createTempRoot();
      const scanResponsePath = writeJson(tempRoot, "scan-response.json", {
        products: [],
        unmatchedProducts: [],
      });
      const stagingReport = officialStagingReport([]);
      (stagingReport.capabilityFlags as Record<string, unknown>).fuzzyMatchingAllowed = "false";
      const stagingReportPath = writeJson(tempRoot, "staging.json", stagingReport);

      const result = runCli([
        "--scan-response",
        scanResponsePath,
        "--staging-report",
        stagingReportPath,
      ]);

      expect(result.status).toBe(1);
      expect(result.stderr).toContain(
        "Staging report capability flag must be present and false: fuzzyMatchingAllowed",
      );
    });
  },
);

function createTempRoot(): string {
  const tempRoot = mkdtempSync(path.join(tmpdir(), "scan-source-price-gap-report-"));
  tempRoots.push(tempRoot);
  return tempRoot;
}

function writeJson(tempRoot: string, fileName: string, value: unknown): string {
  const filePath = path.join(tempRoot, fileName);
  writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`);
  return filePath;
}

function officialStagingReport(
  stagingRows: unknown[],
  capabilityOverrides: Record<string, boolean> = {},
) {
  return {
    artifactKind: "official_catalog_staging_report",
    capabilityFlags: {
      aliasActivationAllowed: false,
      canonicalWritesAllowed: false,
      fuzzyMatchingAllowed: false,
      liveProofPromoted: false,
      productAliasesWritten: false,
      sourceProductsWritten: false,
      sourceTruthWritesAllowed: false,
      stagingRowsWritten: false,
      storePricesWritten: false,
      ...capabilityOverrides,
    },
    stagingRows,
  };
}

function stagingRow({ code, itemName }: { code: string; itemName: string }) {
  return {
    chain_code: "7290027600007",
    chain_key: "shufersal",
    code_classification: {
      barcodeKind: "global_ean13",
      isGlobalBarcode: true,
      normalizedCode: code,
    },
    item_code: code,
    item_name: itemName,
    item_price: 8.9,
    price_update_date: "2026-06-21",
    snapshot_date: "2026-06-21",
    source_file: "PriceFull7290027600007-007-179-20260621-030000.gz",
    source_row_ref: `PriceFull7290027600007-007-179-20260621-030000.gz#ItemCode=${code}`,
    store_code: "179",
    unit_price: 8.9,
  };
}
