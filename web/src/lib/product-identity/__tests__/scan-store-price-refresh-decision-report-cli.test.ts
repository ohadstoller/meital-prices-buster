import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import {
  createReportCliRunner,
  REPORT_CLI_TEST_TIMEOUT_MS,
} from "../../../../test-utils/report-cli";

const runCli = createReportCliRunner(
  "scripts/product-identity/scan-store-price-refresh-decision-report.ts",
);
const tempRoots: string[] = [];

afterEach(() => {
  for (const tempRoot of tempRoots.splice(0)) {
    rmSync(tempRoot, { force: true, recursive: true });
  }
});

describe(
  "scan store-price refresh decision report CLI",
  { timeout: REPORT_CLI_TEST_TIMEOUT_MS },
  () => {
    it("accepts only comparable-price source matches and blocks all writes", () => {
      const tempRoot = createTempRoot();
      const gapReportPath = writeJson(tempRoot, "gap-report.json", {
        artifact: "scan_source_price_gap_report",
        artifact_version: "1.0",
        capability_flags: disabledCapabilityFlags(),
        input_refs: {
          provenance_ref: "docs/data/live-nearby-layout-price-evidence-canary-2026-06-21.json",
          scan_response_ref: "local_artifact:scan.json",
          staging_report_ref: "local_artifact:staging.json",
        },
        rows: [
          reportRow({
            lineId: "comparable_1",
            nextAction: "refresh_store_prices_for_matched_source",
            code: "7290113192577",
            name: "כרוב כבוש בית השיטה 560 יח",
            hasComparableReceiptPrice: true,
            receiptLineTotal: 8.19,
          }),
          reportRow({
            lineId: "blocked_1",
            nextAction: "refresh_store_prices_after_price_evidence",
            code: "7290110560300",
            name: "פריכיות פלפל שחור30 גרם",
            hasComparableReceiptPrice: false,
          }),
          reportRow({
            lineId: "not_cheaper_1",
            nextAction: "keep_located_not_cheaper",
            code: "7290014759985",
            name: "גבינת פרמזן גבע 200 גר",
            hasComparableReceiptPrice: true,
          }),
        ],
      });

      const result = runCli([
        "--gap-report",
        gapReportPath,
        "--provenance-ref",
        "docs/data/live-shufersal-online-source-price-gap-triage-2026-06-21.json",
      ]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(result.stderr).toBe("");
      expect(report).toMatchObject({
        artifact: "scan_store_price_refresh_decision_report",
        artifact_version: "1.0",
        status: "refresh_candidates_present",
        input_refs: {
          gap_report_ref: expect.stringMatching(/^local_artifact:/u),
          provenance_ref: "docs/data/live-shufersal-online-source-price-gap-triage-2026-06-21.json",
        },
        counts: {
          accepted_refresh_candidate_rows: 1,
          blocked_until_price_evidence_rows: 1,
          ignored_rows: 1,
          unique_item_codes: 1,
          total_rows: 3,
        },
        capability_flags: {
          mayEnableBroadFuzzyMatching: false,
          mayPromoteArbitraryReceiptSupport: false,
          mayPromoteLiveProof: false,
          mayWriteCanonicalProducts: false,
          mayWriteProductAliases: false,
          mayWriteSourceProducts: false,
          mayWriteStorePrices: false,
        },
      });
      expect(report.accepted_refresh_candidates).toEqual([
        expect.objectContaining({
          identity_authority: "official_source_row",
          line_id: "comparable_1",
          parsed_name_role: "diagnostic_only",
          refresh_keys: expect.arrayContaining([
            expect.objectContaining({
              chain_key: "shufersal",
              item_code: "7290113192577",
              source_row_ref:
                "PriceFull7290027600007-007-179-20260619-030000.gz#ItemCode=7290113192577",
              store_code: "179",
            }),
          ]),
          receipt_code: "7290113192577",
          source_rows: expect.arrayContaining([
            expect.objectContaining({ chain_key: "shufersal", item_price: 11.9 }),
            expect.objectContaining({ chain_key: "rami_levy", item_price: 8.6 }),
          ]),
        }),
      ]);
      expect(report.blocked_rows).toEqual([
        expect.objectContaining({
          line_id: "blocked_1",
          blocker: "receipt_price_evidence_not_comparable",
        }),
      ]);
    });

    it("blocks refresh candidates whose official source rows do not match the receipt code", () => {
      const tempRoot = createTempRoot();
      const gapReportPath = writeJson(tempRoot, "gap-report.json", {
        artifact: "scan_source_price_gap_report",
        artifact_version: "1.0",
        capability_flags: disabledCapabilityFlags(),
        input_refs: {},
        rows: [
          {
            ...reportRow({
              lineId: "mismatched_source_row_1",
              nextAction: "refresh_store_prices_for_matched_source",
              code: "7290113192577",
              name: "כרוב כבוש בית השיטה 560 יח",
              hasComparableReceiptPrice: true,
              receiptLineTotal: 8.19,
            }),
            staging_evidence: {
              chain_count: 1,
              cheapest_unit_price: 8.6,
              provided_staging_row_count: 1,
              source_rows: [
                {
                  chain_key: "rami_levy",
                  item_code: "7290113199996",
                  item_name: "כרוב כבוש אחר",
                  item_price: 8.6,
                  price_update_date: "2025-01-01",
                  source_file: "PriceFull7290058140886-055-202606191200.gz",
                  source_row_ref:
                    "PriceFull7290058140886-055-202606191200.gz#ItemCode=7290113199996",
                  store_code: "055",
                },
              ],
              store_count: 1,
            },
          },
        ],
      });

      const result = runCli(["--gap-report", gapReportPath]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(report.counts.accepted_refresh_candidate_rows).toBe(0);
      expect(report.blocked_rows).toEqual([
        expect.objectContaining({
          blocker: "official_source_row_identity_invariant_failed",
          line_id: "mismatched_source_row_1",
        }),
      ]);
    });

    it("groups repeated exact-code receipt rows into one refresh candidate", () => {
      const tempRoot = createTempRoot();
      const gapReportPath = writeJson(tempRoot, "gap-report.json", {
        artifact: "scan_source_price_gap_report",
        artifact_version: "1.0",
        capability_flags: disabledCapabilityFlags(),
        input_refs: {},
        rows: [
          reportRow({
            lineId: "rami_duplicate_1",
            nextAction: "refresh_store_prices_for_matched_source",
            code: "7290000104836",
            name: "שעועית עדינה ש",
            hasComparableReceiptPrice: true,
            receiptLineTotal: 21.9,
          }),
          reportRow({
            lineId: "rami_duplicate_2",
            nextAction: "refresh_store_prices_for_matched_source",
            code: "7290000104836",
            name: "שעועית עדינה ש",
            hasComparableReceiptPrice: true,
            receiptLineTotal: 21.9,
          }),
        ],
      });

      const result = runCli(["--gap-report", gapReportPath]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(report.counts).toMatchObject({
        accepted_refresh_candidate_rows: 1,
        total_rows: 2,
        unique_item_codes: 1,
      });
      expect(report.accepted_refresh_candidates).toEqual([
        expect.objectContaining({
          line_id: "rami_duplicate_1",
          receipt_code: "7290000104836",
          receipt_line_refs: ["rami_duplicate_1", "rami_duplicate_2"],
          duplicate_receipt_line_count: 2,
        }),
      ]);
    });

    it("blocks refresh candidates whose source-price-missing reason is absent", () => {
      const tempRoot = createTempRoot();
      const gapReportPath = writeJson(tempRoot, "gap-report.json", {
        artifact: "scan_source_price_gap_report",
        artifact_version: "1.0",
        capability_flags: disabledCapabilityFlags(),
        input_refs: {},
        rows: [
          {
            ...reportRow({
              lineId: "missing_reason_1",
              nextAction: "refresh_store_prices_for_matched_source",
              code: "7290113192577",
              name: "כרוב כבוש בית השיטה 560 יח",
              hasComparableReceiptPrice: true,
              receiptLineTotal: 8.19,
            }),
            unmatched_reason: "no_seed_source_match",
          },
        ],
      });

      const result = runCli(["--gap-report", gapReportPath]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(report.counts.accepted_refresh_candidate_rows).toBe(0);
      expect(report.counts.blocked_until_price_evidence_rows).toBe(1);
      expect(report.blocked_rows).toEqual([
        expect.objectContaining({
          blocker: "source_price_missing_reason_required",
          line_id: "missing_reason_1",
        }),
      ]);
    });

    it("fails closed if the source gap report permits writes or promotions", () => {
      const tempRoot = createTempRoot();
      const gapReportPath = writeJson(tempRoot, "gap-report.json", {
        artifact: "scan_source_price_gap_report",
        artifact_version: "1.0",
        capability_flags: {
          ...disabledCapabilityFlags(),
          mayWriteStorePrices: true,
        },
        input_refs: {},
        rows: [],
      });

      const result = runCli(["--gap-report", gapReportPath]);

      expect(result.status).toBe(1);
      expect(result.stderr).toContain(
        "Gap report capability flag must be present and false: mayWriteStorePrices",
      );
    });
  },
);

function createTempRoot(): string {
  const tempRoot = mkdtempSync(path.join(tmpdir(), "scan-store-price-refresh-decision-"));
  tempRoots.push(tempRoot);
  return tempRoot;
}

function writeJson(tempRoot: string, fileName: string, value: unknown): string {
  const filePath = path.join(tempRoot, fileName);
  writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`);
  return filePath;
}

function disabledCapabilityFlags() {
  return {
    mayActivateAliases: false,
    mayEnableBroadFuzzyMatching: false,
    mayPromoteArbitraryReceiptSupport: false,
    mayPromoteLiveProof: false,
    mayWriteCanonicalProducts: false,
    mayWriteProductAliases: false,
    mayWriteSourceProducts: false,
    mayWriteStorePrices: false,
  };
}

function reportRow({
  code,
  hasComparableReceiptPrice,
  lineId,
  name,
  nextAction,
  receiptLineTotal = null,
}: {
  code: string;
  hasComparableReceiptPrice: boolean;
  lineId: string;
  name: string;
  nextAction: string;
  receiptLineTotal?: number | null;
}) {
  return {
    line_id: lineId,
    next_action: nextAction,
    parsed_name: name,
    receipt_code: code,
    price_evidence: {
      basis: hasComparableReceiptPrice ? "line_total" : "blocked_columnar_price",
      has_comparable_receipt_price: hasComparableReceiptPrice,
      line_total: receiptLineTotal,
      quantity: null,
      receipt_unit_price: null,
    },
    staging_evidence: {
      chain_count: 2,
      cheapest_unit_price: 8.6,
      provided_staging_row_count: 2,
      source_rows: [
        {
          chain_key: "shufersal",
          item_code: code,
          item_name: name,
          item_price: 11.9,
          price_update_date: "2025-01-13",
          source_file: "PriceFull7290027600007-007-179-20260619-030000.gz",
          source_row_ref: `PriceFull7290027600007-007-179-20260619-030000.gz#ItemCode=${code}`,
          store_code: "179",
        },
        {
          chain_key: "rami_levy",
          item_code: code,
          item_name: name,
          item_price: 8.6,
          price_update_date: "2025-01-01",
          source_file: "PriceFull7290058140886-055-202606191200.gz",
          source_row_ref: `PriceFull7290058140886-055-202606191200.gz#ItemCode=${code}`,
          store_code: "055",
        },
      ],
      store_count: 2,
    },
    unmatched_reason: "matched_source_price_missing",
  };
}
