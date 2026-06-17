import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const scriptPath = path.join(process.cwd(), "scripts/ocr/ocr-benchmark-metrics-report.mjs");
const tempRoots: string[] = [];

afterEach(() => {
  for (const tempRoot of tempRoots.splice(0)) {
    rmSync(tempRoot, { force: true, recursive: true });
  }
});

describe("ocr benchmark metrics report CLI", () => {
  it("computes metrics and blocks acceptance when parser false positives or total labels are missing", () => {
    const tempRoot = createTempRoot();
    const groundTruthPath = writeJson(tempRoot, "ground-truth.json", {
      artifact: "ocr_benchmark_ground_truth",
      benchmark_acceptance: acceptanceThresholds(),
      receipts: [
        {
          receipt_id: "ocr-benchmark-0001",
          redaction_status: "redacted",
          quality_status: "usable",
          expected_total: null,
          product_lines: [
            productLine("L01", "7290000000001", 12.9, true, "ignored_local_receipt_001", "parsed_row_01"),
            productLine("L02", "7290000000091", 29.9, false, "ignored_local_receipt_001", "parsed_row_02"),
          ],
        },
      ],
    });
    const groundTruthReportPath = writeJson(tempRoot, "ground-truth-report.json", {
      artifact: "ocr_benchmark_ground_truth_report",
      status: "blocked_metrics_not_computed",
    });
    const coveragePath = writeJson(tempRoot, "coverage.json", {
      artifact: "live_ocr_corpus_smoke",
      parsed_rows_included: true,
      scans: [
        {
          receipt_id: "ignored_local_receipt_001",
          parsedRows: [
            { row_id: "parsed_row_01", code: "7290000000001", line_total: 12.9, name: "מוצר" },
            { row_id: "parsed_row_02", code: "7290000000091", line_total: 29.9, name: "משלוח" },
          ],
        },
      ],
    });

    const report = runReport({ coveragePath, groundTruthPath, groundTruthReportPath });

    expect(report).toMatchObject({
      artifact: "ocr_benchmark_metrics_report",
      status: "blocked_metrics_computed_acceptance_failed",
      metrics: {
        product_line_precision: 0.5,
        product_line_recall: 1,
        exact_source_code_extraction: 1,
        exact_item_price_extraction: 1,
        receipt_total_detection: null,
        parser_row_pairing_false_positives: 1,
      },
      threshold_results: {
        product_line_precision: false,
        product_line_recall: true,
        exact_item_price_extraction: true,
        receipt_total_detection: false,
        parser_row_pairing_false_positives: false,
      },
      capability_flags: {
        ocrBenchmarkAccepted: false,
        mayFeedRuntimeMatchingFromBenchmark: false,
      },
      metric_counts: {
        receipts_with_expected_total: 0,
        receipts_with_detected_total: 0,
        receipts_with_exact_total: 0,
      },
    });
    expect(report.blockers).toContain("parser_row_pairing_false_positives_present");
    expect(report.blockers).toContain("receipt_total_labels_missing");
  });

  it("keeps runtime feed disabled when product metrics pass but total detection is unproven", () => {
    const tempRoot = createTempRoot();
    const groundTruthPath = writeJson(tempRoot, "ground-truth.json", {
      artifact: "ocr_benchmark_ground_truth",
      benchmark_acceptance: acceptanceThresholds(),
      receipts: [
        {
          receipt_id: "ocr-benchmark-0001",
          redaction_status: "redacted",
          quality_status: "usable",
          expected_total: 12.9,
          product_lines: [
            productLine("L01", "7290000000001", 12.9, true, "ignored_local_receipt_001", "parsed_row_01"),
          ],
        },
      ],
    });
    const groundTruthReportPath = writeJson(tempRoot, "ground-truth-report.json", {
      artifact: "ocr_benchmark_ground_truth_report",
      status: "blocked_metrics_not_computed",
    });
    const coveragePath = writeJson(tempRoot, "coverage.json", {
      artifact: "live_ocr_corpus_smoke",
      parsed_rows_included: true,
      scans: [
        {
          receipt_id: "ignored_local_receipt_001",
          parsedRows: [
            { row_id: "parsed_row_01", code: "7290000000001", line_total: 12.9, name: "מוצר" },
          ],
        },
      ],
    });

    const report = runReport({ coveragePath, groundTruthPath, groundTruthReportPath });

    expect(report).toMatchObject({
      status: "blocked_metrics_computed_acceptance_failed",
      metrics: {
        product_line_precision: 1,
        product_line_recall: 1,
        exact_source_code_extraction: 1,
        exact_item_price_extraction: 1,
        receipt_total_detection: 0,
        parser_row_pairing_false_positives: 0,
      },
      capability_flags: {
        ocrBenchmarkAccepted: false,
        parserAccepted: false,
        mayFeedRuntimeMatchingFromBenchmark: false,
      },
      metric_counts: {
        receipts_with_expected_total: 1,
        receipts_with_detected_total: 0,
        receipts_with_exact_total: 0,
      },
    });
    expect(report.blockers).toContain("strict_ocr_acceptance_slice_required_before_runtime_feed");
    expect(report.blockers).toContain("receipt_total_detection_failed");
  });

  it("scores receipt-total detection from sanitized coverage scan totals", () => {
    const tempRoot = createTempRoot();
    const groundTruthPath = writeJson(tempRoot, "ground-truth.json", {
      artifact: "ocr_benchmark_ground_truth",
      benchmark_acceptance: acceptanceThresholds(),
      receipts: [
        {
          receipt_id: "ocr-benchmark-0001",
          redaction_status: "redacted",
          quality_status: "usable",
          expected_total: 12.9,
          product_lines: [
            productLine("L01", "7290000000001", 12.9, true, "ignored_local_receipt_001", "parsed_row_01"),
          ],
        },
      ],
    });
    const groundTruthReportPath = writeJson(tempRoot, "ground-truth-report.json", {
      artifact: "ocr_benchmark_ground_truth_report",
      status: "blocked_metrics_not_computed",
    });
    const coveragePath = writeJson(tempRoot, "coverage.json", {
      artifact: "live_ocr_corpus_smoke",
      parsed_rows_included: true,
      scans: [
        {
          receipt_id: "ignored_local_receipt_001",
          detectedReceiptTotal: 12.9,
          parsedRows: [
            { row_id: "parsed_row_01", code: "7290000000001", line_total: 12.9, name: "מוצר" },
          ],
        },
      ],
    });

    const report = runReport({ coveragePath, groundTruthPath, groundTruthReportPath });

    expect(report).toMatchObject({
      status: "blocked_metrics_pass_strict_acceptance_required",
      metrics: {
        product_line_precision: 1,
        product_line_recall: 1,
        exact_source_code_extraction: 1,
        exact_item_price_extraction: 1,
        receipt_total_detection: 1,
        parser_row_pairing_false_positives: 0,
      },
      metric_counts: {
        receipts_with_expected_total: 1,
        receipts_with_detected_total: 1,
        receipts_with_exact_total: 1,
      },
      receipt_total_comparisons: [
        {
          benchmark_receipt_id: "ocr-benchmark-0001",
          source_receipt_id: "ignored_local_receipt_001",
          expected_receipt_total: 12.9,
          parser_receipt_total: 12.9,
          total_matches: true,
          source_receipt_ambiguous: false,
        },
      ],
    });
    expect(report.blockers).not.toContain("receipt_total_detection_failed");
    expect(report.blockers).toContain("strict_ocr_acceptance_slice_required_before_runtime_feed");
  });
});

