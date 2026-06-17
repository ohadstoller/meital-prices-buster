import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const scriptPath = path.join(
  process.cwd(),
  "scripts/ocr/ocr-parser-benchmark-report.mjs",
);
const tempRoots: string[] = [];

afterEach(() => {
  for (const tempRoot of tempRoots.splice(0)) {
    rmSync(tempRoot, { force: true, recursive: true });
  }
});

describe("OCR parser benchmark report CLI", () => {
  it("emits blocked benchmark coverage without promoting OCR/parser capability", () => {
    const tempRoot = createTempRoot();
    const coveragePath = writeJson(tempRoot, "coverage.json", {
      parsed_rows_included: true,
      output_sanitized: true,
      images_uploaded: 1,
      aggregate: {
        ocr_attempted_count: 1,
        scans_with_matched_products: 0,
      },
      scans: [
        {
          receipt_id: "ignored_local_receipt_001",
          parsedRows: [
            {
              row_id: "parsed_row_01",
              code: "7290004131074",
              code_shape: "global_ean13_shape",
              name: "חלב תנובה 3% 1 ליטר",
              line_total: 7.35,
              matched_seed_source: true,
            },
            {
              row_id: "parsed_row_02",
              code: "1234567",
              code_shape: "other_numeric_shape",
              name: "שורה חסרה",
              line_total: 12.3,
              matched_seed_source: false,
            },
          ],
        },
      ],
    });
    const sourceCrossReferencePath = writeJson(tempRoot, "source-cross-reference.json", {
      status: "has_official_source_expansion_candidates",
      decision_counts: {
        accepted_for_seed_expansion: 1,
        rejected_or_blocked: 1,
      },
      candidates: [
        {
          code: "7290004131074",
          decision: {
            status: "accepted_for_seed_expansion",
            reason: "valid global code found once in every selected official source file",
          },
        },
        {
          code: "1234567",
          decision: {
            status: "rejected_or_blocked",
            reason: "not_global_catalog_code_shape",
          },
        },
      ],
    });
    const fixturePath = writeJson(tempRoot, "fixture.json", {
      source_product_rows: [{ source_item_code: "7290004131074" }],
    });

    const report = JSON.parse(
      execFileSync(
        "node",
        [
          scriptPath,
          "--coverage",
          coveragePath,
          "--source-cross-reference",
          sourceCrossReferencePath,
          "--fixture",
          fixturePath,
        ],
        { cwd: process.cwd(), encoding: "utf8" },
      ),
    );

    expect(report).toMatchObject({
      artifact: "ocr_parser_benchmark_report",
      status: "blocked_ocr_parser_benchmark_not_accepted",
      input_boundaries: {
        provider_text_persisted: false,
        receipt_paths_persisted: false,
        receipt_filenames_persisted: false,
        secrets_persisted: false,
      },
      corpus_counts: {
        parsed_rows: 2,
        unique_parsed_codes: 2,
      },
      current_seed_overlap: {
        parsed_code_hits_against_current_seed: 1,
        parsed_code_misses_against_current_seed: 1,
      },
      source_cross_reference_summary: {
        accepted_candidates_already_seeded_with_current_fixture: 1,
        accepted_candidates_needing_import_with_current_fixture: 0,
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
    });
  });

  it("fails closed when parser rows are not included", () => {
    const tempRoot = createTempRoot();
    const coveragePath = writeJson(tempRoot, "coverage.json", {
      parsed_rows_included: false,
      scans: [],
    });
    const sourceCrossReferencePath = writeJson(tempRoot, "source-cross-reference.json", {
      candidates: [],
    });
    const fixturePath = writeJson(tempRoot, "fixture.json", {
      source_product_rows: [],
    });

    const result = spawnSync(
      "node",
      [
        scriptPath,
        "--coverage",
        coveragePath,
        "--source-cross-reference",
        sourceCrossReferencePath,
        "--fixture",
        fixturePath,
      ],
      { cwd: process.cwd(), encoding: "utf8" },
    );

    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("--include-parsed-rows");
  });
});

function createTempRoot() {
  const tempRoot = mkdtempSync(path.join(tmpdir(), "meital-ocr-parser-report-"));
  tempRoots.push(tempRoot);
  return tempRoot;
}

function writeJson(tempRoot: string, fileName: string, value: unknown) {
  const filePath = path.join(tempRoot, fileName);
  writeFileSync(filePath, JSON.stringify(value), "utf8");
  return filePath;
}
