import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import {
  createReportCliRunner,
  REPORT_CLI_TEST_TIMEOUT_MS,
} from "../../../../test-utils/report-cli";

const runCli = createReportCliRunner(
  "scripts/product-identity/current-receipt-runtime-gap-report.ts",
);
const tempRoots: string[] = [];

afterEach(() => {
  for (const tempRoot of tempRoots.splice(0)) {
    rmSync(tempRoot, { force: true, recursive: true });
  }
});

describe(
  "current receipt runtime gap report CLI",
  { timeout: REPORT_CLI_TEST_TIMEOUT_MS },
  () => {
    it("keeps line-total-only broader source rows blocked until unit price evidence exists", () => {
      const tempRoot = createTempRoot();
      const scanResponsePath = writeJson(tempRoot, "scan-response.json", {
        capabilityFlags: {
          runtimeCandidateMatchingEnabled: true,
          broadFuzzyMatchingEnabled: false,
          fuzzyMatchingEnabled: false,
          guardedRuntimeCandidateMatchingEnabled: true,
        },
        products: [
          {
            id: "mvp_1",
            name: "עוגיות שוקולד ציפס ל",
            barcode: "8410376037883",
            pricePaid: 37.2,
            receiptLineTotal: 37.2,
            receiptQuantity: 3,
            receiptUnitPrice: 12.4,
            fairUnitPrice: 11.9,
            diff: 1.5,
            matchType: "barcode",
          },
        ],
        summary: {
          matchedCount: 1,
          receiptLineCount: 3,
          unmatchedCount: 2,
        },
        unmatchedProducts: [
          {
            id: "ocr_line_4",
            name: "גולון ללא גלוטן ש",
            barcode: "8410376061772",
            pricePaid: 41.8,
            reason: "no_seed_source_match",
          },
          {
            id: "ocr_line_8",
            name: "נייר טואלט רמי לו",
            barcode: "7290016272796",
            pricePaid: 29.9,
            reason: "no_seed_source_match",
          },
          {
            id: "ocr_line_9",
            name: "שם בלי קוד",
            barcode: null,
            pricePaid: 10.9,
            reason: "missing_code",
          },
          {
            id: "ocr_line_10",
            name: "קוד פרטי",
            barcode: "3833648",
            pricePaid: 18.9,
            reason: "no_seed_source_match",
          },
        ],
      });
      const sourceBackedReportPath = writeJson(tempRoot, "source-backed.json", {
        artifact: "source_backed_alias_candidate_report",
        capability_flags: failClosedSourceBackedFlags(),
        coverage_gap_rows: [
          coverageGapRow({
            code: "8410376061772",
            itemPrice: 17.9,
            lineTotal: 41.8,
            parsedName: "גולון ללא גלוטן ש",
            sourceRowRef:
              "PriceFull7290058140886-005-202606171800.gz#row=2407&ItemCode=8410376061772",
            storeCode: "005",
          }),
          coverageGapRow({
            code: "7290016272796",
            itemPrice: 29.9,
            lineTotal: 29.9,
            parsedName: "נייר טואלט רמי לו",
            sourceRowRef:
              "PriceFull7290058140886-005-202606171800.gz#row=5642&ItemCode=7290016272796",
            storeCode: "005",
          }),
        ],
      });

      const result = runCli([
        "--scan-response",
        scanResponsePath,
        "--source-backed-report",
        sourceBackedReportPath,
      ]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(result.stderr).toBe("");
      expect(report).toMatchObject({
        artifact: "current_receipt_runtime_gap_report",
        status: "blocked_unit_price_evidence_missing_for_broader_source_candidates",
        counts: {
          broader_source_exact_code_rows: 2,
          safe_broader_store_exact_code_import_candidates: 0,
          unit_price_evidence_blocked_rows: 1,
          already_customer_facing_cheaper_rows: 1,
          name_or_private_code_context_blocked_rows: 2,
          no_code_rows: 1,
          no_strictly_cheaper_official_source_rows: 1,
          private_or_non_global_code_rows: 1,
        },
        capability_flags: {
          mayEnableRuntimeFuzzyMatching: false,
          mayPromoteLiveProof: false,
          mayWriteCanonicalProducts: false,
          mayWriteSourceProducts: false,
          mayWriteStorePrices: false,
        },
      });
      expect(report.rows).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            receipt_code: "8410376061772",
            decision: expect.objectContaining({
              status: "blocked_unit_price_evidence_missing",
              next_action: "expose_or_parse_receipt_unit_price_before_import",
            }),
            source_evidence: expect.objectContaining({
              cheapest_official_unit_price: 17.9,
              cheaper_than_displayed_line_total: true,
              cheaper_than_receipt_unit_price: null,
            }),
          }),
          expect.objectContaining({
            receipt_code: "7290016272796",
            receipt_code_scope: "global_or_source_code",
            decision: expect.objectContaining({
              status: "blocked_no_strictly_cheaper_official_price",
              next_action: "keep_unmatched_or_filtered",
            }),
          }),
          expect.objectContaining({
            receipt_code: null,
            receipt_code_scope: "no_code",
            decision: expect.objectContaining({
              status: "blocked_name_only_source_context_required",
              next_action: "generate_guarded_runtime_candidate_source_context",
            }),
          }),
          expect.objectContaining({
            receipt_code: "3833648",
            receipt_code_scope: "private_or_non_global_code",
            decision: expect.objectContaining({
              status: "blocked_private_code_source_context_required",
              next_action: "regenerate_private_code_source_context",
            }),
          }),
        ]),
      );
    });

    it("marks broader exact-code candidates only when receipt unit price is explicit", () => {
      const tempRoot = createTempRoot();
      const scanResponsePath = writeJson(tempRoot, "scan-response.json", {
        products: [],
        summary: {},
        unmatchedProducts: [
          {
            id: "ocr_line_5",
            name: "ביסקוויט עם מילוי",
            barcode: "8410376064353",
            pricePaid: 120,
            receiptLineTotal: 120,
            receiptQuantity: 6,
            receiptUnitPrice: 20,
            reason: "no_seed_source_match",
          },
        ],
      });
      const sourceBackedReportPath = writeJson(tempRoot, "source-backed.json", {
        artifact: "source_backed_alias_candidate_report",
        capability_flags: failClosedSourceBackedFlags(),
        coverage_gap_rows: [
          coverageGapRow({
            code: "8410376064353",
            itemPrice: 18.9,
            lineTotal: 120,
            parsedName: "ביסקוויט עם מילוי",
            sourceRowRef:
              "PriceFull7290058140886-005-202606171800.gz#row=2472&ItemCode=8410376064353",
            storeCode: "005",
          }),
        ],
      });

      const result = runCli([
        "--scan-response",
        scanResponsePath,
        "--source-backed-report",
        sourceBackedReportPath,
      ]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(result.stderr).toBe("");
      expect(report).toMatchObject({
        status: "review_only_broader_store_exact_code_candidates_present",
        counts: {
          safe_broader_store_exact_code_import_candidates: 1,
          unit_price_evidence_blocked_rows: 0,
        },
      });
      expect(report.rows[0]).toMatchObject({
        receipt_code: "8410376064353",
        decision: {
          status: "candidate_for_broader_store_exact_code_import",
          next_action: "controlled_broader_store_exact_code_import",
        },
        source_evidence: {
          cheapest_official_unit_price: 18.9,
          cheaper_than_receipt_unit_price: true,
          estimated_unit_savings: 1.1,
          estimated_line_savings: 6.6,
        },
      });
    });

    it("fails closed when the source-backed report allows writes or fuzzy matching", () => {
      const tempRoot = createTempRoot();
      const scanResponsePath = writeJson(tempRoot, "scan-response.json", {
        products: [],
        summary: {},
        unmatchedProducts: [],
      });
      const sourceBackedReportPath = writeJson(tempRoot, "source-backed.json", {
        artifact: "source_backed_alias_candidate_report",
        capability_flags: {
          ...failClosedSourceBackedFlags(),
          mayEnableFuzzyMatching: true,
        },
        coverage_gap_rows: [],
      });

      const result = runCli([
        "--scan-response",
        scanResponsePath,
        "--source-backed-report",
        sourceBackedReportPath,
      ]);

      expect(result.status).not.toBe(0);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain("mayEnableFuzzyMatching must be false");
    });
  },
);