function runReport({
  coveragePath,
  groundTruthPath,
  groundTruthReportPath,
}: {
  coveragePath: string;
  groundTruthPath: string;
  groundTruthReportPath: string;
}) {
  return JSON.parse(
    execFileSync(
      "node",
      [
        scriptPath,
        "--coverage",
        coveragePath,
        "--ground-truth",
        groundTruthPath,
        "--ground-truth-report",
        groundTruthReportPath,
      ],
      { cwd: process.cwd(), encoding: "utf8" },
    ),
  );
}

function productLine(
  lineId: string,
  code: string,
  lineTotal: number,
  isProductLine: boolean,
  receiptId: string,
  rowId: string,
) {
  return {
    line_id: lineId,
    visible_source_code: code,
    hebrew_name: isProductLine ? "מוצר" : "משלוח",
    expected_line_total: lineTotal,
    is_product_line: isProductLine,
    notes: `Agent-reviewed label candidate from sanitized OCR overlap row ${rowId} / ${receiptId}; no raw image path or provider payload committed.`,
  };
}

function acceptanceThresholds() {
  return {
    product_line_precision_min: 0.9,
    product_line_recall_min: 0.8,
    exact_item_price_extraction_min: 0.95,
    receipt_total_detection_min: 0.95,
    parser_row_pairing_false_positives_allowed: 0,
    may_feed_matching: false,
  };
}

function createTempRoot() {
  const tempRoot = mkdtempSync(path.join(tmpdir(), "meital-ocr-benchmark-metrics-"));
  tempRoots.push(tempRoot);
  return tempRoot;
}

function writeJson(tempRoot: string, fileName: string, value: unknown) {
  const filePath = path.join(tempRoot, fileName);
  writeFileSync(filePath, JSON.stringify(value), "utf8");
  return filePath;
}
