import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import {
  createReportCliRunner,
  REPORT_CLI_TEST_TIMEOUT_MS,
} from "../../../../test-utils/report-cli";

const runCli = createReportCliRunner(
  "scripts/product-identity/current-receipt-exact-code-import-decision-report.ts",
);
const tempRoots: string[] = [];

afterEach(() => {
  for (const tempRoot of tempRoots.splice(0)) {
    rmSync(tempRoot, { force: true, recursive: true });
  }
});

describe(
  "current receipt exact-code import decision report CLI",
  { timeout: REPORT_CLI_TEST_TIMEOUT_MS },
  () => {
    it("classifies exact-code broader candidates without enabling writes or fuzzy matching", () => {
      const tempRoot = createTempRoot();
      const runtimeGapPath = writeJson(tempRoot, "runtime-gap.json", {
        artifact: "current_receipt_runtime_gap_report",
        capability_flags: failClosedRuntimeGapFlags(),
        rows: [
          runtimeGapRow({
            code: "8410376061772",
            decisionStatus: "candidate_for_broader_store_exact_code_import",
            lineId: "ocr_line_4",
            name: "גולון ללא גלוטן ש",
            quantity: 2,
            sourceRows: [
              sourceRow({
                code: "8410376061772",
                itemName: "גולון-ביסקויט ל.גלוט",
                price: 17.9,
                sourceRowRef:
                  "PriceFull7290058140886-005-202606171800.gz#row=2407&ItemCode=8410376061772",
              }),
            ],
            unitPrice: 20.9,
          }),
          runtimeGapRow({
            code: "8410376064353",
            decisionStatus: "blocked_unit_price_evidence_missing",
            lineId: "ocr_line_7",
            name: "ביסקוויט עם מילוי",
            quantity: null,
            sourceRows: [
              sourceRow({
                code: "8410376064353",
                itemName: "ביסקוויט עם מילוי",
                price: 18.9,
                sourceRowRef:
                  "PriceFull7290058140886-005-202606171800.gz#row=2472&ItemCode=8410376064353",
              }),
            ],
            unitPrice: null,
          }),
          runtimeGapRow({
            code: "7290016272796",
            decisionStatus: "blocked_no_strictly_cheaper_official_price",
            lineId: "ocr_line_8",
            name: "נייר טואלט רמי לו",
            quantity: null,
            sourceRows: [
              sourceRow({
                code: "7290016272796",
                itemName: "נייר טואלט רמי לו",
                price: 29.9,
                sourceRowRef:
                  "PriceFull7290058140886-005-202606171800.gz#row=5642&ItemCode=7290016272796",
              }),
            ],
            unitPrice: null,
          }),
          runtimeGapRow({
            code: "884912129512",
            decisionStatus: "filtered_existing_source_not_cheaper",
            lineId: "ocr_line_3",
            name: "דגני בוקר קוקו פבלס",
            quantity: null,
            sourceRows: [],
            unitPrice: null,
          }),
        ],
      });

      const result = runCli(["--runtime-gap-report", runtimeGapPath]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(result.stderr).toBe("");
      expect(report).toMatchObject({
        artifact: "current_receipt_exact_code_import_decision_report",
        status: "controlled_import_candidates_present",
        counts: {
          approved_for_existing_controlled_import: 1,
          blocked_not_strictly_cheaper: 1,
          blocked_unit_price_evidence_missing: 1,
          not_import_candidate: 1,
          total_rows: 4,
        },
        capability_flags: {
          mayActivateAliases: false,
          mayEnableRuntimeFuzzyMatching: false,
          mayPromoteLiveProof: false,
          mayWriteCanonicalProducts: false,
          mayWriteProductAliases: false,
          mayWriteSourceProducts: false,
          mayWriteStorePrices: false,
        },
      });
      expect(report.rows).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            decision: expect.objectContaining({
              next_action: "run_existing_controlled_exact_code_import",
              status: "approved_for_existing_controlled_import",
            }),
            receipt_code: "8410376061772",
            source_evidence: expect.objectContaining({
              cheapest_official_unit_price: 17.9,
              exact_code_source_row_count: 1,
              receipt_unit_price: 20.9,
            }),
          }),
          expect.objectContaining({
            decision: expect.objectContaining({
              next_action: "improve_receipt_unit_price_parser_before_import",
              status: "blocked_unit_price_evidence_missing",
            }),
            receipt_code: "8410376064353",
          }),
          expect.objectContaining({
            decision: expect.objectContaining({
              next_action: "keep_filtered_not_customer_facing",
              status: "blocked_not_strictly_cheaper",
            }),
            receipt_code: "7290016272796",
          }),
          expect.objectContaining({
            decision: expect.objectContaining({
              next_action: "no_import_action",
              status: "not_import_candidate",
            }),
            receipt_code: "884912129512",
          }),
        ]),
      );
    });

    it("fails closed if the runtime gap report advertises write or fuzzy capabilities", () => {
      const tempRoot = createTempRoot();
      const runtimeGapPath = writeJson(tempRoot, "runtime-gap.json", {
        artifact: "current_receipt_runtime_gap_report",
        capability_flags: {
          ...failClosedRuntimeGapFlags(),
          mayWriteSourceProducts: true,
        },
        rows: [],
      });

      const result = runCli(["--runtime-gap-report", runtimeGapPath]);

      expect(result.status).not.toBe(0);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain("mayWriteSourceProducts must be false");
    });

    it("blocks candidate-status rows that do not carry a global or source receipt code", () => {
      const tempRoot = createTempRoot();
      const runtimeGapPath = writeJson(tempRoot, "runtime-gap.json", {
        artifact: "current_receipt_runtime_gap_report",
        capability_flags: failClosedRuntimeGapFlags(),
        rows: [
          {
            ...runtimeGapRow({
              code: "3833648",
              decisionStatus: "candidate_for_broader_store_exact_code_import",
              lineId: "ocr_line_private",
              name: "קוד פרטי",
              quantity: 1,
              sourceRows: [
                sourceRow({
                  code: "3833648",
                  itemName: "קוד פרטי",
                  price: 10,
                  sourceRowRef:
                    "PriceFull7290058140886-005-202606171800.gz#row=100&ItemCode=3833648",
                }),
              ],
              unitPrice: 12,
            }),
            receipt_code_scope: "private_or_non_global_code",
          },
        ],
      });

      const result = runCli(["--runtime-gap-report", runtimeGapPath]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(report).toMatchObject({
        status: "blocked_source_evidence_missing",
        counts: {
          approved_for_existing_controlled_import: 0,
          blocked_source_evidence_missing: 1,
        },
      });
      expect(report.rows[0]).toMatchObject({
        decision: {
          blockers: expect.arrayContaining([
            "receipt_code_must_be_global_or_source_code_for_exact_code_import",
          ]),
          status: "blocked_source_evidence_missing",
        },
      });
    });
  },
);

