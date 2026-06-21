import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const scriptPath = path.join(
  process.cwd(),
  "scripts/ocr/broader-source-evidence-inspection-report.mjs",
);
const tempRoots: string[] = [];

afterEach(() => {
  for (const tempRoot of tempRoots.splice(0)) {
    rmSync(tempRoot, { force: true, recursive: true });
  }
});

describe("broader source evidence inspection report CLI", () => {
  it("keeps broader two-chain evidence review-only until selected-store proof exists", () => {
    const tempRoot = createTempRoot();
    const coveragePath = writeJson(tempRoot, "coverage.json", {
      parsed_rows_included: true,
      images_uploaded: 1,
      scans: [
        {
          receipt_id: "receipt-a",
          parsedRows: [
            {
              row_id: "r1",
              code: "7290000000001",
              code_shape: "global_ean13_shape",
              line_total: 12.9,
              receipt_line_total: 25.8,
              receipt_quantity: 2,
              receipt_unit_price: 12.9,
              name: "מוצר בדיקה",
            },
            {
              row_id: "r2",
              code: "12345",
              code_shape: "other_numeric_shape",
              line_total: 4,
              name: "קוד פנימי",
            },
            {
              row_id: "r3",
              code: "7290000000091",
              code_shape: "global_ean13_shape",
              line_total: 29.9,
              name: "דמי משלוח",
            },
            {
              row_id: "r4",
              code: "884912129512",
              code_shape: "global_upca_shape",
              line_total: 21.9,
              name: "קוקו פבלס",
              matched_seed_source: true,
            },
          ],
        },
      ],
    });
    const sourceImportReadinessPath = writeJson(tempRoot, "source-import-readiness.json", {
      artifact: "receipt_source_import_readiness_report",
      status: "blocked_no_new_safe_import_candidates",
      new_import_candidate_count: 0,
      candidates: [
        {
          code: "7290000000001",
          readiness_bucket: "blocked_not_found_in_selected_official_sources",
          decision_status: "rejected_or_blocked",
        },
      ],
    });
    const fixturePath = writeJson(tempRoot, "fixture.json", {
      canonical_products: [{ canonical_product_id: "cp_seeded" }],
      source_product_rows: [{ source_item_code: "884912129512" }],
    });
    const officialSourceEvidencePath = writeJson(tempRoot, "official-source-evidence.json", {
      source_files: [
        {
          chain_key: "shufersal",
          chain_code: "7290027600007",
          external_store_id: "001",
          file_name: "PriceFull7290027600007-001-001-20260617-000000.gz",
          snapshot_date: "2026-06-17",
          rows: [
            {
              item_code: "7290000000001",
              item_name: "מוצר בדיקה שופרסל",
              price: 12.9,
            },
            {
              item_code: "7290000000091",
              item_name: "דמי משלוח",
              price: 29.9,
            },
          ],
        },
        {
          chain_key: "rami_levy",
          chain_code: "7290058140886",
          external_store_id: "055",
          file_name: "PriceFull7290058140886-055-20260617-000000.gz",
          snapshot_date: "2026-06-17",
          rows: [
            {
              item_code: "7290000000001",
              item_name: "מוצר בדיקה רמי לוי",
              price: 11.9,
            },
            {
              item_code: "7290000000091",
              item_name: "דמי משלוח",
              price: 29.9,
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
          "--coverage",
          coveragePath,
          "--source-import-readiness",
          sourceImportReadinessPath,
          "--fixture",
          fixturePath,
          "--official-source-evidence",
          officialSourceEvidencePath,
        ],
        { cwd: process.cwd(), encoding: "utf8" },
      ),
    );

    expect(report).toMatchObject({
      artifact: "broader_source_evidence_inspection_report",
      status: "blocked_no_strict_import_candidates",
      strict_import_candidate_count: 0,
      source_identity_candidate_only_count: 1,
      capability_flags: {
        dbWritesAllowed: false,
        sourceRowsAcceptedByThisReport: false,
        storePriceImportAllowed: false,
        aliasActivationAllowed: false,
        fuzzyMatchingAllowed: false,
      },
      controlled_import: {
        runnable: false,
      },
    });
    expect(decisionFor(report, "7290000000001")).toBe(
      "source_identity_candidate_only_missing_selected_store_price_proof",
    );
    expect(receiptRowFor(report, "7290000000001")).toMatchObject({
      line_total: 12.9,
      receipt_line_total: 25.8,
      receipt_quantity: 2,
      receipt_unit_price: 12.9,
    });
    expect(decisionFor(report, "12345")).toBe("blocked_private_or_non_global_code");
    expect(decisionFor(report, "7290000000091")).toBe("blocked_non_product_or_shipping");
    expect(decisionFor(report, "884912129512")).toBe("already_seeded_keep_existing");
  });

  it("classifies strict import review candidates without allowing writes", () => {
    const tempRoot = createTempRoot();
    const coveragePath = writeJson(tempRoot, "coverage.json", {
      parsed_rows_included: true,
      images_uploaded: 1,
      scans: [
        {
          receipt_id: "receipt-a",
          parsedRows: [
            {
              row_id: "r1",
              code: "7290000000002",
              code_shape: "global_ean13_shape",
              line_total: 7.5,
              name: "מוצר מוכן",
            },
          ],
        },
      ],
    });
    const sourceImportReadinessPath = writeJson(tempRoot, "source-import-readiness.json", {
      artifact: "receipt_source_import_readiness_report",
      status: "blocked_has_strict_import_review_candidates",
      new_import_candidate_count: 1,
      candidates: [
        {
          code: "7290000000002",
          readiness_bucket: "ready_for_strict_seed_import_review",
          decision_status: "accepted_for_seed_expansion",
        },
      ],
    });
    const fixturePath = writeJson(tempRoot, "fixture.json", {
      canonical_products: [],
      source_product_rows: [],
    });
    const officialSourceEvidencePath = writeJson(tempRoot, "official-source-evidence.json", {
      source_files: [
        {
          chain_key: "shufersal",
          chain_code: "7290027600007",
          external_store_id: "001",
          file_name: "PriceFull7290027600007-001-001-20260617-000000.gz",
          rows: [{ item_code: "7290000000002", item_name: "מוצר מוכן", price: 7.5 }],
        },
        {
          chain_key: "rami_levy",
          chain_code: "7290058140886",
          external_store_id: "055",
          file_name: "PriceFull7290058140886-055-20260617-000000.gz",
          rows: [{ item_code: "7290000000002", item_name: "מוצר מוכן", price: 7.4 }],
        },
      ],
    });

    const report = JSON.parse(
      execFileSync(
        "node",
        [
          scriptPath,
          "--coverage",
          coveragePath,
          "--source-import-readiness",
          sourceImportReadinessPath,
          "--fixture",
          fixturePath,
          "--official-source-evidence",
          officialSourceEvidencePath,
        ],
        { cwd: process.cwd(), encoding: "utf8" },
      ),
    );

    expect(report).toMatchObject({
      status: "blocked_strict_import_review_candidates_found",
      strict_import_candidate_count: 1,
      strict_import_candidate_codes: ["7290000000002"],
      capability_flags: {
        dbWritesAllowed: false,
        sourceRowsAcceptedByThisReport: false,
      },
      controlled_import: {
        runnable: true,
      },
    });
    expect(decisionFor(report, "7290000000002")).toBe("strict_import_review_candidate");
  });

  it("searches UPC-A leading-zero EAN-13 variants without accepting rows for import", () => {
    const tempRoot = createTempRoot();
    const coveragePath = writeJson(tempRoot, "coverage.json", {
      parsed_rows_included: true,
      images_uploaded: 1,
      scans: [
        {
          receipt_id: "receipt-upc",
          parsedRows: [
            {
              row_id: "r1",
              code: "501141753976",
              code_shape: "global_upca_shape",
              line_total: 39.9,
              name: "טבליות פיניש",
            },
          ],
        },
      ],
    });
    const sourceImportReadinessPath = writeJson(tempRoot, "source-import-readiness.json", {
      artifact: "receipt_source_import_readiness_report",
      status: "blocked_no_new_safe_import_candidates",
      new_import_candidate_count: 0,
      candidates: [],
    });
    const fixturePath = writeJson(tempRoot, "fixture.json", {
      canonical_products: [],
      source_product_rows: [],
    });
    const officialSourceEvidencePath = writeJson(tempRoot, "official-source-evidence.json", {
      source_files: [
        {
          chain_key: "shufersal",
          chain_code: "7290027600007",
          external_store_id: "001",
          file_name: "PriceFull7290027600007-001-001-20260617-000000.gz",
          rows: [
            {
              item_code: "0501141753976",
              item_name: "פיניש טבליות",
              price: 39.9,
            },
          ],
        },
        {
          chain_key: "rami_levy",
          chain_code: "7290058140886",
          external_store_id: "055",
          file_name: "PriceFull7290058140886-055-20260617-000000.gz",
          rows: [
            {
              item_code: "0501141753976",
              item_name: "פיניש טבליות",
              price: 35.9,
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
          "--coverage",
          coveragePath,
          "--source-import-readiness",
          sourceImportReadinessPath,
          "--fixture",
          fixturePath,
          "--official-source-evidence",
          officialSourceEvidencePath,
        ],
        { cwd: process.cwd(), encoding: "utf8" },
      ),
    );

    const candidate = candidateFor(report, "501141753976");

    expect(candidate).toMatchObject({
      code: "501141753976",
      code_shape: "global_upca_shape",
      source_code_variants_searched: [
        {
          code: "501141753976",
          code_shape: "global_upca_shape",
          variant_kind: "original",
        },
        {
          code: "0501141753976",
          code_shape: "global_ean13_shape",
          variant_kind: "ean13_with_leading_zero",
        },
      ],
      broader_source_summary: {
        chains_found: ["rami_levy", "shufersal"],
        found_file_count: 2,
      },
      decision: {
        status: "source_identity_candidate_only_missing_selected_store_price_proof",
      },
    });
    expect(candidate?.broader_source_matches).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          chain_key: "shufersal",
          found: true,
          item_code: "0501141753976",
          lookup_code: "0501141753976",
          lookup_variant_kind: "ean13_with_leading_zero",
        }),
        expect.objectContaining({
          chain_key: "rami_levy",
          found: true,
          item_code: "0501141753976",
          lookup_code: "0501141753976",
          lookup_variant_kind: "ean13_with_leading_zero",
        }),
      ]),
    );
    expect(report).toMatchObject({
      strict_import_candidate_count: 0,
      controlled_import: {
        runnable: false,
      },
      capability_flags: {
        dbWritesAllowed: false,
        sourceRowsAcceptedByThisReport: false,
        storePriceImportAllowed: false,
      },
    });
  });
});

function createTempRoot() {
  const tempRoot = mkdtempSync(path.join(tmpdir(), "meital-broader-source-evidence-"));
  tempRoots.push(tempRoot);
  return tempRoot;
}

function writeJson(tempRoot: string, fileName: string, value: unknown) {
  const filePath = path.join(tempRoot, fileName);
  writeFileSync(filePath, JSON.stringify(value), "utf8");
  return filePath;
}

type BroaderSourceEvidenceReport = {
  candidates: Array<{
    code: string;
    broader_source_matches?: Array<Record<string, unknown>>;
    broader_source_summary?: Record<string, unknown>;
    source_code_variants_searched?: Array<Record<string, unknown>>;
    receipt_rows: Array<{
      line_total: number | null;
      receipt_line_total: number | null;
      receipt_quantity: number | null;
      receipt_unit_price: number | null;
    }>;
    decision: {
      status: string;
    };
  }>;
};

function decisionFor(report: BroaderSourceEvidenceReport, code: string) {
  return candidateFor(report, code)?.decision.status;
}

function receiptRowFor(report: BroaderSourceEvidenceReport, code: string) {
  return candidateFor(report, code)?.receipt_rows[0];
}

function candidateFor(report: BroaderSourceEvidenceReport, code: string) {
  return report.candidates.find((candidate) => candidate.code === code);
}
