import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import {
  createReportCliRunner,
  REPORT_CLI_TEST_TIMEOUT_MS,
} from "../../../../test-utils/report-cli";

const runCli = createReportCliRunner(
  "scripts/product-identity/source-backed-alias-candidate-report.ts",
);
const tempRoots: string[] = [];

afterEach(() => {
  for (const tempRoot of tempRoots.splice(0)) {
    rmSync(tempRoot, { force: true, recursive: true });
  }
});

describe(
  "source-backed alias candidate report CLI",
  { timeout: REPORT_CLI_TEST_TIMEOUT_MS },
  () => {
    it("generates review-only alias candidates from official staging rows plus OCR labels", () => {
      const tempRoot = createTempRoot();
      const coveragePath = writeJson(tempRoot, "coverage.json", {
        parsed_rows_included: true,
        scans: [
          {
            receipt_id: "ignored_local_receipt_001",
            parsedRows: [
              {
                row_id: "parsed_row_01",
                code: "7290004131074",
                code_shape: "global_ean13_shape",
                name: "תנובה חלב 3 אחוז 1 ליטר",
                name_source: "inline",
                line_total: 7.35,
              },
              {
                row_id: "parsed_row_02",
                code: "999",
                code_shape: "other_numeric_shape",
                name: "לא קיים במקור",
                line_total: 1,
              },
            ],
          },
        ],
      });
      const fixturePath = writeJson(tempRoot, "fixture.json", {
        canonical_products: [
          {
            canonical_key: "cp_tnuva_milk_3pct_1l",
            canonical_name: "חלב תנובה 3% 1 ליטר",
            normalized_name: "חלב תנובה 3% 1 ליטר",
            category: "dairy_chilled",
            brand: "תנובה",
            manufacturer_name: "תנובה",
            quantity_value: 1,
            quantity_unit: "ליטר",
            pack_count: 1,
            shared_global_barcode: "7290004131074",
            source_row_refs: [],
            seed_readiness: "fixture_only_not_import_ready",
          },
          {
            canonical_key: "cp_other",
            canonical_name: "קורנפלקס תלמה 750 גרם",
            normalized_name: "קורנפלקס תלמה 750 גרם",
            category: "breakfast_cereal",
            brand: "תלמה",
            manufacturer_name: "יוניליוור",
            quantity_value: 750,
            quantity_unit: "גרם",
            pack_count: 1,
            shared_global_barcode: "7290002868996",
            source_row_refs: [],
            seed_readiness: "fixture_only_not_import_ready",
          },
        ],
      });
      const stagingReportPath = writeJson(tempRoot, "staging-report.json", {
        artifactKind: "official_catalog_staging_report",
        capabilityFlags: {
          aliasActivationAllowed: false,
          canonicalWritesAllowed: false,
          fuzzyMatchingAllowed: false,
          liveProofPromoted: false,
          sourceTruthWritesAllowed: false,
        },
        stagingRows: [
          {
            chain_code: "7290027600007",
            chain_key: "shufersal",
            code_classification: {
              barcodeKind: "global_ean13",
              isGlobalBarcode: true,
              isWeighted: false,
              normalizedCode: "7290004131074",
            },
            item_code: "7290004131074",
            item_name: "חלב תנובה 3% 1 ליטר",
            item_price: 7.35,
            manufacturer_name: "תנובה",
            normalized_name: "חלב תנובה 3% 1 ליטר",
            price_update_date: "2026-06-18",
            quantity_unit: "ליטר",
            quantity_value: 1,
            source_file: "PriceFull7290027600007-007-179-20260618-030000.gz",
            source_row_ref:
              "PriceFull7290027600007-007-179-20260618-030000.gz#row=1&ItemCode=7290004131074",
            store_code: "179",
          },
        ],
      });

      const result = runCli([
        "--coverage",
        coveragePath,
        "--fixture",
        fixturePath,
        "--staging-report",
        stagingReportPath,
      ]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(result.stderr).toBe("");
      expect(report).toMatchObject({
        artifact: "source_backed_alias_candidate_report",
        status: "blocked_review_only_source_backed_alias_candidates",
        input_counts: {
          parsed_rows: 2,
          source_backed_receipt_rows: 1,
          staging_rows: 1,
        },
        candidate_counts: {
          activation_relevant_ambiguous_normalized_aliases: 0,
          ambiguous_normalized_aliases: 0,
          source_backed_codes: 1,
          review_only_candidates: 1,
        },
        candidate_quality: {
          barcode_compatible_filter_enabled: true,
          coverage_gap_quality_risk_counts: {},
          lower_ranked_barcode_compatible_candidates_pruned: 0,
          pruned_global_barcode_mismatch_candidates: 1,
          selected_candidate_limit_per_receipt_row: 3,
          selected_candidate_quality_risk_counts: {
            missing_metadata_evidence: 1,
          },
          source_backed_rows_without_barcode_compatible_canonical: 0,
        },
        capability_flags: {
          mayAutoAcceptAliases: false,
          mayActivateAliases: false,
          mayMatchRuntimeFromAliases: false,
          mayWriteDb: false,
        },
      });
      expect(report.candidates[0]).toMatchObject({
        canonical_key: "cp_tnuva_milk_3pct_1l",
        evaluator_eligible: true,
        permissions: {
          may_activate_alias: false,
          may_match_runtime_from_alias: false,
          may_write_db: false,
        },
      });
      expect(report.candidates[0].normalized_aliases).toContain("חלב תנובה 3% 1 ליטר");
      expect(report.candidates[0].quality_risks).toEqual(["missing_metadata_evidence"]);
    });

    it("keeps adjacent OCR names out of alias evidence while preserving them for audit refs", () => {
      const tempRoot = createTempRoot();
      const coveragePath = writeJson(tempRoot, "coverage.json", {
        parsed_rows_included: true,
        scans: [
          {
            receipt_id: "ignored_local_receipt_001",
            parsedRows: [
              {
                row_id: "parsed_row_01",
                code: "7290004131074",
                code_shape: "global_ean13_shape",
                name: "מועדון לקוחות מצטרפים היום",
                name_source: "adjacent",
                line_total: 7.35,
              },
            ],
          },
        ],
      });
      const fixturePath = writeJson(tempRoot, "fixture.json", {
        canonical_products: [
          {
            canonical_key: "cp_tnuva_milk_3pct_1l",
            canonical_name: "חלב תנובה 3% 1 ליטר",
            normalized_name: "חלב תנובה 3% 1 ליטר",
            category: "dairy_chilled",
            brand: "תנובה",
            manufacturer_name: "תנובה",
            quantity_value: 1,
            quantity_unit: "ליטר",
            pack_count: 1,
            shared_global_barcode: "7290004131074",
            source_row_refs: [],
            seed_readiness: "fixture_only_not_import_ready",
          },
        ],
      });
      const stagingReportPath = writeJson(tempRoot, "staging-report.json", {
        artifactKind: "official_catalog_staging_report",
        capabilityFlags: {
          aliasActivationAllowed: false,
          canonicalWritesAllowed: false,
          fuzzyMatchingAllowed: false,
          liveProofPromoted: false,
          sourceTruthWritesAllowed: false,
        },
        stagingRows: [
          {
            chain_code: "7290027600007",
            chain_key: "shufersal",
            code_classification: {
              barcodeKind: "global_ean13",
              isGlobalBarcode: true,
              isWeighted: false,
              normalizedCode: "7290004131074",
            },
            item_code: "7290004131074",
            item_name: "חלב תנובה 3% 1 ליטר",
            item_price: 7.35,
            manufacturer_name: "תנובה",
            normalized_name: "חלב תנובה 3% 1 ליטר",
            price_update_date: "2026-06-18",
            quantity_unit: "ליטר",
            quantity_value: 1,
            source_file: "PriceFull7290027600007-007-179-20260618-030000.gz",
            source_row_ref:
              "PriceFull7290027600007-007-179-20260618-030000.gz#row=1&ItemCode=7290004131074",
            store_code: "179",
          },
        ],
      });

      const result = runCli([
        "--coverage",
        coveragePath,
        "--fixture",
        fixturePath,
        "--staging-report",
        stagingReportPath,
      ]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(report.candidates).toHaveLength(1);
      expect(report.candidates[0]).toMatchObject({
        alias_names: ["חלב תנובה 3% 1 ליטר"],
        receipt_refs: [
          {
            parsed_name: "מועדון לקוחות מצטרפים היום",
            parsed_name_source: "adjacent",
          },
        ],
      });
      expect(report.candidates[0].normalized_aliases).not.toContain(
        "מועדון לקוחות מצטרפים היום",
      );
    });

    it("surfaces package, quantity, name, and brand disagreement risks without enabling activation", () => {
      const tempRoot = createTempRoot();
      const coveragePath = writeJson(tempRoot, "coverage.json", {
        parsed_rows_included: true,
        scans: [
          {
            receipt_id: "ignored_local_receipt_001",
            parsedRows: [
              {
                row_id: "parsed_row_01",
                code: "7290004131074",
                code_shape: "global_ean13_shape",
                name: "חטיף שוקולד 100 גרם",
                line_total: 8.9,
              },
            ],
          },
        ],
      });
      const fixturePath = writeJson(tempRoot, "fixture.json", {
        canonical_products: [
          {
            canonical_key: "cp_orange_drink_1l",
            canonical_name: "משקה תפוזים 1 ליטר",
            normalized_name: "משקה תפוזים 1 ליטר",
            category: "beverages",
            brand: "מותג ב",
            manufacturer_name: "יצרן ב",
            quantity_value: 1,
            quantity_unit: "ליטר",
            pack_count: 1,
            shared_global_barcode: "7290004131074",
            source_row_refs: [],
            seed_readiness: "fixture_only_not_import_ready",
          },
        ],
      });
      const stagingReportPath = writeJson(tempRoot, "staging-report.json", {
        artifactKind: "official_catalog_staging_report",
        capabilityFlags: {
          aliasActivationAllowed: false,
          canonicalWritesAllowed: false,
          fuzzyMatchingAllowed: false,
          liveProofPromoted: false,
          sourceTruthWritesAllowed: false,
        },
        stagingRows: [
          {
            chain_code: "7290027600007",
            chain_key: "shufersal",
            code_classification: {
              barcodeKind: "global_ean13",
              isGlobalBarcode: true,
              isWeighted: false,
              normalizedCode: "7290004131074",
            },
            item_code: "7290004131074",
            item_name: "חטיף שוקולד 100 גרם",
            item_price: 8.9,
            manufacturer_name: "יצרן א",
            normalized_name: "חטיף שוקולד 100 גרם",
            price_update_date: "2026-06-18",
            quantity_unit: "גרם",
            quantity_value: 100,
            source_file: "PriceFull7290027600007-007-179-20260618-030000.gz",
            source_row_ref:
              "PriceFull7290027600007-007-179-20260618-030000.gz#row=2&ItemCode=7290004131074",
            store_code: "179",
          },
        ],
      });

      const result = runCli([
        "--coverage",
        coveragePath,
        "--fixture",
        fixturePath,
        "--staging-report",
        stagingReportPath,
      ]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(result.stderr).toBe("");
      expect(report).toMatchObject({
        candidate_counts: {
          evaluator_eligible_review_candidates: 0,
          review_only_candidates: 1,
        },
        candidate_quality: {
          selected_candidate_quality_risk_counts: {
            brand_manufacturer_disagreement: 1,
            missing_metadata_evidence: 1,
            name_overlap_disagreement: 1,
            package_quantity_disagreement: 1,
          },
        },
        capability_flags: {
          mayActivateAliases: false,
          mayEnableFuzzyMatching: false,
          mayMatchRuntimeFromAliases: false,
          mayWriteDb: false,
        },
      });
      expect(report.candidates[0]).toMatchObject({
        canonical_key: "cp_orange_drink_1l",
        evaluator_eligible: false,
        hard_gates: [
          "token_overlap_too_low",
          "variant_token_conflict",
          "quantity_unit_conflict",
          "brand_manufacturer_conflict",
        ],
        quality_risks: [
          "brand_manufacturer_disagreement",
          "missing_metadata_evidence",
          "name_overlap_disagreement",
          "package_quantity_disagreement",
        ],
      });
    });

    it("records source-backed coverage gaps when all canonical candidates have barcode mismatches", () => {
      const tempRoot = createTempRoot();
      const coveragePath = writeJson(tempRoot, "coverage.json", {
        parsed_rows_included: true,
        scans: [
          {
            receipt_id: "ignored_local_receipt_001",
            parsedRows: [
              {
                row_id: "parsed_row_01",
                code: "7290004131074",
                code_shape: "global_ean13_shape",
                name: "תנובה חלב 3 אחוז 1 ליטר",
                line_total: 7.35,
              },
            ],
          },
        ],
      });
      const fixturePath = writeJson(tempRoot, "fixture.json", {
        canonical_products: [
          {
            canonical_key: "cp_other",
            canonical_name: "קורנפלקס תלמה 750 גרם",
            normalized_name: "קורנפלקס תלמה 750 גרם",
            category: "breakfast_cereal",
            brand: "תלמה",
            manufacturer_name: "יוניליוור",
            quantity_value: 750,
            quantity_unit: "גרם",
            pack_count: 1,
            shared_global_barcode: "7290002868996",
            source_row_refs: [],
            seed_readiness: "fixture_only_not_import_ready",
          },
        ],
      });
      const stagingReportPath = writeJson(tempRoot, "staging-report.json", {
        artifactKind: "official_catalog_staging_report",
        capabilityFlags: {
          aliasActivationAllowed: false,
          canonicalWritesAllowed: false,
          fuzzyMatchingAllowed: false,
          liveProofPromoted: false,
          sourceTruthWritesAllowed: false,
        },
        stagingRows: [
          {
            chain_code: "7290027600007",
            chain_key: "shufersal",
            code_classification: {
              barcodeKind: "global_ean13",
              isGlobalBarcode: true,
              isWeighted: false,
              normalizedCode: "7290004131074",
            },
            item_code: "7290004131074",
            item_name: "חלב תנובה 3% 1 ליטר",
            item_price: 7.35,
            manufacturer_name: "תנובה",
            normalized_name: "חלב תנובה 3% 1 ליטר",
            price_update_date: "2026-06-18",
            quantity_unit: "ליטר",
            quantity_value: 1,
            source_file: "PriceFull7290027600007-007-179-20260618-030000.gz",
            source_row_ref:
              "PriceFull7290027600007-007-179-20260618-030000.gz#row=1&ItemCode=7290004131074",
            store_code: "179",
          },
        ],
      });

      const result = runCli([
        "--coverage",
        coveragePath,
        "--fixture",
        fixturePath,
        "--staging-report",
        stagingReportPath,
      ]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(result.stderr).toBe("");
      expect(report).toMatchObject({
        candidate_counts: {
          source_backed_codes: 1,
          review_only_candidates: 0,
        },
        candidate_quality: {
          coverage_gap_quality_risk_counts: {
            barcode_disagreement: 1,
            brand_manufacturer_disagreement: 1,
            name_overlap_disagreement: 1,
            package_quantity_disagreement: 1,
          },
          pruned_global_barcode_mismatch_candidates: 1,
          source_backed_rows_without_barcode_compatible_canonical: 1,
        },
      });
      expect(report.candidates).toHaveLength(0);
      expect(report.coverage_gap_rows).toHaveLength(1);
      expect(report.coverage_gap_rows[0]).toMatchObject({
        receipt_code: "7290004131074",
        receipt_refs: [
          {
            receipt_id: "ignored_local_receipt_001",
            row_id: "parsed_row_01",
          },
        ],
        source_evidence_refs: [
          "PriceFull7290027600007-007-179-20260618-030000.gz#row=1&ItemCode=7290004131074",
        ],
        pruned_candidate_score_count: 1,
        hard_gate_counts: {
          global_barcode_mismatch: 1,
        },
        quality_risks: [
          "barcode_disagreement",
          "brand_manufacturer_disagreement",
          "name_overlap_disagreement",
          "package_quantity_disagreement",
        ],
      });
    });

    it("fails closed when the staging report claims alias activation is allowed", () => {
      const tempRoot = createTempRoot();
      const coveragePath = writeJson(tempRoot, "coverage.json", {
        parsed_rows_included: true,
        scans: [],
      });
      const fixturePath = writeJson(tempRoot, "fixture.json", {
        canonical_products: [],
      });
      const stagingReportPath = writeJson(tempRoot, "staging-report.json", {
        artifactKind: "official_catalog_staging_report",
        capabilityFlags: {
          aliasActivationAllowed: true,
          canonicalWritesAllowed: false,
          fuzzyMatchingAllowed: false,
          liveProofPromoted: false,
          sourceTruthWritesAllowed: false,
        },
        stagingRows: [],
      });

      const result = runCli([
        "--coverage",
        coveragePath,
        "--fixture",
        fixturePath,
        "--staging-report",
        stagingReportPath,
      ]);

      expect(result.status).not.toBe(0);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain("aliasActivationAllowed must be false");
    });
  },
);

function createTempRoot() {
  const tempRoot = mkdtempSync(path.join(tmpdir(), "meital-source-backed-alias-"));
  tempRoots.push(tempRoot);
  return tempRoot;
}

function writeJson(tempRoot: string, fileName: string, value: unknown) {
  const filePath = path.join(tempRoot, fileName);
  writeFileSync(filePath, JSON.stringify(value), "utf8");
  return filePath;
}
