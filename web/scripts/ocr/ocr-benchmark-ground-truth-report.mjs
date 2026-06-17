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
const DEFAULT_SCHEMA_PATH = path.join(
  REPO_ROOT,
  "docs/data/ocr-benchmark-ground-truth-template.schema.json",
);
const REQUIRED_USABLE_REDACTED_RECEIPTS = 10;

function main() {
  const options = parseArgs(process.argv.slice(2));
  const groundTruth = loadJson(options.groundTruthPath);
  const schema = loadJson(options.schemaPath);
  const report = buildReport({
    groundTruth,
    groundTruthPath: options.groundTruthPath,
    schema,
    schemaPath: options.schemaPath,
  });

  console.log(JSON.stringify(report, null, 2));
}

function parseArgs(args) {
  const options = {
    groundTruthPath: DEFAULT_GROUND_TRUTH_PATH,
    schemaPath: DEFAULT_SCHEMA_PATH,
  };

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--") continue;

    if (arg === "--ground-truth") {
      options.groundTruthPath = path.resolve(requireNextArg(args, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--schema") {
      options.schemaPath = path.resolve(requireNextArg(args, index, arg));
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

function buildReport({ groundTruth, groundTruthPath, schema, schemaPath }) {
  const validationErrors = validateGroundTruth(groundTruth, schema);
  const receipts = Array.isArray(groundTruth.receipts) ? groundTruth.receipts : [];
  const usableReceipts = receipts.filter(
    (receipt) => receipt.redaction_status === "redacted" && receipt.quality_status === "usable",
  );
  const productLines = receipts.flatMap((receipt) =>
    Array.isArray(receipt.product_lines) ? receipt.product_lines : [],
  );
  const labeledProductLines = productLines.filter(
    (line) =>
      line.is_product_line === true &&
      typeof line.hebrew_name === "string" &&
      line.hebrew_name.length > 0,
  );
  const usableReceiptsWithLabeledProductLines = usableReceipts.filter((receipt) =>
    (Array.isArray(receipt.product_lines) ? receipt.product_lines : []).some(
      (line) =>
        line.is_product_line === true &&
        typeof line.hebrew_name === "string" &&
        line.hebrew_name.length > 0,
    ),
  );
  const priceLabeledLines = labeledProductLines.filter(
    (line) => typeof line.expected_line_total === "number",
  );
  const totalLabeledReceipts = usableReceipts.filter(
    (receipt) => typeof receipt.expected_total === "number",
  );
  const mayFeedMatchingRequests = receipts.filter(
    (receipt) => receipt.parser_feed_eligibility?.may_feed_matching === true,
  );

  const hasEnoughReceipts = usableReceipts.length >= REQUIRED_USABLE_REDACTED_RECEIPTS;
  const hasEnoughLineLabels =
    usableReceiptsWithLabeledProductLines.length >= REQUIRED_USABLE_REDACTED_RECEIPTS;
  const status =
    validationErrors.length > 0
      ? "invalid_ground_truth_input"
      : hasEnoughReceipts && hasEnoughLineLabels
        ? "blocked_metrics_not_computed"
        : "blocked_ground_truth_labels_incomplete";
  const blockers = validationErrors.length > 0
    ? ["ground_truth_input_invalid"]
    : [
        hasEnoughReceipts ? null : "redacted_ground_truth_receipts_required",
        hasEnoughLineLabels ? null : "human_product_line_labels_required",
        "provider_output_metrics_not_computed",
        "parser_false_positive_gate_required",
        "may_feed_matching_default_false",
      ].filter(Boolean);

  return {
    artifact: "ocr_benchmark_ground_truth_report",
    artifact_version: "1.0",
    status,
    generated_at: new Date().toISOString(),
    input_refs: {
      ground_truth_ref: repoRelativeOrSanitized(groundTruthPath),
      schema_ref: repoRelativeOrSanitized(schemaPath),
    },
    validation: {
      schema_id: schema.$id ?? null,
      valid: validationErrors.length === 0,
      errors: validationErrors,
    },
    privacy_boundary: {
      raw_images_committed: groundTruth.privacy_boundary?.raw_images_committed === true,
      raw_ocr_payloads_committed:
        groundTruth.privacy_boundary?.raw_ocr_payloads_committed === true,
      receipt_paths_committed: groundTruth.privacy_boundary?.receipt_paths_committed === true,
      secrets_committed: groundTruth.privacy_boundary?.secrets_committed === true,
      redaction_required: groundTruth.privacy_boundary?.redaction_required === true,
    },
    label_counts: {
      receipts_total: receipts.length,
      usable_redacted_receipts: usableReceipts.length,
      receipts_with_expected_total: totalLabeledReceipts.length,
      product_lines_total: productLines.length,
      labeled_product_lines: labeledProductLines.length,
      usable_redacted_receipts_with_labeled_product_lines:
        usableReceiptsWithLabeledProductLines.length,
      product_lines_with_expected_price: priceLabeledLines.length,
      parser_feed_requests: mayFeedMatchingRequests.length,
    },
    acceptance_thresholds: groundTruth.benchmark_acceptance ?? null,
    computed_metrics: {
      product_line_precision: null,
      product_line_recall: null,
      exact_item_price_extraction: null,
      receipt_total_detection: null,
      parser_row_pairing_false_positives: null,
      blocked_reason:
        validationErrors.length > 0
          ? "ground_truth_input_invalid"
          : "provider_output_and_labeled_benchmark_set_not_available",
    },
    capability_flags: {
      ocrBenchmarkAccepted: false,
      parserAccepted: false,
      mayFeedRuntimeMatchingFromBenchmark: false,
      mayImportSourceRows: false,
      mayActivateAliases: false,
      mayEnableFuzzyMatching: false,
      mayPromoteLiveProof: false,
    },
    blockers,
  };
}

function validateGroundTruth(groundTruth, schema) {
  const errors = [];
  if (schema?.$id !== "https://meital.local/schemas/ocr-benchmark-ground-truth-template.schema.json") {
    errors.push("unexpected_schema_id");
  }
  if (groundTruth?.artifact !== "ocr_benchmark_ground_truth") {
    errors.push("artifact_must_be_ocr_benchmark_ground_truth");
  }
  if (!Number.isInteger(groundTruth?.artifact_version) || groundTruth.artifact_version < 1) {
    errors.push("artifact_version_must_be_positive_integer");
  }
  if (!isIsoDateTime(groundTruth?.created_at)) {
    errors.push("created_at_must_be_iso_datetime");
  }
  if (
    ![
      "template_pending_human_labels",
      "labels_ready_for_benchmark",
      "benchmark_accepted",
      "benchmark_rejected",
    ].includes(groundTruth?.status)
  ) {
    errors.push("unsupported_status");
  }
  if (groundTruth?.privacy_boundary?.raw_images_committed !== false) {
    errors.push("raw_images_must_not_be_committed");
  }
  if (groundTruth?.privacy_boundary?.raw_ocr_payloads_committed !== false) {
    errors.push("raw_ocr_payloads_must_not_be_committed");
  }
  if (groundTruth?.privacy_boundary?.receipt_paths_committed !== false) {
    errors.push("receipt_paths_must_not_be_committed");
  }
  if (groundTruth?.privacy_boundary?.secrets_committed !== false) {
    errors.push("secrets_must_not_be_committed");
  }
  if (groundTruth?.privacy_boundary?.redaction_required !== true) {
    errors.push("redaction_required_must_be_true");
  }
  if (groundTruth?.benchmark_acceptance?.may_feed_matching !== false) {
    errors.push("benchmark_acceptance_may_feed_matching_must_default_false");
  }
  if (!Array.isArray(groundTruth?.receipts)) {
    errors.push("receipts_must_be_array");
    return errors;
  }

  for (const [index, receipt] of groundTruth.receipts.entries()) {
    if (!/^ocr-benchmark-[0-9]{4}$/u.test(receipt?.receipt_id ?? "")) {
      errors.push(`receipts.${index}.receipt_id_invalid`);
    }
    if (receipt?.parser_feed_eligibility?.may_feed_matching !== false) {
      errors.push(`receipts.${index}.parser_feed_eligibility_must_default_false`);
    }
    if (!Array.isArray(receipt?.product_lines)) {
      errors.push(`receipts.${index}.product_lines_must_be_array`);
      continue;
    }
    for (const [lineIndex, line] of receipt.product_lines.entries()) {
      if (!/^L[0-9]{2}$/u.test(line?.line_id ?? "")) {
        errors.push(`receipts.${index}.product_lines.${lineIndex}.line_id_invalid`);
      }
      if (
        line?.visible_source_code !== null &&
        line?.visible_source_code !== undefined &&
        !/^[0-9]{4,14}$/u.test(line.visible_source_code)
      ) {
        errors.push(`receipts.${index}.product_lines.${lineIndex}.visible_source_code_invalid`);
      }
    }
  }

  return errors;
}

function loadJson(filePath) {
  assert(existsSync(filePath), `Missing input file: ${repoRelativeOrSanitized(filePath)}`);
  return JSON.parse(readFileSync(filePath, "utf8"));
}

function requireNextArg(args, index, flag) {
  const value = args[index + 1];
  if (!value || value.startsWith("--")) {
    throw new Error(`${flag} requires a value.`);
  }
  return value;
}

function isIsoDateTime(value) {
  return typeof value === "string" && !Number.isNaN(Date.parse(value));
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
  console.log(`Usage: pnpm --dir web ocr:benchmark-ground-truth-report [--ground-truth FILE] [--schema FILE]

Validates the OCR benchmark ground-truth template and emits a fail-closed
readiness report. It does not run OCR, persist provider payloads, feed runtime
matching, import source rows, activate aliases, or promote live proof.`);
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
