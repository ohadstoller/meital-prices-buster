import { execFile } from "node:child_process";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { afterEach, describe, expect, it } from "vitest";

const execFileAsync = promisify(execFile);
const repoRoot = path.join(process.cwd(), "..");
const scriptPath = path.join(repoRoot, "web/scripts/ocr/live-ocr-corpus-smoke.mjs");
const tempRoots: string[] = [];

interface SmokeReport {
  artifact: "live_ocr_corpus_smoke";
  status:
    | "test_only_not_evidence"
    | "blocked_expected_ocr_no_images"
    | "blocked_expected_ocr_not_attempted";
  output_sanitized: true;
  provider_text_persisted: false;
  receipt_paths_persisted: false;
  receipt_filenames_persisted: false;
  parsed_rows_included: boolean;
  images_uploaded: number;
  source_catalog: {
    source_catalog_ref: "docs/data/mvp-canonical-seed-fixture.json";
    fixture_status: string;
    source_product_rows: number;
    unique_source_codes: number;
    code_shape: {
      total_codes: number;
      unique_codes: number;
      global_ean13_codes: number;
      global_upca_codes: number;
      other_numeric_codes: number;
      non_numeric_codes: number;
    };
  };
  aggregate: {
    http_status_counts: Record<string, number>;
    evidence_status_counts: Record<string, number>;
    error_code_counts: Record<string, number>;
    ocr_attempted_count: number;
    detected_receipt_total_count: number;
    customer_facing_cheaper_rows: number;
    located_but_not_cheaper_rows: number;
    located_rows: number;
    matched_product_count: number;
    runtime_candidate_located_rows: number;
    unmatched_product_count: number;
    scans_with_matched_products: number;
    scans_with_live_price_comparison: number;
    intake_mode_counts: Record<string, number>;
    unmatched_reason_counts: Record<string, number>;
    parsed_code_shape: {
      total_codes: number;
      unique_codes: number;
      sum_unique_codes_per_scan: number;
      global_ean13_codes: number;
      global_upca_codes: number;
      other_numeric_codes: number;
      non_numeric_codes: number;
    };
    parsed_source_overlap: {
      total_parsed_code_hits: number;
      unique_parsed_code_hits: number;
      total_parsed_code_misses: number;
      unique_parsed_code_misses: number;
      ean13_parsed_code_hits: number;
      upca_parsed_code_hits: number;
      other_numeric_parsed_code_hits: number;
      non_numeric_parsed_code_hits: number;
      unmatched_no_seed_source_match_rows: number;
      matching_or_proof_ready: false;
    };
    parsed_row_shape: {
      total_rows: number;
      rows_with_code: number;
      rows_without_code: number;
      rows_with_receipt_line_total: number;
      rows_with_receipt_quantity: number;
      rows_with_receipt_unit_price: number;
      rows_with_comparable_receipt_price: number;
      rows_with_blocked_receipt_price: number;
      rows_blocked_by_quantity_price: number;
      matched_rows_without_code: number;
      unmatched_rows_without_code: number;
    };
    intake_diagnostics: {
      scans_with_diagnostics: number;
      ocr_line_count_total: number;
      normalized_candidate_count_total: number;
      rejected_row_count_total: number;
      parsed_line_count_total: number;
      strategy_counts: Record<string, number>;
      layout_counters: {
        pages: number;
        blocks: number;
        tokens: number;
      };
      scans_with_layout_tokens: number;
      scans_with_rejected_rows: number;
    };
  };
  scans: Array<{
    ordinal: number;
    mode: string | null;
    ocrAttempted: boolean;
    detectedReceiptTotal: number | null;
    customerFacingCheaperRows: number;
    locatedButNotCheaperRows: number;
    locatedRows: number;
    products: number;
    runtimeCandidateLocatedRows: number;
    unmatched: number;
    unmatchedReasonCounts: Record<string, number>;
    sanitized_header_text?: string | null;
    parsedCodeShape: {
      total_codes: number;
      unique_codes: number;
      global_ean13_codes: number;
      global_upca_codes: number;
      other_numeric_codes: number;
      non_numeric_codes: number;
    };
    parsedRowShape: {
      total_rows: number;
      rows_with_code: number;
      rows_without_code: number;
      rows_with_receipt_line_total: number;
      rows_with_receipt_quantity: number;
      rows_with_receipt_unit_price: number;
      rows_with_comparable_receipt_price: number;
      rows_with_blocked_receipt_price: number;
      rows_blocked_by_quantity_price: number;
      matched_rows_without_code: number;
      unmatched_rows_without_code: number;
    };
    intakeDiagnostics: {
      ocrLineCount: number;
      normalizedCandidateCount: number;
      rejectedRowCount: number;
      strategyCounts: Record<string, number>;
      layoutCounters: {
        pages: number;
        blocks: number;
        tokens: number;
      };
      parsedLineCount: number;
    } | null;
    parsedRows?: Array<{
      row_id: string;
      code: string | null;
      code_shape: string | null;
      name: string | null;
      name_source: string | null;
      line_total: number | null;
      receipt_line_total: number | null;
      price_comparison_basis: string | null;
      receipt_quantity: number | null;
      receipt_unit_price: number | null;
      matched_seed_source: boolean;
      unmatched_reason: string | null;
    }>;
  }>;
  evidence_boundaries: Record<string, false>;
  failure_summary: {
    expected_ocr_no_images: boolean;
    expected_ocr_not_attempted: number;
  };
}

