import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const scriptPath = path.join(
  process.cwd(),
  "scripts/ocr/ocr-benchmark-ground-truth-report.mjs",
);
const tempRoots: string[] = [];

afterEach(() => {
  for (const tempRoot of tempRoots.splice(0)) {
    rmSync(tempRoot, { force: true, recursive: true });
  }
});

describe("OCR benchmark ground truth report CLI", () => {
  it("validates the empty template but keeps OCR benchmark blocked", () => {
    const tempRoot = createTempRoot();
    const groundTruthPath = writeJson(tempRoot, "ground-truth.json", validGroundTruth());
    const schemaPath = writeJson(tempRoot, "schema.json", validSchema());

    const report = JSON.parse(
      execFileSync(
        "node",
        [scriptPath, "--ground-truth", groundTruthPath, "--schema", schemaPath],
        { cwd: process.cwd(), encoding: "utf8" },
      ),
    );

    expect(report).toMatchObject({
      artifact: "ocr_benchmark_ground_truth_report",
      status: "blocked_ground_truth_labels_incomplete",
      validation: {
        valid: true,
        errors: [],
      },
      label_counts: {
        receipts_total: 0,
        usable_redacted_receipts: 0,
        product_lines_total: 0,
        usable_redacted_receipts_with_labeled_product_lines: 0,
      },
      capability_flags: {
        ocrBenchmarkAccepted: false,
        parserAccepted: false,
        mayFeedRuntimeMatchingFromBenchmark: false,
        mayActivateAliases: false,
        mayEnableFuzzyMatching: false,
      },
    });
    expect(report.blockers).toContain("redacted_ground_truth_receipts_required");
    expect(report.blockers).toContain("human_product_line_labels_required");
  });

  it("keeps a 10-slot pending labeling worklist blocked until receipts are redacted and labeled", () => {
    const tempRoot = createTempRoot();
    const groundTruth = validGroundTruth();
    groundTruth.receipts = Array.from({ length: 10 }, (_, index) => pendingReceipt(index + 1));
    const groundTruthPath = writeJson(tempRoot, "ground-truth.json", groundTruth);
    const schemaPath = writeJson(tempRoot, "schema.json", validSchema());

    const report = JSON.parse(
      execFileSync(
        "node",
        [scriptPath, "--ground-truth", groundTruthPath, "--schema", schemaPath],
        { cwd: process.cwd(), encoding: "utf8" },
      ),
    );

    expect(report).toMatchObject({
      artifact: "ocr_benchmark_ground_truth_report",
      status: "blocked_ground_truth_labels_incomplete",
      validation: {
        valid: true,
      },
      label_counts: {
        receipts_total: 10,
        usable_redacted_receipts: 0,
        labeled_product_lines: 0,
        usable_redacted_receipts_with_labeled_product_lines: 0,
        parser_feed_requests: 0,
      },
      capability_flags: {
        ocrBenchmarkAccepted: false,
        parserAccepted: false,
        mayFeedRuntimeMatchingFromBenchmark: false,
      },
    });
    expect(report.blockers).toContain("redacted_ground_truth_receipts_required");
    expect(report.blockers).toContain("human_product_line_labels_required");
  });

  it("keeps a 10-receipt redacted worklist blocked on human line labels and metrics", () => {
    const tempRoot = createTempRoot();
    const groundTruth = validGroundTruth();
    groundTruth.receipts = Array.from({ length: 10 }, (_, index) =>
      redactedReceiptCandidate(index + 1),
    );
    const groundTruthPath = writeJson(tempRoot, "ground-truth.json", groundTruth);
    const schemaPath = writeJson(tempRoot, "schema.json", validSchema());

    const report = JSON.parse(
      execFileSync(
        "node",
        [scriptPath, "--ground-truth", groundTruthPath, "--schema", schemaPath],
        { cwd: process.cwd(), encoding: "utf8" },
      ),
    );

    expect(report).toMatchObject({
      artifact: "ocr_benchmark_ground_truth_report",
      status: "blocked_ground_truth_labels_incomplete",
      validation: {
        valid: true,
      },
      label_counts: {
        receipts_total: 10,
        usable_redacted_receipts: 10,
        labeled_product_lines: 0,
        usable_redacted_receipts_with_labeled_product_lines: 0,
        parser_feed_requests: 0,
      },
      capability_flags: {
        ocrBenchmarkAccepted: false,
        parserAccepted: false,
        mayFeedRuntimeMatchingFromBenchmark: false,
      },
    });
    expect(report.blockers).not.toContain("redacted_ground_truth_receipts_required");
    expect(report.blockers).toEqual([
      "human_product_line_labels_required",
      "provider_output_metrics_not_computed",
      "parser_false_positive_gate_required",
      "may_feed_matching_default_false",
    ]);
  });

  it("keeps 10 labeled redacted receipts blocked on metrics and parser acceptance", () => {
    const tempRoot = createTempRoot();
    const groundTruth = validGroundTruth();
    groundTruth.status = "labels_ready_for_benchmark";
    groundTruth.receipts = Array.from({ length: 10 }, (_, index) =>
      labeledReceiptCandidate(index + 1),
    );
    const groundTruthPath = writeJson(tempRoot, "ground-truth.json", groundTruth);
    const schemaPath = writeJson(tempRoot, "schema.json", validSchema());

    const report = JSON.parse(
      execFileSync(
        "node",
        [scriptPath, "--ground-truth", groundTruthPath, "--schema", schemaPath],
        { cwd: process.cwd(), encoding: "utf8" },
      ),
    );

    expect(report).toMatchObject({
      artifact: "ocr_benchmark_ground_truth_report",
      status: "blocked_metrics_not_computed",
      validation: {
        valid: true,
      },
      label_counts: {
        receipts_total: 10,
        usable_redacted_receipts: 10,
        labeled_product_lines: 10,
        usable_redacted_receipts_with_labeled_product_lines: 10,
        parser_feed_requests: 0,
      },
      capability_flags: {
        ocrBenchmarkAccepted: false,
        parserAccepted: false,
        mayFeedRuntimeMatchingFromBenchmark: false,
      },
    });
    expect(report.blockers).toEqual([
      "provider_output_metrics_not_computed",
      "parser_false_positive_gate_required",
      "may_feed_matching_default_false",
    ]);
  });

  it("reports privacy-boundary violations instead of accepting benchmark input", () => {
    const tempRoot = createTempRoot();
    const groundTruth = validGroundTruth();
    groundTruth.privacy_boundary.raw_images_committed = true;
    const groundTruthPath = writeJson(tempRoot, "ground-truth.json", groundTruth);
    const schemaPath = writeJson(tempRoot, "schema.json", validSchema());

    const result = spawnSync(
      "node",
      [scriptPath, "--ground-truth", groundTruthPath, "--schema", schemaPath],
      { cwd: process.cwd(), encoding: "utf8" },
    );
    const report = JSON.parse(result.stdout);

    expect(result.status).toBe(0);
    expect(report.status).toBe("invalid_ground_truth_input");
    expect(report.validation).toMatchObject({
      valid: false,
      errors: ["raw_images_must_not_be_committed"],
    });
    expect(report.capability_flags.ocrBenchmarkAccepted).toBe(false);
  });
});

