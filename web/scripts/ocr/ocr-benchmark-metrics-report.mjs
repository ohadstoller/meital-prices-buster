#!/usr/bin/env node

import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "../../..");

const DEFAULT_GROUND_TRUTH_PATH = path.join(
  REPO_ROOT,
  "docs/data/ocr-benchmark-ground-truth-template.json",
);
const DEFAULT_GROUND_TRUTH_REPORT_PATH = path.join(
  REPO_ROOT,
  "docs/data/ocr-benchmark-ground-truth-report-2026-06-17.json",
);
const DEFAULT_COVERAGE_PATH = path.join(
  REPO_ROOT,
  "docs/data/receipt-overlap-coverage-2026-06-17.json",
);

function main() {
  const options = parseArgs(process.argv.slice(2));
  const groundTruth = loadJson(options.groundTruthPath);
  const groundTruthReport = loadJson(options.groundTruthReportPath);
  const coverage = loadJson(options.coveragePath);
  const report = buildReport({
    coverage,
    coveragePath: options.coveragePath,
    groundTruth,
    groundTruthPath: options.groundTruthPath,
    groundTruthReport,
    groundTruthReportPath: options.groundTruthReportPath,
  });

  console.log(JSON.stringify(report, null, 2));
}

function parseArgs(args) {
  const options = {
    coveragePath: DEFAULT_COVERAGE_PATH,
    groundTruthPath: DEFAULT_GROUND_TRUTH_PATH,
    groundTruthReportPath: DEFAULT_GROUND_TRUTH_REPORT_PATH,
  };

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--") continue;

    if (arg === "--coverage") {
      options.coveragePath = path.resolve(requireNextArg(args, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--ground-truth") {
      options.groundTruthPath = path.resolve(requireNextArg(args, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--ground-truth-report") {
      options.groundTruthReportPath = path.resolve(requireNextArg(args, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--help" || arg === "-h") {
      printHelp();
      process.exit(0);
    }

    throw new Error(`Unsupported argument: ${arg}`);
  }

  return options;
}

function requireNextArg(args, index, flag) {
  const value = args[index + 1];
  if (!value || value.startsWith("--")) {
    throw new Error(`${flag} requires a value.`);
  }
  return value;
}

function buildReport({
  coverage,
  coveragePath,
  groundTruth,
  groundTruthPath,
  groundTruthReport,
  groundTruthReportPath,
}) {
  assert(
    groundTruth?.artifact === "ocr_benchmark_ground_truth",
    "Ground truth input must be ocr_benchmark_ground_truth.",
  );
  assert(
    groundTruthReport?.artifact === "ocr_benchmark_ground_truth_report",
    "Ground truth report input must be ocr_benchmark_ground_truth_report.",
  );
  assert(
    coverage?.artifact === "live_ocr_corpus_smoke",
    "Coverage input must be live_ocr_corpus_smoke.",
  );
  assert(
    coverage?.parsed_rows_included === true,
    "Coverage input must include sanitized parsed rows.",
  );

  const thresholds = groundTruth.benchmark_acceptance ?? {};
  const scansByReceiptId = new Map((coverage.scans ?? []).map((scan) => [scan.receipt_id, scan]));
  const benchmarkReceipts = (groundTruth.receipts ?? []).filter(
    (receipt) => receipt.redaction_status === "redacted" && receipt.quality_status === "usable",
  );
  const expectedLines = benchmarkReceipts.flatMap((receipt) =>
    (receipt.product_lines ?? []).map((line) => ({
      ...line,
      benchmark_receipt_id: receipt.receipt_id,
      source_ref: parseSourceRef(line.notes ?? ""),
    })),
  );
  const expectedProductLines = expectedLines.filter((line) => line.is_product_line === true);
  const expectedNonProductLines = expectedLines.filter((line) => line.is_product_line !== true);
  const lineComparisons = expectedLines.map((line) =>
    compareExpectedLine(line, scansByReceiptId.get(line.source_ref?.receipt_id)),
  );
  const productComparisons = lineComparisons.filter(
    (comparison) => comparison.expected_is_product_line,
  );
  const nonProductParsedComparisons = lineComparisons.filter(
    (comparison) =>
      !comparison.expected_is_product_line && comparison.parser_row_found === true,
  );
  const mappedBenchmarkReceiptIds = [
    ...new Set(
      expectedLines
        .map((line) => line.source_ref?.receipt_id)
        .filter((value) => typeof value === "string"),
    ),
  ];
  const expectedSourcePairs = new Set(
    expectedLines
      .map((line) =>
        line.source_ref
          ? `${line.source_ref.receipt_id}:${line.source_ref.row_id}`
          : null,
      )
      .filter(Boolean),
  );
  const unlabelledParsedRows = mappedBenchmarkReceiptIds.flatMap((receiptId) =>
    ((scansByReceiptId.get(receiptId)?.parsedRows ?? [])).filter(
      (row) => !expectedSourcePairs.has(`${receiptId}:${row.row_id}`),
    ).map((row) => ({
      receipt_id: receiptId,
      row_id: row.row_id ?? null,
      code: row.code ?? null,
      line_total: row.line_total ?? null,
    })),
  );
  const falsePositiveRows = [
    ...nonProductParsedComparisons.map((comparison) => ({
      benchmark_receipt_id: comparison.benchmark_receipt_id,
      source_receipt_id: comparison.source_receipt_id,
      source_row_id: comparison.source_row_id,
      reason: "expected_non_product_line_was_parsed",
      code: comparison.parser_code,
      line_total: comparison.parser_line_total,
    })),
    ...unlabelledParsedRows.map((row) => ({
      benchmark_receipt_id: null,
      source_receipt_id: row.receipt_id,
      source_row_id: row.row_id,
      reason: "parsed_row_has_no_ground_truth_label",
      code: row.code,
      line_total: row.line_total,
    })),
  ];
  const expectedTotals = benchmarkReceipts.filter(
    (receipt) => typeof receipt.expected_total === "number",
  );
  const totalComparisons = expectedTotals.map((receipt) =>
    compareExpectedTotal(receipt, scansByReceiptId),
  );
  const receiptTotalsDetected = totalComparisons.filter(
    (comparison) => typeof comparison.parser_receipt_total === "number",
  );
  const receiptTotalsMatched = totalComparisons.filter(
    (comparison) => comparison.total_matches,
  );
  const productLineTruePositives = productComparisons.filter(
    (comparison) => comparison.code_matches && comparison.price_matches,
  );
  const productRowsWithParserRow = productComparisons.filter(
    (comparison) => comparison.parser_row_found,
  );
  const productRowsWithCodeMatch = productComparisons.filter((comparison) => comparison.code_matches);
  const productRowsWithPriceMatch = productComparisons.filter(
    (comparison) => comparison.price_matches,
  );

  const parserFalsePositiveCount = falsePositiveRows.length;
  const productLinePrecision = ratio(
    productLineTruePositives.length,
    productLineTruePositives.length + parserFalsePositiveCount,
  );
  const productLineRecall = ratio(productLineTruePositives.length, expectedProductLines.length);
  const rowPairingRecall = ratio(productRowsWithParserRow.length, expectedProductLines.length);
  const sourceCodeExtractionExact = ratio(
    productRowsWithCodeMatch.length,
    expectedProductLines.filter((line) => typeof line.visible_source_code === "string").length,
  );
  const exactItemPriceExtraction = ratio(
    productRowsWithPriceMatch.length,
    expectedProductLines.filter((line) => typeof line.expected_line_total === "number").length,
  );
  const receiptTotalDetection =
    expectedTotals.length > 0
      ? ratio(receiptTotalsMatched.length, expectedTotals.length)
      : null;
  const thresholdResults = {
    product_line_precision: passesThreshold(
      productLinePrecision,
      thresholds.product_line_precision_min,
    ),
    product_line_recall: passesThreshold(productLineRecall, thresholds.product_line_recall_min),
    exact_item_price_extraction: passesThreshold(
      exactItemPriceExtraction,
      thresholds.exact_item_price_extraction_min,
    ),
    receipt_total_detection:
      receiptTotalDetection === null
        ? false
        : passesThreshold(receiptTotalDetection, thresholds.receipt_total_detection_min),
    parser_row_pairing_false_positives:
      parserFalsePositiveCount <=
      (thresholds.parser_row_pairing_false_positives_allowed ?? 0),
  };
  const allThresholdsPass = Object.values(thresholdResults).every(Boolean);
  const status = allThresholdsPass
    ? "blocked_metrics_pass_strict_acceptance_required"
    : "blocked_metrics_computed_acceptance_failed";
  const receiptTotalBlocker =
    expectedTotals.length === 0
      ? "receipt_total_labels_missing"
      : thresholdResults.receipt_total_detection
        ? null
        : "receipt_total_detection_failed";

  return {
    artifact: "ocr_benchmark_metrics_report",
    artifact_version: "1.0",
    status,
    generated_at: new Date().toISOString(),
    input_refs: {
      coverage_ref: repoRelativeOrSanitized(coveragePath),
      ground_truth_ref: repoRelativeOrSanitized(groundTruthPath),
      ground_truth_report_ref: repoRelativeOrSanitized(groundTruthReportPath),
    },
    input_summary: {
      benchmark_receipts: benchmarkReceipts.length,
      labeled_product_lines: expectedProductLines.length,
      labeled_non_product_lines: expectedNonProductLines.length,
      mapped_source_receipts: mappedBenchmarkReceiptIds.length,
      coverage_scans: coverage.scans?.length ?? 0,
      ground_truth_report_status: groundTruthReport.status ?? "unknown",
    },
    metrics: {
      product_line_precision: productLinePrecision,
      product_line_recall: productLineRecall,
      parser_row_pairing_recall: rowPairingRecall,
      exact_source_code_extraction: sourceCodeExtractionExact,
      exact_item_price_extraction: exactItemPriceExtraction,
      receipt_total_detection: receiptTotalDetection,
      parser_row_pairing_false_positives: parserFalsePositiveCount,
    },
    metric_counts: {
      expected_product_lines: expectedProductLines.length,
      expected_non_product_lines: expectedNonProductLines.length,
      product_lines_with_parser_row: productRowsWithParserRow.length,
      product_lines_with_exact_code: productRowsWithCodeMatch.length,
      product_lines_with_exact_price: productRowsWithPriceMatch.length,
      product_line_true_positives: productLineTruePositives.length,
      false_positive_rows: parserFalsePositiveCount,
      receipts_with_expected_total: expectedTotals.length,
      receipts_with_detected_total: receiptTotalsDetected.length,
      receipts_with_exact_total: receiptTotalsMatched.length,
    },
    threshold_results: thresholdResults,
    receipt_total_comparisons: totalComparisons,
    false_positive_rows: falsePositiveRows,
    sample_failures: productComparisons
      .filter((comparison) => !(comparison.code_matches && comparison.price_matches))
      .slice(0, 20),
    capability_flags: {
      ocrBenchmarkAccepted: false,
      parserAccepted: false,
      mayFeedRuntimeMatchingFromBenchmark: false,
      mayImportSourceRows: false,
      mayActivateAliases: false,
      mayEnableFuzzyMatching: false,
      mayPromoteLiveProof: false,
    },
    blockers: [
      thresholdResults.parser_row_pairing_false_positives
        ? null
        : "parser_row_pairing_false_positives_present",
      receiptTotalBlocker,
      "strict_ocr_acceptance_slice_required_before_runtime_feed",
      "benchmark_acceptance_may_feed_matching_remains_false",
    ].filter(Boolean),
  };
}

function compareExpectedTotal(receipt, scansByReceiptId) {
  const sourceReceiptIds = [
    ...new Set(
      (receipt.product_lines ?? [])
        .map((line) => parseSourceRef(line?.notes ?? "")?.receipt_id)
        .filter((value) => typeof value === "string"),
    ),
  ];
  const sourceReceiptId = sourceReceiptIds[0] ?? null;
  const scan = sourceReceiptId ? scansByReceiptId.get(sourceReceiptId) : null;
  const expectedTotal = roundMoney(receipt.expected_total);
  const parserReceiptTotal =
    typeof scan?.detectedReceiptTotal === "number"
      ? roundMoney(scan.detectedReceiptTotal)
      : null;

  return {
    benchmark_receipt_id: receipt.receipt_id ?? null,
    source_receipt_id: sourceReceiptId,
    expected_receipt_total: expectedTotal,
    parser_receipt_total: parserReceiptTotal,
    total_matches:
      typeof expectedTotal === "number" &&
      typeof parserReceiptTotal === "number" &&
      Math.abs(expectedTotal - parserReceiptTotal) < 0.01,
    source_receipt_ambiguous: sourceReceiptIds.length > 1,
  };
}

function compareExpectedLine(line, scan) {
  const sourceRef = line.source_ref;
  const parserRow = sourceRef
    ? (scan?.parsedRows ?? []).find((row) => row.row_id === sourceRef.row_id) ?? null
    : null;
  const expectedCode = line.visible_source_code ?? null;
  const expectedLineTotal =
    typeof line.expected_line_total === "number" ? roundMoney(line.expected_line_total) : null;
  const parserLineTotal =
    typeof parserRow?.line_total === "number" ? roundMoney(parserRow.line_total) : null;

  return {
    benchmark_receipt_id: line.benchmark_receipt_id,
    line_id: line.line_id ?? null,
    expected_is_product_line: line.is_product_line === true,
    source_receipt_id: sourceRef?.receipt_id ?? null,
    source_row_id: sourceRef?.row_id ?? null,
    parser_row_found: Boolean(parserRow),
    expected_code: expectedCode,
    parser_code: parserRow?.code ?? null,
    code_matches:
      typeof expectedCode === "string" &&
      typeof parserRow?.code === "string" &&
      expectedCode === parserRow.code,
    expected_line_total: expectedLineTotal,
    parser_line_total: parserLineTotal,
    price_matches:
      typeof expectedLineTotal === "number" &&
      typeof parserLineTotal === "number" &&
      Math.abs(expectedLineTotal - parserLineTotal) < 0.01,
    expected_name: line.hebrew_name ?? null,
    parser_name: parserRow?.name ?? null,
  };
}

function parseSourceRef(notes) {
  const receiptMatch = String(notes).match(/\bignored_local_receipt_[0-9]{3}\b/u);
  const rowMatch = String(notes).match(/\bparsed_row_[0-9]{2}\b/u);
  if (!receiptMatch || !rowMatch) return null;
  return {
    receipt_id: receiptMatch[0],
    row_id: rowMatch[0],
  };
}

function ratio(numerator, denominator) {
  if (!denominator) return null;
  return Math.round((numerator / denominator) * 1_000_000) / 1_000_000;
}

function passesThreshold(value, threshold) {
  return typeof value === "number" && typeof threshold === "number" && value >= threshold;
}

function roundMoney(value) {
  return Math.round(value * 100) / 100;
}

function loadJson(filePath) {
  assert(existsSync(filePath), `Missing input file: ${repoRelativeOrSanitized(filePath)}`);
  return JSON.parse(readFileSync(filePath, "utf8"));
}

function repoRelativeOrSanitized(filePath) {
  const absolutePath = path.resolve(filePath);
  const relativePath = path.relative(REPO_ROOT, absolutePath);
  if (!relativePath.startsWith("..") && !path.isAbsolute(relativePath)) {
    return relativePath;
  }
  return "local_tmp_sanitized_input";
}

function printHelp() {
  console.log(`Usage: pnpm --dir web ocr:benchmark-metrics-report [--coverage FILE] [--ground-truth FILE] [--ground-truth-report FILE]

Computes fail-closed OCR/parser metrics from sanitized coverage rows and labeled
redacted benchmark candidates. It does not accept OCR, feed runtime matching,
write DB rows, activate aliases, enable fuzzy matching, or promote live proof.`);
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

try {
  main();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}