afterEach(() => {
  for (const tempRoot of tempRoots.splice(0)) {
    rmSync(tempRoot, { recursive: true, force: true });
  }
});

describe("live OCR corpus smoke harness", () => {
  it("uploads images with the receiptImage field and emits sanitized aggregate JSON", async () => {
    const receiptCorpus = createReceiptCorpus([
      ["first-visible-name.jpg", "first-image"],
      ["second-visible-name.jpeg", "second-image"],
    ]);
    const api = await startFakeApi({
      scanResponseForOrdinal: (ordinal) => ({
        sessionId: `scan_${ordinal}`,
        products: ordinal === 1 ? [{ id: "matched", barcode: "7290004131074" }] : [],
        unmatchedProducts:
          ordinal === 2
            ? [{ id: "unmatched", barcode: "7290000000002", reason: "no_seed_source_match" }]
            : [],
        intake: {
          mode: "google_vision_ocr_code_price_lines",
          ocrAttempted: true,
          evidenceStatus: "ocr_output_test_only_not_benchmark_accepted",
          detectedReceiptTotal: ordinal === 1 ? 7.35 : null,
          diagnostics:
            ordinal === 1
              ? {
                  ocrLineCount: 12,
                  normalizedCandidateCount: 2,
                  rejectedRowCount: 1,
                  strategyCounts: {
                    inline_code_name_price_row: 1,
                    layout_columnar_code_name_row: 1,
                  },
                  layoutCounters: {
                    pages: 1,
                    blocks: 3,
                    tokens: 44,
                  },
                  parsedLineCount: 1,
                }
              : {
                  ocrLineCount: 8,
                  normalizedCandidateCount: 1,
                  rejectedRowCount: 0,
                  strategyCounts: {
                    inline_code_name_price_row: 1,
                  },
                  layoutCounters: {
                    pages: 1,
                    blocks: 2,
                    tokens: 25,
                  },
                  parsedLineCount: 1,
                },
        },
        capabilityFlags: {
          storePricesAvailable: true,
          livePriceComparisonReady: ordinal === 1,
        },
      }),
    });

    try {
      const { stdout } = await execFileAsync(
        "node",
        [
          scriptPath,
          "--base-url",
          api.baseUrl,
          "--receipts-dir",
          receiptCorpus.receiptsDir,
          "--expect-ocr",
        ],
        {
          cwd: repoRoot,
          encoding: "utf8",
          timeout: 10_000,
        },
      );
      const report = JSON.parse(stdout) as SmokeReport;

      expect(report).toMatchObject({
        artifact: "live_ocr_corpus_smoke",
        status: "test_only_not_evidence",
        output_sanitized: true,
        provider_text_persisted: false,
        receipt_paths_persisted: false,
        receipt_filenames_persisted: false,
        parsed_rows_included: false,
        images_uploaded: 2,
      });
      expect(report.source_catalog).toMatchObject({
        source_catalog_ref: "docs/data/mvp-canonical-seed-fixture.json",
        fixture_status: "draft_seed_fixture_not_import_ready",
        source_product_rows: 22,
        unique_source_codes: 11,
        code_shape: {
          total_codes: 22,
          unique_codes: 11,
          global_ean13_codes: 20,
          global_upca_codes: 2,
          other_numeric_codes: 0,
          non_numeric_codes: 0,
        },
      });
      expect(report.aggregate).toMatchObject({
        ocr_attempted_count: 2,
        detected_receipt_total_count: 1,
        matched_product_count: 1,
        unmatched_product_count: 1,
        scans_with_matched_products: 1,
        scans_with_live_price_comparison: 1,
        intake_mode_counts: {
          google_vision_ocr_code_price_lines: 2,
        },
        unmatched_reason_counts: {
          no_seed_source_match: 1,
        },
        parsed_code_shape: {
          total_codes: 2,
          unique_codes: 2,
          sum_unique_codes_per_scan: 2,
          global_ean13_codes: 2,
          global_upca_codes: 0,
          other_numeric_codes: 0,
          non_numeric_codes: 0,
        },
        intake_diagnostics: {
          scans_with_diagnostics: 2,
          ocr_line_count_total: 20,
          normalized_candidate_count_total: 3,
          rejected_row_count_total: 1,
          parsed_line_count_total: 2,
          strategy_counts: {
            inline_code_name_price_row: 2,
            layout_columnar_code_name_row: 1,
          },
          layout_counters: {
            pages: 2,
            blocks: 5,
            tokens: 69,
          },
          scans_with_layout_tokens: 2,
          scans_with_rejected_rows: 1,
        },
        parsed_source_overlap: {
          total_parsed_code_hits: 1,
          unique_parsed_code_hits: 1,
          total_parsed_code_misses: 1,
          unique_parsed_code_misses: 1,
          ean13_parsed_code_hits: 1,
          upca_parsed_code_hits: 0,
          other_numeric_parsed_code_hits: 0,
          non_numeric_parsed_code_hits: 0,
          unmatched_no_seed_source_match_rows: 1,
          matching_or_proof_ready: false,
        },
      });
      expect(report.scans).toEqual([
        expect.objectContaining({
          ordinal: 1,
          mode: "google_vision_ocr_code_price_lines",
          ocrAttempted: true,
          detectedReceiptTotal: 7.35,
          products: 1,
          unmatched: 0,
          unmatchedReasonCounts: {},
          parsedCodeShape: {
            total_codes: 1,
            unique_codes: 1,
            global_ean13_codes: 1,
            global_upca_codes: 0,
            other_numeric_codes: 0,
            non_numeric_codes: 0,
          },
          intakeDiagnostics: {
            ocrLineCount: 12,
            normalizedCandidateCount: 2,
            rejectedRowCount: 1,
            strategyCounts: {
              inline_code_name_price_row: 1,
              layout_columnar_code_name_row: 1,
            },
            layoutCounters: {
              pages: 1,
              blocks: 3,
              tokens: 44,
            },
            parsedLineCount: 1,
          },
        }),
        expect.objectContaining({
          ordinal: 2,
          mode: "google_vision_ocr_code_price_lines",
          ocrAttempted: true,
          detectedReceiptTotal: null,
          products: 0,
          unmatched: 1,
          unmatchedReasonCounts: {
            no_seed_source_match: 1,
          },
          parsedCodeShape: {
            total_codes: 1,
            unique_codes: 1,
            global_ean13_codes: 1,
            global_upca_codes: 0,
            other_numeric_codes: 0,
            non_numeric_codes: 0,
          },
          intakeDiagnostics: {
            ocrLineCount: 8,
            normalizedCandidateCount: 1,
            rejectedRowCount: 0,
            strategyCounts: {
              inline_code_name_price_row: 1,
            },
            layoutCounters: {
              pages: 1,
              blocks: 2,
              tokens: 25,
            },
            parsedLineCount: 1,
          },
        }),
      ]);
      expect(Object.values(report.evidence_boundaries)).toEqual([
        false,
        false,
        false,
        false,
        false,
        false,
        false,
      ]);
      expect(stdout).not.toContain(receiptCorpus.receiptsDir);
      expect(stdout).not.toContain("first-visible-name");
      expect(stdout).not.toContain("second-visible-name");
      expect(stdout).not.toContain("ocr_text");
      expect(stdout).not.toContain("raw_text");
      expect(stdout).not.toContain("7290004131074");
      expect(stdout).not.toContain("7290000000002");

      expect(api.scanRequestBodies).toHaveLength(2);
      for (const body of api.scanRequestBodies) {
        expect(body).toContain('name="receiptImage"');
        expect(body).not.toContain('name="receipt"');
        expect(body).not.toContain("first-visible-name");
        expect(body).not.toContain("second-visible-name");
      }
      expect(api.scanRequestBodies[0]).toContain('filename="receipt-001.jpg"');
      expect(api.scanRequestBodies[1]).toContain('filename="receipt-002.jpeg"');
    } finally {
      await api.close();
    }
  });

  it("keeps sanitized no-code rows in parsed-row diagnostics when requested", async () => {
    const receiptCorpus = createReceiptCorpus([["name-only-row.jpg", "image"]]);
    const api = await startFakeApi({
      scanResponseForOrdinal: () => ({
        sessionId: "scan_name_only",
        products: [
          {
            id: "name_only_match",
            barcode: null,
            name: "עוגיות שוקולד ציפס",
            pricePaid: 37.2,
            receiptLineTotal: 37.2,
            receiptQuantity: 3,
            receiptUnitPrice: 12.4,
            priceComparisonBasis: "unit_price",
          },
        ],
        unmatchedProducts: [
          {
            id: "name_only_unmatched",
            barcode: null,
            name: "נייר טואלט",
            pricePaid: 29.9,
            reason: "no_runtime_candidate_match",
            receiptLineTotal: 29.9,
            receiptQuantity: null,
            receiptUnitPrice: null,
            priceComparisonBasis: "line_total",
          },
        ],
        intake: {
          mode: "google_vision_ocr_code_name_price_lines",
          ocrAttempted: true,
          evidenceStatus: "ocr_benchmark_accepted_exact_code_and_name_price_lines",
          detectedReceiptTotal: 67.1,
        },
        capabilityFlags: {
          storePricesAvailable: true,
          livePriceComparisonReady: true,
        },
      }),
    });

    try {
      const { stdout } = await execFileAsync(
        "node",
        [
          scriptPath,
          "--base-url",
          api.baseUrl,
          "--receipts-dir",
          receiptCorpus.receiptsDir,
          "--expect-ocr",
          "--include-parsed-rows",
        ],
        {
          cwd: repoRoot,
          encoding: "utf8",
          timeout: 10_000,
        },
      );
      const report = JSON.parse(stdout) as SmokeReport;

      expect(report.parsed_rows_included).toBe(true);
      expect(report.aggregate.parsed_code_shape).toMatchObject({
        total_codes: 0,
        unique_codes: 0,
      });
      expect(report.aggregate.parsed_row_shape).toEqual({
        total_rows: 2,
        rows_with_code: 0,
        rows_without_code: 2,
        rows_with_receipt_line_total: 2,
        rows_with_receipt_quantity: 1,
        rows_with_receipt_unit_price: 1,
        rows_with_comparable_receipt_price: 2,
        rows_with_blocked_receipt_price: 0,
        rows_blocked_by_quantity_price: 0,
        matched_rows_without_code: 1,
        unmatched_rows_without_code: 1,
      });
      expect(report.scans[0].parsedRowShape).toEqual({
        total_rows: 2,
        rows_with_code: 0,
        rows_without_code: 2,
        rows_with_receipt_line_total: 2,
        rows_with_receipt_quantity: 1,
        rows_with_receipt_unit_price: 1,
        rows_with_comparable_receipt_price: 2,
        rows_with_blocked_receipt_price: 0,
        rows_blocked_by_quantity_price: 0,
        matched_rows_without_code: 1,
        unmatched_rows_without_code: 1,
      });
      expect(report.scans[0].parsedRows).toEqual([
        {
          row_id: "parsed_row_01",
          code: null,
          code_shape: null,
          name: "עוגיות שוקולד ציפס",
          name_source: null,
          line_total: 37.2,
          price_comparison_basis: "unit_price",
          receipt_line_total: 37.2,
          receipt_quantity: 3,
          receipt_unit_price: 12.4,
          matched_seed_source: true,
          unmatched_reason: null,
        },
        {
          row_id: "parsed_row_02",
          code: null,
          code_shape: null,
          name: "נייר טואלט",
          name_source: null,
          line_total: 29.9,
          price_comparison_basis: "line_total",
          receipt_line_total: 29.9,
          receipt_quantity: null,
          receipt_unit_price: null,
          matched_seed_source: false,
          unmatched_reason: "no_runtime_candidate_match",
        },
      ]);
      expect(stdout).not.toContain(receiptCorpus.receiptsDir);
      expect(stdout).not.toContain("name-only-row");
    } finally {
      await api.close();
    }
  });

  it("reports located rows separately from customer-facing cheaper findings", async () => {
    const receiptCorpus = createReceiptCorpus([["located-not-cheaper.jpg", "image"]]);
    const api = await startFakeApi({
      scanResponseForOrdinal: () => ({
        sessionId: "scan_located",
        products: [
          {
            id: "cheaper_runtime",
            barcode: null,
            name: "שעועית לבנה 1 קג",
            pricePaid: 18.9,
            priceFair: 17.5,
            receiptLineTotal: 18.9,
            matchType: "runtime_candidate",
          },
        ],
        unmatchedProducts: [
          {
            id: "located_source_not_cheaper",
            barcode: "7290000189192",
            name: "סופר מטלית מטליות",
            pricePaid: 15.9,
            reason: "matched_source_not_cheaper",
            receiptLineTotal: 15.9,
          },
          {
            id: "located_runtime_not_cheaper",
            barcode: "3806851",
            name: "חטיפים מתוקים עלית",
            pricePaid: 23.5,
            reason: "matched_runtime_candidate_not_cheaper",
            receiptLineTotal: 23.5,
          },
          {
            id: "true_unmatched",
            barcode: "12345",
            name: "לא מזוהה",
            pricePaid: 11.9,
            reason: "no_seed_source_match",
            receiptLineTotal: 11.9,
          },
        ],
        intake: {
          mode: "google_vision_ocr_code_name_price_lines",
          ocrAttempted: true,
          evidenceStatus: "ocr_benchmark_accepted_exact_code_and_name_price_lines",
          detectedReceiptTotal: 70.2,
        },
        capabilityFlags: {
          storePricesAvailable: true,
          livePriceComparisonReady: true,
        },
      }),
    });

    try {
      const { stdout } = await execFileAsync(
        "node",
        [
          scriptPath,
          "--base-url",
          api.baseUrl,
          "--receipts-dir",
          receiptCorpus.receiptsDir,
          "--expect-ocr",
          "--include-parsed-rows",
        ],
        {
          cwd: repoRoot,
          encoding: "utf8",
          timeout: 10_000,
        },
      );
      const report = JSON.parse(stdout) as SmokeReport;

      expect(report.aggregate).toMatchObject({
        customer_facing_cheaper_rows: 1,
        located_but_not_cheaper_rows: 2,
        located_rows: 3,
        matched_product_count: 1,
        runtime_candidate_located_rows: 2,
        unmatched_product_count: 3,
      });
      expect(report.scans[0]).toMatchObject({
        customerFacingCheaperRows: 1,
        locatedButNotCheaperRows: 2,
        locatedRows: 3,
        products: 1,
        runtimeCandidateLocatedRows: 2,
        unmatched: 3,
        unmatchedReasonCounts: {
          matched_runtime_candidate_not_cheaper: 1,
          matched_source_not_cheaper: 1,
          no_seed_source_match: 1,
        },
      });
    } finally {
      await api.close();
    }
  });

  it("marks multi-unit rows without unit price as not comparable price evidence", async () => {
    const receiptCorpus = createReceiptCorpus([["quantity-total-only.jpg", "image"]]);
    const api = await startFakeApi({
      scanResponseForOrdinal: () => ({
        sessionId: "scan_quantity_total_only",
        products: [],
        unmatchedProducts: [
          {
            id: "blocked_quantity_row",
            barcode: "8410376037883",
            name: "עוגיות שוקולד ציפס",
            pricePaid: 37.2,
            reason: "blocked_columnar_price",
            receiptLineTotal: 37.2,
            receiptQuantity: 3,
            receiptUnitPrice: null,
            priceComparisonBasis: "blocked_columnar_price",
          },
        ],
        intake: {
          mode: "google_vision_ocr_code_name_price_lines",
          ocrAttempted: true,
          evidenceStatus: "ocr_benchmark_accepted_exact_code_and_name_price_lines",
          detectedReceiptTotal: 327,
        },
        capabilityFlags: {
          storePricesAvailable: true,
          livePriceComparisonReady: false,
        },
      }),
    });

    try {
      const { stdout } = await execFileAsync(
        "node",
        [
          scriptPath,
          "--base-url",
          api.baseUrl,
          "--receipts-dir",
          receiptCorpus.receiptsDir,
          "--expect-ocr",
          "--include-parsed-rows",
        ],
        {
          cwd: repoRoot,
          encoding: "utf8",
          timeout: 10_000,
        },
      );
      const report = JSON.parse(stdout) as SmokeReport;

      expect(report.aggregate.parsed_row_shape).toMatchObject({
        total_rows: 1,
        rows_with_receipt_line_total: 1,
        rows_with_receipt_quantity: 1,
        rows_with_receipt_unit_price: 0,
        rows_with_comparable_receipt_price: 0,
        rows_with_blocked_receipt_price: 1,
        rows_blocked_by_quantity_price: 1,
      });
      expect(report.scans[0].parsedRows?.[0]).toMatchObject({
        receipt_line_total: 37.2,
        receipt_quantity: 3,
        receipt_unit_price: null,
      });
    } finally {
      await api.close();
    }
  });

  it("marks fractional quantity rows without unit price as not comparable price evidence", async () => {
    const receiptCorpus = createReceiptCorpus([["weighted-total-only.jpg", "image"]]);
    const api = await startFakeApi({
      scanResponseForOrdinal: () => ({
        sessionId: "scan_weighted_total_only",
        products: [],
        unmatchedProducts: [
          {
            id: "blocked_weighted_row",
            barcode: "22",
            name: "עגבניה",
            pricePaid: 4.88,
            reason: "blocked_columnar_price",
            receiptLineTotal: 4.88,
            receiptQuantity: 0.41,
            receiptUnitPrice: null,
            priceComparisonBasis: "blocked_columnar_price",
          },
        ],
        intake: {
          mode: "google_vision_ocr_code_name_price_lines",
          ocrAttempted: true,
          evidenceStatus: "ocr_benchmark_accepted_exact_code_and_name_price_lines",
          detectedReceiptTotal: 18.36,
        },
        capabilityFlags: {
          storePricesAvailable: true,
          livePriceComparisonReady: false,
        },
      }),
    });

    try {
      const { stdout } = await execFileAsync(
        "node",
        [
          scriptPath,
          "--base-url",
          api.baseUrl,
          "--receipts-dir",
          receiptCorpus.receiptsDir,
          "--expect-ocr",
          "--include-parsed-rows",
        ],
        {
          cwd: repoRoot,
          encoding: "utf8",
          timeout: 10_000,
        },
      );
      const report = JSON.parse(stdout) as SmokeReport;

      expect(report.aggregate.parsed_row_shape).toMatchObject({
        total_rows: 1,
        rows_with_receipt_line_total: 1,
        rows_with_receipt_quantity: 1,
        rows_with_receipt_unit_price: 0,
        rows_with_comparable_receipt_price: 0,
        rows_with_blocked_receipt_price: 1,
        rows_blocked_by_quantity_price: 1,
      });
    } finally {
      await api.close();
    }
  });

  it("keeps fallback and payment-noise OCR rows out of accepted corpus diagnostics", async () => {
    const receiptCorpus = createReceiptCorpus([["fallback-noise.jpg", "image"]]);
    const api = await startFakeApi({
      scanResponseForOrdinal: () => ({
        sessionId: "scan_fallback_noise",
        products: [
          {
            id: "matched_code",
            barcode: "7290004131074",
            name: "חלב תנובה 3%",
            pricePaid: 7.35,
            receiptLineTotal: 7.35,
          },
        ],
        unmatchedProducts: [
          {
            id: "accepted_unmatched",
            barcode: "7290000000002",
            name: "מוצר אמיתי",
            nameSource: "inline",
            pricePaid: 12.9,
            reason: "no_seed_source_match",
            receiptLineTotal: 12.9,
          },
          {
            id: "fallback_unmatched",
            barcode: "7290117264492",
            name: "OCR line 1",
            nameSource: "fallback",
            pricePaid: 15.9,
            reason: "no_seed_source_match",
            receiptLineTotal: 15.9,
          },
          {
            id: "split_payment_unmatched",
            barcode: "7290117264492",
            name: "לת שלום:",
            nameSource: "adjacent",
            pricePaid: 15.9,
            reason: "no_seed_source_match",
            receiptLineTotal: 15.9,
          },
        ],
        intake: {
          mode: "google_vision_ocr_code_name_price_lines",
          ocrAttempted: true,
          evidenceStatus: "ocr_benchmark_accepted_exact_code_and_name_price_lines",
          detectedReceiptTotal: 36.15,
        },
        capabilityFlags: {
          storePricesAvailable: true,
          livePriceComparisonReady: true,
        },
      }),
    });

    try {
      const { stdout } = await execFileAsync(
        "node",
        [
          scriptPath,
          "--base-url",
          api.baseUrl,
          "--receipts-dir",
          receiptCorpus.receiptsDir,
          "--expect-ocr",
          "--include-parsed-rows",
        ],
        {
          cwd: repoRoot,
          encoding: "utf8",
          timeout: 10_000,
        },
      );
      const report = JSON.parse(stdout) as SmokeReport;

      expect(report.aggregate).toMatchObject({
        matched_product_count: 1,
        unmatched_product_count: 1,
        unmatched_reason_counts: {
          no_seed_source_match: 1,
        },
        parsed_code_shape: {
          total_codes: 2,
          unique_codes: 2,
        },
        parsed_row_shape: {
          total_rows: 2,
          rows_with_code: 2,
        },
      });
      expect(report.scans[0]).toMatchObject({
        products: 1,
        unmatched: 1,
        unmatchedReasonCounts: {
          no_seed_source_match: 1,
        },
      });
      expect(report.scans[0].parsedRows).toEqual([
        expect.objectContaining({
          code: "7290004131074",
          name: "חלב תנובה 3%",
          matched_seed_source: true,
        }),
        expect.objectContaining({
          code: "7290000000002",
          name: "מוצר אמיתי",
          matched_seed_source: false,
          name_source: "inline",
        }),
      ]);
      expect(stdout).not.toContain("OCR line 1");
      expect(stdout).not.toContain("לת שלום");
      expect(stdout).not.toContain("7290117264492");
    } finally {
      await api.close();
    }
  });

  it("passes through sanitized header hints without persisting raw OCR header text", async () => {
    const receiptCorpus = createReceiptCorpus([["rami-levy-header.jpg", "image"]]);
    const api = await startFakeApi({
      scanResponseForOrdinal: () => ({
        sessionId: "scan_header",
        products: [],
        unmatchedProducts: [
          {
            id: "private_code_unmatched",
            barcode: "3834413",
            name: "גל כביסה פרסיל 2.5 ליטר",
            pricePaid: 29.9,
            reason: "no_runtime_candidate_match",
          },
        ],
        intake: {
          mode: "google_vision_ocr_code_name_price_lines",
          ocrAttempted: true,
          evidenceStatus: "ocr_benchmark_accepted_exact_code_and_name_price_lines",
          detectedReceiptTotal: 29.9,
          sanitizedHeaderText: "rami_levy selected_store_id 055",
          rawHeaderText: "רמי לוי שיווק השקמה סניף רמת החייל",
        },
        capabilityFlags: {
          storePricesAvailable: true,
          livePriceComparisonReady: false,
        },
      }),
    });

    try {
      const { stdout } = await execFileAsync(
        "node",
        [
          scriptPath,
          "--base-url",
          api.baseUrl,
          "--receipts-dir",
          receiptCorpus.receiptsDir,
          "--expect-ocr",
          "--include-parsed-rows",
        ],
        {
          cwd: repoRoot,
          encoding: "utf8",
          timeout: 10_000,
        },
      );
      const report = JSON.parse(stdout) as SmokeReport;

      expect(report.scans[0]).toMatchObject({
        sanitized_header_text: "rami_levy selected_store_id 055",
      });
      expect(stdout).toContain("rami_levy selected_store_id 055");
      expect(stdout).not.toContain("רמת החייל");
      expect(stdout).not.toContain("rawHeaderText");
      expect(stdout).not.toContain("rami-levy-header");
    } finally {
      await api.close();
    }
  });

  it("fails closed when OCR was expected but the endpoint returns fallback mode", async () => {
    const receiptCorpus = createReceiptCorpus([["manual-fallback.jpg", "image"]]);
    const api = await startFakeApi({
      scanResponseForOrdinal: () => ({
        sessionId: "scan_manual",
        products: [],
        unmatchedProducts: [],
        intake: {
          mode: "manual_seed_demo_without_ocr",
          ocrAttempted: false,
          evidenceStatus: "demo_only_not_ocr_or_live_proof",
        },
        capabilityFlags: {
          storePricesAvailable: true,
          livePriceComparisonReady: true,
        },
      }),
    });

    try {
      await expect(
        execFileAsync(
          "node",
          [
            scriptPath,
            "--base-url",
            api.baseUrl,
            "--receipts-dir",
            receiptCorpus.receiptsDir,
            "--expect-ocr",
          ],
          {
            cwd: repoRoot,
            encoding: "utf8",
            timeout: 10_000,
          },
        ),
      ).rejects.toMatchObject({
        code: 1,
        stdout: expect.stringContaining('"status": "blocked_expected_ocr_not_attempted"'),
      });
    } finally {
      await api.close();
    }
  });

  it("fails closed with sanitized JSON when a scan request times out", async () => {
    const receiptCorpus = createReceiptCorpus([["slow-scan.jpg", "image"]]);
    const api = await startFakeApi({
      scanDelayMsForOrdinal: () => 100,
      scanResponseForOrdinal: () => ({
        sessionId: "late_scan",
        products: [],
        unmatchedProducts: [],
        intake: {
          mode: "google_vision_ocr_code_name_price_lines",
          ocrAttempted: true,
          evidenceStatus: "ocr_benchmark_accepted_exact_code_and_name_price_lines",
        },
      }),
    });

    try {
      await expect(
        execFileAsync(
          "node",
          [
            scriptPath,
            "--base-url",
            api.baseUrl,
            "--receipts-dir",
            receiptCorpus.receiptsDir,
            "--expect-ocr",
            "--request-timeout-ms",
            "10",
          ],
          {
            cwd: repoRoot,
            encoding: "utf8",
            timeout: 10_000,
          },
        ),
      ).rejects.toMatchObject({
        code: 1,
        stdout: expect.stringContaining('"status": "blocked_expected_ocr_not_attempted"'),
      });
      const result = await execFileAsync(
        "node",
        [
          scriptPath,
          "--base-url",
          api.baseUrl,
          "--receipts-dir",
          receiptCorpus.receiptsDir,
          "--request-timeout-ms",
          "10",
        ],
        {
          cwd: repoRoot,
          encoding: "utf8",
          timeout: 10_000,
        },
      );
      const report = JSON.parse(result.stdout) as SmokeReport;

      expect(report.aggregate.error_code_counts).toEqual({
        REQUEST_FAILED: 1,
      });
      expect(report.aggregate.intake_mode_counts).toEqual({
        request_timeout_no_ocr_attempt: 1,
      });
      expect(report.scans[0]).toMatchObject({
        status: 0,
        ok: false,
        errorCode: "REQUEST_FAILED",
        mode: "request_timeout_no_ocr_attempt",
        evidenceStatus: "ocr_request_timed_out_test_only",
        ocrAttempted: false,
        parsedRowShape: {
          total_rows: 0,
        },
      });
      expect(result.stdout).not.toContain(receiptCorpus.receiptsDir);
      expect(result.stdout).not.toContain("slow-scan");
    } finally {
      await api.close();
    }
  });

  it("fails closed when OCR was expected but the corpus is empty", async () => {
    const receiptCorpus = createReceiptCorpus([]);
    const api = await startFakeApi({
      scanResponseForOrdinal: () => {
        throw new Error("No scans should be attempted for an empty corpus.");
      },
    });

    try {
      await expect(
        execFileAsync(
          "node",
          [
            scriptPath,
            "--base-url",
            api.baseUrl,
            "--receipts-dir",
            receiptCorpus.receiptsDir,
            "--expect-ocr",
          ],
          {
            cwd: repoRoot,
            encoding: "utf8",
            timeout: 10_000,
          },
        ),
      ).rejects.toMatchObject({
        code: 1,
        stdout: expect.stringContaining('"status": "blocked_expected_ocr_no_images"'),
      });
      expect(api.scanRequestBodies).toEqual([]);
    } finally {
      await api.close();
    }
  });

  it("treats NO_PRODUCTS as OCR attempted with no accepted lines", async () => {
    const receiptCorpus = createReceiptCorpus([["no-products.jpg", "image"]]);
    const api = await startFakeApi({
      scanStatusForOrdinal: () => 422,
      scanResponseForOrdinal: () => ({
        error: {
          code: "NO_PRODUCTS",
          message: "OCR did not produce any conservative lines.",
        },
      }),
    });

    try {
      const { stdout } = await execFileAsync(
        "node",
        [
          scriptPath,
          "--base-url",
          api.baseUrl,
          "--receipts-dir",
          receiptCorpus.receiptsDir,
          "--expect-ocr",
        ],
        {
          cwd: repoRoot,
          encoding: "utf8",
          timeout: 10_000,
        },
      );
      const report = JSON.parse(stdout) as SmokeReport;

      expect(report.status).toBe("test_only_not_evidence");
      expect(report.aggregate.ocr_attempted_count).toBe(1);
      expect(report.aggregate.intake_mode_counts).toEqual({
        google_vision_ocr_no_accepted_lines: 1,
      });
      expect(report.scans[0]).toMatchObject({
        status: 422,
        ocrAttempted: true,
        mode: "google_vision_ocr_no_accepted_lines",
      });
    } finally {
      await api.close();
    }
  });
});

