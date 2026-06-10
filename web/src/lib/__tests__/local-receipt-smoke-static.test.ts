import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

interface SmokeReport {
  artifact: "local_receipt_ocr_smoke_readiness";
  artifact_version: "1.0";
  status: "local_only_not_evidence";
  readiness_status: string;
  corpus_mode: "default_ignored_local_folder" | "operator_override_unverified";
  ocr_attempted: false;
  output_sanitized: true;
  local_corpus: {
    receipt_file_count: number;
    unique_image_count: number;
    duplicate_group_count: number;
    duplicate_groups: Array<{
      duplicate_group_ordinal: number;
      hash_prefix: string;
      file_ordinals: number[];
    }>;
  };
  ocr_prerequisites: {
    tesseract_available: boolean;
    tesseract_version: string | null;
    installed_languages: string[];
    hebrew_traineddata_available: boolean;
  };
  evidence_boundaries: Record<string, false>;
}

const repoRoot = path.join(process.cwd(), "..");
const scriptPath = path.join(repoRoot, "web/scripts/ocr/local-receipt-smoke.mjs");
const statusPath = path.join(repoRoot, "docs/STATUS.md");
const ocrPlanPath = path.join(repoRoot, "docs/data/mvp-ocr-evaluation-and-receipt-intake-plan.md");
const sourceEvidencePath = path.join(repoRoot, "docs/data/mvp-source-resolution-evidence.json");
const sourceEvidenceSchemaPath = path.join(
  repoRoot,
  "docs/data/mvp-source-resolution-evidence.schema.json",
);

function runSmoke(receiptsDir: string) {
  const output = execFileSync("node", [scriptPath, "--receipts-dir", receiptsDir], {
    cwd: repoRoot,
    encoding: "utf8",
  });

  return {
    output,
    report: JSON.parse(output) as SmokeReport,
  };
}

function createFixtureCorpus() {
  const tempRoot = mkdtempSync(path.join(tmpdir(), "meital-ocr-smoke-"));
  const receiptsDir = path.join(tempRoot, "local-fixtures");
  mkdirSync(receiptsDir);

  writeFileSync(path.join(receiptsDir, "first.JPG"), "same-image-content");
  writeFileSync(path.join(receiptsDir, "duplicate.jpeg"), "same-image-content");
  writeFileSync(path.join(receiptsDir, "other.PNG"), "different-image-content");
  writeFileSync(path.join(receiptsDir, "ignored.txt"), "not an image");

  return {
    receiptsDir,
    cleanup: () => rmSync(tempRoot, { recursive: true, force: true }),
  };
}

describe("local receipt OCR smoke readiness harness", () => {
  it("emits sanitized JSON and never attempts OCR", () => {
    const fixture = createFixtureCorpus();

    try {
      const { output, report } = runSmoke(fixture.receiptsDir);

      expect(report).toMatchObject({
        artifact: "local_receipt_ocr_smoke_readiness",
        artifact_version: "1.0",
        status: "local_only_not_evidence",
        corpus_mode: "operator_override_unverified",
        ocr_attempted: false,
        output_sanitized: true,
      });
      expect(report.local_corpus).toMatchObject({
        receipt_file_count: 3,
        unique_image_count: 2,
        duplicate_group_count: 1,
      });
      expect(report.local_corpus.duplicate_groups).toEqual([
        {
          duplicate_group_ordinal: 1,
          hash_prefix: expect.stringMatching(/^[a-f0-9]{12}$/),
          file_ordinals: [1, 2],
        },
      ]);
      expect(Object.values(report.evidence_boundaries)).toEqual([
        false,
        false,
        false,
        false,
        false,
        false,
      ]);
      expect(output).not.toContain(fixture.receiptsDir);
      expect(output).not.toContain("first.JPG");
      expect(output).not.toContain("duplicate.jpeg");
      expect(output).not.toContain("other.PNG");
      expect(output).not.toContain("ocr_text");
      expect(output).not.toContain("raw_text");
      expect(output).not.toContain("raw_path");
      expect(output).not.toContain("image_path");
    } finally {
      fixture.cleanup();
    }
  });

  it("keeps the script local-only and provider-independent", () => {
    const scriptText = readFileSync(scriptPath, "utf8");
    const forbiddenFragments = [
      "fetch(",
      "axios",
      "openai",
      "vision",
      "google",
      "azure",
      "textract",
      'from "pg"',
      "require('pg')",
      'require("pg")',
      "DATABASE_URL",
      "writeFile",
      "appendFile",
      "createWriteStream",
      "next/server",
      "@/app",
      "@/components",
      "@/store",
    ];

    for (const forbidden of forbiddenFragments) {
      expect(scriptText).not.toContain(forbidden);
    }
    expect(scriptText).toContain("ocr_attempted: false");
  });

  it("keeps committed docs/status free of receipt child paths and OCR output", () => {
    const statusText = readFileSync(statusPath, "utf8").toLowerCase();
    const ocrPlanText = readFileSync(ocrPlanPath, "utf8").toLowerCase();
    const statusForbidden = [
      "receipts/",
      ".jpg",
      ".jpeg",
      ".png",
      "codex-remote-attachments",
      "/tmp/",
      "receipt-sample",
      "ocr_text",
      "raw_text",
      "raw_path",
      "image_path",
    ];
    const policyDocForbidden = [
      ".jpg",
      ".jpeg",
      ".png",
      "codex-remote-attachments",
      "/tmp/",
      "receipt-sample",
      "ocr_text",
      "raw_text",
      "raw_path",
      "image_path",
    ];

    for (const forbidden of statusForbidden) {
      expect(statusText).not.toContain(forbidden);
    }
    for (const forbidden of policyDocForbidden) {
      expect(ocrPlanText).not.toContain(forbidden);
    }
  });

  it("does not change official source-resolution evidence artifacts", () => {
    const sourceEvidence = JSON.parse(readFileSync(sourceEvidencePath, "utf8")) as {
      receipt_inputs: Array<{ input_kind: string; ocr_benchmark_eligible: boolean }>;
    };
    const sourceEvidenceSchemaText = readFileSync(sourceEvidenceSchemaPath, "utf8");

    expect(sourceEvidence.receipt_inputs).toHaveLength(4);
    for (const receiptInput of sourceEvidence.receipt_inputs) {
      expect(receiptInput).toMatchObject({
        input_kind: "missing",
        ocr_benchmark_eligible: false,
      });
    }
    expect(sourceEvidenceSchemaText).toContain('"const": "missing"');
    expect(sourceEvidenceSchemaText).toContain('"const": false');
  });
});