function createTempRoot() {
  const tempRoot = mkdtempSync(path.join(tmpdir(), "meital-runtime-gap-report-"));
  tempRoots.push(tempRoot);
  return tempRoot;
}

function writeJson(tempRoot: string, fileName: string, value: unknown) {
  const filePath = path.join(tempRoot, fileName);
  writeFileSync(filePath, JSON.stringify(value), "utf8");
  return filePath;
}

function coverageGapRow({
  code,
  itemPrice,
  lineTotal,
  parsedName,
  sourceRowRef,
  storeCode,
}: {
  code: string;
  itemPrice: number;
  lineTotal: number;
  parsedName: string;
  sourceRowRef: string;
  storeCode: string;
}) {
  return {
    receipt_code: code,
    receipt_code_shape: "global_ean13_shape",
    receipt_refs: [
      {
        line_total: lineTotal,
        parsed_name: parsedName,
        receipt_id: "ignored_local_receipt_023",
        row_id: "parsed_row_01",
      },
    ],
    source_evidence_refs: [sourceRowRef],
    source_rows: [
      {
        chain_key: "rami_levy",
        item_code: code,
        item_name: parsedName,
        item_price: itemPrice,
        price_update_date: "2026-06-17",
        source_file: sourceRowRef.split("#")[0],
        source_row_ref: sourceRowRef,
        store_code: storeCode,
      },
    ],
  };
}

function failClosedSourceBackedFlags() {
  return {
    mayActivateAliases: false,
    mayEnableFuzzyMatching: false,
    mayPromoteLiveProof: false,
    mayWriteDb: false,
  };
}