function createTempRoot() {
  const tempRoot = mkdtempSync(path.join(tmpdir(), "meital-exact-code-import-decision-"));
  tempRoots.push(tempRoot);
  return tempRoot;
}

function writeJson(tempRoot: string, fileName: string, value: unknown) {
  const filePath = path.join(tempRoot, fileName);
  writeFileSync(filePath, JSON.stringify(value), "utf8");
  return filePath;
}

function runtimeGapRow({
  code,
  decisionStatus,
  lineId,
  name,
  quantity,
  sourceRows,
  unitPrice,
}: {
  code: string;
  decisionStatus: string;
  lineId: string;
  name: string;
  quantity: number | null;
  sourceRows: Array<ReturnType<typeof sourceRow>>;
  unitPrice: number | null;
}) {
  const cheapest = sourceRows[0] ?? null;
  const estimatedUnitSavings =
    cheapest?.item_price !== null && cheapest?.item_price !== undefined && unitPrice !== null
      ? Math.round((unitPrice - cheapest.item_price) * 100) / 100
      : null;
  return {
    api_status: "unmatched_or_filtered",
    decision: {
      blockers: [],
      next_action: "keep_unmatched_or_filtered",
      status: decisionStatus,
    },
    line_id: lineId,
    parsed_name: name,
    receipt_code: code,
    receipt_code_scope: "global_or_source_code",
    receipt_line_total: unitPrice !== null && quantity !== null ? unitPrice * quantity : null,
    receipt_quantity: quantity,
    receipt_unit_price: unitPrice,
    source_evidence: {
      broader_source_rows: sourceRows,
      cheapest_official_source_row: cheapest,
      cheapest_official_unit_price: cheapest?.item_price ?? null,
      estimated_line_savings:
        estimatedUnitSavings !== null && quantity !== null
          ? Math.round(estimatedUnitSavings * quantity * 100) / 100
          : null,
      estimated_unit_savings: estimatedUnitSavings,
      exact_code_source_row_count: sourceRows.length,
    },
  };
}

function sourceRow({
  code,
  itemName,
  price,
  sourceRowRef,
}: {
  code: string;
  itemName: string;
  price: number;
  sourceRowRef: string;
}) {
  return {
    chain_key: "rami_levy",
    item_code: code,
    item_name: itemName,
    item_price: price,
    price_update_date: "2026-06-17",
    source_file: sourceRowRef.split("#")[0],
    source_row_ref: sourceRowRef,
    store_code: "005",
  };
}

function failClosedRuntimeGapFlags() {
  return {
    mayActivateAliases: false,
    mayEnableRuntimeFuzzyMatching: false,
    mayPromoteLiveProof: false,
    mayWriteCanonicalProducts: false,
    mayWriteProductAliases: false,
    mayWriteSourceProducts: false,
    mayWriteStorePrices: false,
  };
}