function createReceiptCorpus(files: Array<[string, string]>) {
  const tempRoot = mkdtempSync(path.join(tmpdir(), "meital-live-ocr-corpus-"));
  const receiptsDir = path.join(tempRoot, "receipts");
  mkdirSync(receiptsDir);
  tempRoots.push(tempRoot);

  for (const [name, contents] of files) {
    writeFileSync(path.join(receiptsDir, name), contents);
  }

  return { receiptsDir };
}

async function startFakeApi({
  scanDelayMsForOrdinal,
  scanResponseForOrdinal,
  scanStatusForOrdinal,
}: {
  scanDelayMsForOrdinal?: (ordinal: number) => number;
  scanResponseForOrdinal: (ordinal: number) => Record<string, unknown>;
  scanStatusForOrdinal?: (ordinal: number) => number;
}) {
  const scanRequestBodies: string[] = [];
  const server = createServer(async (request, response) => {
    if (request.method === "GET" && request.url === "/api/health") {
      return writeJson(response, {
        database: {
          configured: true,
          reachable: true,
          schemaReady: true,
          seedCounts: {
            chains: 2,
            stores: 2,
            canonicalProducts: 11,
            sourceProducts: 22,
            inactiveProductAliases: 11,
            storePrices: 20,
          },
        },
      });
    }

    if (request.method === "POST" && request.url === "/api/scan") {
      const body = await readRequestBody(request);
      scanRequestBodies.push(body);
      const ordinal = scanRequestBodies.length;
      const delayMs = scanDelayMsForOrdinal?.(ordinal) ?? 0;
      if (delayMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
      response.statusCode = scanStatusForOrdinal?.(ordinal) ?? 200;
      return writeJson(response, scanResponseForOrdinal(ordinal));
    }

    response.statusCode = 404;
    response.end();
  });

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") {
    throw new Error("Fake API did not bind to a TCP port.");
  }

  return {
    baseUrl: `http://127.0.0.1:${address.port}`,
    scanRequestBodies,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

function writeJson(response: ServerResponse, body: Record<string, unknown>) {
  response.setHeader("content-type", "application/json");
  response.end(JSON.stringify(body));
}

function readRequestBody(request: IncomingMessage) {
  return new Promise<string>((resolve, reject) => {
    const chunks: Buffer[] = [];
    request.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
    request.on("error", reject);
    request.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
  });
}
