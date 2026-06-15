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
  preprocessing_readiness: {
    schema_version: "1.0";
    analysis_attempted: true;
    image_header_profile_count: number;
    supported_header_count: number;
    unsupported_header_count: number;
    small_file_count: number;
    large_file_count: number;
    byte_size_bucket_counts: {
      small_under_100kb: number;
      medium_100kb_to_under_2mb: number;
      large_2mb_or_more: number;
    };
    preprocessing_candidate_profiles: Array<{
      profile_ordinal: number;
      profile:
        | "jpeg_binary"
        | "png_binary"
        | "webp_binary"
        | "heic_binary"
        | "unsupported_or_unknown_binary";
      image_count: number;
    }>;
    recommended_next_local_action:
      | "add_local_receipt_images_before_preprocessing_smoke"
      | "review_local_image_formats_before_preprocessing_smoke"
      | "install_tesseract_before_local_ocr_readiness"
      | "install_hebrew_traineddata_before_ocr"
      | "ready_for_non_text_preprocessing_smoke";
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
      expect(report.preprocessing_readiness).toEqual({
        schema_version: "1.0",
        analysis_attempted: true,
        image_header_profile_count: 1,
        supported_header_count: 0,
        unsupported_header_count: 3,
        small_file_count: 3,
        large_file_count: 0,
        byte_size_bucket_counts: {
          small_under_100kb: 3,
          medium_100kb_to_under_2mb: 0,
          large_2mb_or_more: 0,
        },
        preprocessing_candidate_profiles: [
          {
            profile_ordinal: 1,
            profile: "unsupported_or_unknown_binary",
            image_count: 3,
          },
        ],
        recommended_next_local_action: "review_local_image_formats_before_preprocessing_smoke",
      });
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

  it("keeps preprocessing readiness aggregate-only and non-identifying", () => {
    const fixture = createFixtureCorpus();

    try {
      const { report } = runSmoke(fixture.receiptsDir);
      const preprocessingText = JSON.stringify(report.preprocessing_readiness);
      const forbiddenFragments = [
        "hash",
        "exact",
        "path",
        "filename",
        "basename",
        "header_bytes",
        "exif",
        "dimension",
        "width",
        "height",
        "crop",
        "rotation",
        "ocr_text",
        "raw_text",
        "provider",
        "benchmark_ready",
        "api_ready",
        "mvp_ready",
      ];

      for (const forbidden of forbiddenFragments) {
        expect(preprocessingText).not.toContain(forbidden);
      }
      expect(report.preprocessing_readiness.preprocessing_candidate_profiles).toEqual([
        {
          profile_ordinal: 1,
          profile: "unsupported_or_unknown_binary",
          image_count: 3,
        },
      ]);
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

    expect(statusText).not.toContain("missing hebrew traineddata");
    expect(ocrPlanText).not.toContain("hebrew traineddata is missing");
    expect(ocrPlanText).toContain("ready_for_local_smoke_without_ocr_execution");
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
