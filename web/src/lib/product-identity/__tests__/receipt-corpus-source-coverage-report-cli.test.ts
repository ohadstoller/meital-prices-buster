import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import {
  createReportCliRunner,
  REPORT_CLI_TEST_TIMEOUT_MS,
} from "../../../../test-utils/report-cli";

const runCli = createReportCliRunner(
  "scripts/product-identity/receipt-corpus-source-coverage-report.ts",
);
const tempRoots: string[] = [];

afterEach(() => {
  for (const tempRoot of tempRoots.splice(0)) {
    rmSync(tempRoot, { force: true, recursive: true });
  }
});

describe(
  "receipt corpus source coverage report CLI",
  { timeout: REPORT_CLI_TEST_TIMEOUT_MS },
  () => {
    it("uses explicit receipt unit price before creating review-only source candidates", () => {
      const tempRoot = createTempRoot();
      const corpusPath = writeJson(tempRoot, "corpus.json", {
        artifact: "live_ocr_corpus_smoke",
        parsed_rows_included: true,
        scans: [
          {
            receipt_id: "ignored_local_receipt_001",
            parsedRows: [
              {
                row_id: "parsed_row_01",
                code: "8410376037883",
                code_shape: "global_ean13_shape",
                name: "עוגיות שוקולד ציפס ל",
                line_total: 37.2,
                receipt_line_total: 37.2,
                receipt_quantity: 3,
                receipt_unit_price: 12.4,
                matched_seed_source: true,
                unmatched_reason: null,
              },
              {
                row_id: "parsed_row_02",
                code: "8410376061772",
                code_shape: "global_ean13_shape",
                name: "גולון ללא גלוטן ש",
                line_total: 41.8,
                receipt_line_total: null,
                receipt_quantity: null,
                receipt_unit_price: null,
                matched_seed_source: false,
                unmatched_reason: "no_seed_source_match",
              },
              {
                row_id: "parsed_row_03",
                code: "8410376064353",
                code_shape: "global_ean13_shape",
                name: "ביסקוויט עם מילוי קר",
                line_total: 120,
                receipt_line_total: 120,
                receipt_quantity: 6,
                receipt_unit_price: 20,
                matched_seed_source: false,
                unmatched_reason: "no_seed_source_match",
              },
              {
                row_id: "parsed_row_04",
                code: "7290016272796",
                code_shape: "global_ean13_shape",
                name: "נייר טואלט רמי לו",
                line_total: 29.9,
                receipt_line_total: 29.9,
                receipt_quantity: null,
                receipt_unit_price: null,
                matched_seed_source: false,
                unmatched_reason: "no_seed_source_match",
              },
            ],
          },
        ],
      });
      const sourceBackedReportPath = writeJson(tempRoot, "source-backed.json", {
        artifact: "source_backed_alias_candidate_report",
        capability_flags: failClosedFlags(),
        candidates: [
          {
            receipt_code: "8410376037883",
            source_rows: [
              sourceRow({
                code: "8410376037883",
                itemPrice: 11.9,
                rowRef: "PriceFull7290058140886-005.gz#row=1&ItemCode=8410376037883",
              }),
            ],
          },
        ],
        coverage_gap_rows: [
          {
            receipt_code: "8410376061772",
            source_rows: [
              sourceRow({
                code: "8410376061772",
                itemPrice: 17.9,
                rowRef: "PriceFull7290058140886-005.gz#row=2&ItemCode=8410376061772",
              }),
            ],
          },
          {
            receipt_code: "8410376064353",
            source_rows: [
              sourceRow({
                code: "8410376064353",
                itemPrice: 18.9,
                rowRef: "PriceFull7290058140886-005.gz#row=3&ItemCode=8410376064353",
              }),
            ],
          },
          {
            receipt_code: "7290016272796",
            source_rows: [
              sourceRow({
                code: "7290016272796",
                itemPrice: 29.9,
                rowRef: "PriceFull7290058140886-005.gz#row=4&ItemCode=7290016272796",
              }),
            ],
          },
        ],
      });

      const result = runCli([
        "--corpus",
        corpusPath,
        "--source-backed-report",
        sourceBackedReportPath,
      ]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(result.stderr).toBe("");
      expect(report).toMatchObject({
        artifact: "receipt_corpus_source_coverage_report",
        status: "review_only_strict_source_candidates_present",
        counts: {
          parsed_rows: 4,
          parsed_rows_with_code: 4,
          parsed_rows_with_receipt_quantity: 2,
          parsed_rows_with_receipt_unit_price: 2,
          already_customer_facing_cheaper_rows: 1,
          source_backed_rows: 4,
          review_only_strict_source_candidates: 1,
          unit_price_evidence_blocked_rows: 1,
          source_price_not_cheaper_rows: 1,
        },
        capability_flags: {
          mayWriteSourceProducts: false,
          mayWriteStorePrices: false,
          mayActivateAliases: false,
          mayEnableFuzzyMatching: false,
          mayPromoteLiveProof: false,
        },
      });
      expect(report.rows).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            receipt_code: "8410376061772",
            decision: expect.objectContaining({
              status: "blocked_unit_price_evidence_missing",
            }),
          }),
          expect.objectContaining({
            receipt_code: "8410376064353",
            receipt_quantity: 6,
            receipt_unit_price: 20,
            decision: expect.objectContaining({
              status: "review_only_strict_source_candidate",
            }),
          }),
          expect.objectContaining({
            receipt_code: "7290016272796",
            decision: expect.objectContaining({
              status: "blocked_no_strictly_cheaper_official_price",
            }),
          }),
        ]),
      );
    });

    it("fails closed when corpus rows were not included", () => {
      const tempRoot = createTempRoot();
      const corpusPath = writeJson(tempRoot, "corpus.json", {
        artifact: "live_ocr_corpus_smoke",
        parsed_rows_included: false,
        scans: [],
      });
      const sourceBackedReportPath = writeJson(tempRoot, "source-backed.json", {
        artifact: "source_backed_alias_candidate_report",
        capability_flags: failClosedFlags(),
      });

      const result = runCli([
        "--corpus",
        corpusPath,
        "--source-backed-report",
        sourceBackedReportPath,
      ]);

      expect(result.status).toBe(1);
      expect(result.stderr).toContain("Corpus input must be generated with parsed rows included.");
    });
  },
);

function createTempRoot() {
  const tempRoot = mkdtempSync(path.join(tmpdir(), "meital-corpus-source-coverage-"));
  tempRoots.push(tempRoot);
  return tempRoot;
}

function writeJson(tempRoot: string, filename: string, value: unknown) {
  const filePath = path.join(tempRoot, filename);
  writeFileSync(filePath, JSON.stringify(value, null, 2));
  return filePath;
}

function sourceRow({
  code,
  itemPrice,
  rowRef,
}: {
  code: string;
  itemPrice: number;
  rowRef: string;
}) {
  return {
    chain_key: "rami_levy",
    item_code: code,
    item_name: `source ${code}`,
    item_price: itemPrice,
    price_update_date: "2026-06-19",
    source_file: "PriceFull7290058140886-005.gz",
    source_row_ref: rowRef,
    store_code: "005",
  };
}

function failClosedFlags() {
  return {
    mayActivateAliases: false,
    mayEnableFuzzyMatching: false,
    mayPromoteLiveProof: false,
    mayWriteDb: false,
  };
}
