import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const scriptPath = path.join(
  process.cwd(),
  "scripts/ocr/receipt-source-import-readiness-report.mjs",
);
const tempRoots: string[] = [];

afterEach(() => {
  for (const tempRoot of tempRoots.splice(0)) {
    rmSync(tempRoot, { force: true, recursive: true });
  }
});

describe("receipt source import readiness report CLI", () => {
  it("reclassifies accepted source candidates as already seeded when the current fixture contains them", () => {
    const tempRoot = createTempRoot();
    const sourceCrossReferencePath = writeJson(tempRoot, "source-cross-reference.json", {
      status: "has_official_source_expansion_candidates",
      decision_counts: {
        accepted_for_seed_expansion: 1,
        rejected_or_blocked: 1,
      },
      capability_flags: {
        official_source_rows_inspected: true,
      },
      candidates: [
        {
          code: "7290119373048",
          code_shape: "global_ean13_shape",
          receipt_rows: [{ row_id: "parsed_row_01" }],
          selected_store_matches: [
            { chain_key: "shufersal", found: true, item_name: "חטיף", price: 10 },
            { chain_key: "rami_levy", found: true, item_name: "חטיף", price: 9 },
          ],
          decision: {
            status: "accepted_for_seed_expansion",
            reason: "valid global code found once in every selected official source file",
          },
        },
        {
          code: "8410376037883",
          code_shape: "global_ean13_shape",
          receipt_rows: [{ row_id: "parsed_row_02" }],
          selected_store_matches: [
            { chain_key: "shufersal", found: false },
            { chain_key: "rami_levy", found: true, item_name: "עוגיות", price: 37.2 },
          ],
          decision: {
            status: "rejected_or_blocked",
            reason: "selected_store_source_rows_found_1_of_2",
          },
        },
      ],
    });
    const fixturePath = writeJson(tempRoot, "fixture.json", {
      canonical_products: [{ canonical_key: "cp_seeded" }],
      source_product_rows: [{ source_item_code: "7290119373048" }],
      barcode_alias_candidates: [{ normalized_alias: "7290119373048" }],
    });

    const report = JSON.parse(
      execFileSync(
        "node",
        [
          scriptPath,
          "--source-cross-reference",
          sourceCrossReferencePath,
          "--fixture",
          fixturePath,
        ],
        { cwd: process.cwd(), encoding: "utf8" },
      ),
    );

    expect(report).toMatchObject({
      artifact: "receipt_source_import_readiness_report",
      status: "blocked_no_new_safe_import_candidates",
      new_import_candidate_count: 0,
      readiness_counts: {
        already_seeded_keep_existing: 1,
        blocked_one_chain_only: 1,
      },
      capability_flags: {
        dbWritesAllowed: false,
        storePriceImportAllowed: false,
        manualProductEntryUsed: false,
        sourceRowsAcceptedByThisReport: false,
        aliasActivationAllowed: false,
        fuzzyMatchingAllowed: false,
        evaluatorPromoted: false,
        liveProofPromoted: false,
      },
    });
  });

  it("keeps new accepted candidates blocked for a later strict import plan", () => {
    const tempRoot = createTempRoot();
    const sourceCrossReferencePath = writeJson(tempRoot, "source-cross-reference.json", {
      candidates: [
        {
          code: "7290119373048",
          code_shape: "global_ean13_shape",
          receipt_rows: [{ row_id: "parsed_row_01" }],
          selected_store_matches: [
            { chain_key: "shufersal", found: true },
            { chain_key: "rami_levy", found: true },
          ],
          decision: {
            status: "accepted_for_seed_expansion",
            reason: "valid global code found once in every selected official source file",
          },
        },
      ],
    });
    const fixturePath = writeJson(tempRoot, "fixture.json", {
      canonical_products: [],
      source_product_rows: [],
      barcode_alias_candidates: [],
    });

    const report = JSON.parse(
      execFileSync(
        "node",
        [
          scriptPath,
          "--source-cross-reference",
          sourceCrossReferencePath,
          "--fixture",
          fixturePath,
        ],
        { cwd: process.cwd(), encoding: "utf8" },
      ),
    );

    expect(report).toMatchObject({
      status: "blocked_has_strict_import_review_candidates",
      new_import_candidate_count: 1,
      new_import_candidate_codes: ["7290119373048"],
      readiness_counts: {
        ready_for_strict_seed_import_review: 1,
      },
    });
  });

  it("blocks benchmark-labeled non-product rows before source import review", () => {
    const tempRoot = createTempRoot();
    const sourceCrossReferencePath = writeJson(tempRoot, "source-cross-reference.json", {
      candidates: [
        {
          code: "7290000000091",
          code_shape: "global_ean13_shape",
          receipt_rows: [
            {
              receipt_id: "ignored_local_receipt_023",
              row_id: "parsed_row_03",
            },
          ],
          selected_store_matches: [
            { chain_key: "shufersal", found: true, item_name: "פלפל אדום", price: 12.9 },
            { chain_key: "rami_levy", found: false },
          ],
          decision: {
            status: "rejected_or_blocked",
            reason: "selected_store_source_rows_found_1_of_2",
          },
        },
      ],
    });
    const fixturePath = writeJson(tempRoot, "fixture.json", {
      canonical_products: [],
      source_product_rows: [],
      barcode_alias_candidates: [],
    });
    const groundTruthPath = writeJson(tempRoot, "ground-truth.json", {
      receipts: [
        {
          receipt_id: "ocr-benchmark-0010",
          product_lines: [
            {
              line_id: "L03",
              visible_source_code: "7290000000091",
              is_product_line: false,
              notes:
                "Agent-reviewed label candidate from sanitized OCR overlap row parsed_row_03 / ignored_local_receipt_023.",
            },
          ],
        },
      ],
    });

    const report = JSON.parse(
      execFileSync(
        "node",
        [
          scriptPath,
          "--source-cross-reference",
          sourceCrossReferencePath,
          "--fixture",
          fixturePath,
          "--ground-truth",
          groundTruthPath,
        ],
        { cwd: process.cwd(), encoding: "utf8" },
      ),
    );

    expect(report).toMatchObject({
      status: "blocked_no_new_safe_import_candidates",
      new_import_candidate_count: 0,
      readiness_counts: {
        blocked_non_product_or_shipping: 1,
      },
      candidates: [
        {
          code: "7290000000091",
          decision_status: "rejected_or_blocked",
          readiness_bucket: "blocked_non_product_or_shipping",
          reason: "benchmark labels mark all linked receipt rows as non-product or shipping",
          non_product_receipt_row_count: 1,
          product_receipt_row_count: 0,
        },
      ],
    });
  });
});

function createTempRoot() {
  const tempRoot = mkdtempSync(path.join(tmpdir(), "meital-source-readiness-"));
  tempRoots.push(tempRoot);
  return tempRoot;
}

function writeJson(tempRoot: string, fileName: string, value: unknown) {
  const filePath = path.join(tempRoot, fileName);
  writeFileSync(filePath, JSON.stringify(value), "utf8");
  return filePath;
}