function validGroundTruth() {
  return {
    artifact: "ocr_benchmark_ground_truth",
    artifact_version: 1,
    status: "template_pending_human_labels",
    created_at: "2026-06-17T10:06:28Z",
    privacy_boundary: {
      raw_images_committed: false,
      raw_ocr_payloads_committed: false,
      receipt_paths_committed: false,
      secrets_committed: false,
      redaction_required: true,
    },
    benchmark_acceptance: {
      provider_selected: null,
      product_line_precision_min: 0.9,
      product_line_recall_min: 0.8,
      exact_item_price_extraction_min: 0.95,
      receipt_total_detection_min: 0.95,
      parser_row_pairing_false_positives_allowed: 0,
      may_feed_matching: false,
    },
    receipts: [] as unknown[],
  };
}

function validSchema() {
  return {
    $id: "https://meital.local/schemas/ocr-benchmark-ground-truth-template.schema.json",
  };
}

function pendingReceipt(index: number) {
  return {
    receipt_id: `ocr-benchmark-${String(index).padStart(4, "0")}`,
    scope: "selected_2_chain_proof",
    chain_code: null,
    store_code: null,
    redaction_status: "pending",
    quality_status: "pending",
    purchase_date: null,
    expected_total: null,
    product_lines: [],
    parser_feed_eligibility: {
      may_feed_matching: false,
      reason: "pending redacted receipt image and human labels",
    },
  };
}

function redactedReceiptCandidate(index: number) {
  return {
    ...pendingReceipt(index),
    scope: "same_chain_benchmark_only_not_proof_scope",
    chain_code: index === 7 ? "rami_levy" : "shufersal",
    redaction_status: "redacted",
    quality_status: "usable",
    parser_feed_eligibility: {
      may_feed_matching: false,
      reason: "redacted benchmark candidate available; human line labels pending",
    },
  };
}

function labeledReceiptCandidate(index: number) {
  return {
    ...redactedReceiptCandidate(index),
    product_lines: [
      {
        line_id: "L01",
        visible_source_code: `72900000000${String(index).padStart(2, "0")}`,
        hebrew_name: `מוצר בדיקה ${index}`,
        quantity_text: null,
        expected_line_total: 10 + index,
        expected_unit_price: null,
        is_product_line: true,
        notes: "unit test benchmark label",
      },
    ],
    parser_feed_eligibility: {
      may_feed_matching: false,
      reason: "labeled benchmark candidate available; metrics still required",
    },
  };
}

function createTempRoot() {
  const tempRoot = mkdtempSync(path.join(tmpdir(), "meital-ocr-ground-truth-"));
  tempRoots.push(tempRoot);
  return tempRoot;
}

function writeJson(tempRoot: string, fileName: string, value: unknown) {
  const filePath = path.join(tempRoot, fileName);
  writeFileSync(filePath, JSON.stringify(value), "utf8");
  return filePath;
}
