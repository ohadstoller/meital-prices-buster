import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import {
  createReportCliRunner,
  REPORT_CLI_TEST_TIMEOUT_MS,
} from "../../../../test-utils/report-cli";

const runCli = createReportCliRunner(
  "scripts/product-identity/offline-fuzzy-imported-catalog-report.ts",
);
const tempRoots: string[] = [];

afterEach(() => {
  for (const tempRoot of tempRoots.splice(0)) {
    rmSync(tempRoot, { force: true, recursive: true });
  }
});

describe(
  "offline fuzzy imported catalog report CLI",
  { timeout: REPORT_CLI_TEST_TIMEOUT_MS },
  () => {
    it("keeps global receipt-code rows out of offline fuzzy candidate scoring", () => {
      const tempRoot = createTempRoot();
      const coveragePath = writeJson(tempRoot, "coverage.json", {
        parsed_rows_included: true,
        scans: [
          {
            receipt_id: "ignored_local_receipt_005",
            parsedRows: [
              {
                row_id: "parsed_row_03",
                code: "8410376037883",
                code_shape: "global_ean13_shape",
                name: "עוגיות שוקולד ציפס",
                line_total: 37.2,
              },
            ],
          },
        ],
      });
      const catalogPath = writeJson(tempRoot, "catalog.json", {
        canonical_products: [
          {
            canonical_product_id: "101",
            canonical_key: "cp_one_store_exact_code_8410376037883",
            canonical_name: "עוגיות שוקולד ציפס ל",
            normalized_name: "עוגיות שוקולד ציפס ל",
            brand: null,
            manufacturer_name: null,
            category: null,
            quantity_value: null,
            quantity_unit: null,
            pack_count: null,
            barcode_aliases: ["8410376037883"],
            source_rows: [
              {
                source_product_id: "201",
                canonical_key: "cp_one_store_exact_code_8410376037883",
                source_item_code: "8410376037883",
                source_item_name: "עוגיות שוקולד ציפס ל",
                normalized_name: "עוגיות שוקולד ציפס ל",
                barcode_kind: "global_ean13",
              },
            ],
            current_prices: [
              {
                source_product_id: "201",
                source_item_code: "8410376037883",
                chain_code: "7290058140886",
                external_store_id: "055",
                price: 11.9,
                snapshot_date: "2026-06-18",
              },
            ],
          },
          {
            canonical_product_id: "102",
            canonical_key: "cp_other",
            canonical_name: "דגני בוקר קוקו פבלס 311 גרם",
            normalized_name: "דגני בוקר קוקו פבלס 311 גרם",
            barcode_aliases: ["884912129512"],
            source_rows: [],
            current_prices: [],
          },
        ],
      });

      const result = runCli([
        "--coverage",
        coveragePath,
        "--catalog-fixture",
        catalogPath,
        "--max-candidates-per-row",
        "2",
      ]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(result.stderr).toBe("");
      expect(report).toMatchObject({
        artifact: "offline_fuzzy_imported_catalog_report",
        status: "blocked_review_only_offline_fuzzy_imported_catalog",
        input_counts: {
          parsed_rows: 1,
          parsed_rows_with_names: 1,
          catalog_canonical_products: 2,
          catalog_source_rows: 1,
          catalog_current_price_rows: 1,
          candidate_pairs_scored: 0,
        },
        capability_flags: {
          mayAutoAcceptAliases: false,
          mayActivateAliases: false,
          mayMatchRuntime: false,
          mayEnableFuzzyMatching: false,
          mayWriteDb: false,
          mayPromoteLiveProof: false,
        },
      });
      expect(report.rows_with_review_candidates).toBe(0);
      expect(report.row_candidates[0]).toMatchObject({
        code: "8410376037883",
        code_shape: "global_ean13_shape",
        top_candidates: [],
      });
    });

    it("uses explicit receipt source context for private-code review candidates without enabling runtime matching", () => {
      const tempRoot = createTempRoot();
      const coveragePath = writeJson(tempRoot, "coverage.json", {
        parsed_rows_included: true,
        scans: [
          {
            receipt_id: "ignored_local_receipt_003",
            parsedRows: [
              {
                row_id: "parsed_row_01",
                code: "3834413",
                code_shape: "other_numeric_shape",
                name: "גל כביסה פרסיל 2.5 ליטר",
                line_total: 44.9,
              },
            ],
          },
        ],
      });
      const contextPath = writeJson(tempRoot, "receipt-source-context.json", {
        artifact: "receipt_source_context_overlay",
        capability_flags: {
          mayWriteDb: false,
          mayEnableRuntimeMatching: false,
          mayEnableFuzzyMatching: false,
          mayPromoteLiveProof: false,
        },
        contexts: [
          {
            receipt_id: "ignored_local_receipt_003",
            chain_key: "shufersal",
            chain_code: "7290027600007",
            store_ref: "shufersal:179",
            source_context_status: "test_only_not_store_evidence",
          },
        ],
      });
      const catalogPath = writeJson(tempRoot, "catalog.json", {
        canonical_products: [
          {
            canonical_product_id: "201",
            canonical_key: "cp_catalog_laundry_gel",
            canonical_name: "גל כביסה פרסיל 2.5 ליטר",
            normalized_name: "גל כביסה פרסיל 2.5 ליטר",
            brand: "פרסיל",
            manufacturer_name: "פרסיל",
            category: "cleaning",
            quantity_value: 2.5,
            quantity_unit: "ליטר",
            pack_count: null,
            barcode_aliases: ["7290016509786"],
            source_rows: [
              {
                source_product_id: "301",
                canonical_key: "cp_catalog_laundry_gel",
                source_item_code: "7290016509786",
                source_item_name: "גל כביסה פרסיל 2.5 ליטר",
                normalized_name: "גל כביסה פרסיל 2.5 ליטר",
                barcode_kind: "global_ean13",
                chain_key: "shufersal",
                chain_code: "7290027600007",
                store_ref: "shufersal:179",
                brand: "פרסיל",
                manufacturer_name: "פרסיל",
                quantity_value: 2.5,
                quantity_unit: "ליטר",
              },
            ],
            current_prices: [
              {
                source_product_id: "301",
                source_item_code: "7290016509786",
                chain_code: "7290027600007",
                external_store_id: "179",
                price: 29.9,
                snapshot_date: "2026-06-20",
              },
            ],
          },
        ],
      });

      const result = runCli([
        "--coverage",
        coveragePath,
        "--catalog-fixture",
        catalogPath,
        "--receipt-source-context",
        contextPath,
        "--max-candidates-per-row",
        "1",
      ]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(result.stderr).toBe("");
      expect(report).toMatchObject({
        input_counts: {
          receipt_source_contexts_loaded: 1,
          receipt_source_contexts_applied: 1,
        },
        capability_flags: {
          mayAutoAcceptAliases: false,
          mayActivateAliases: false,
          mayMatchRuntime: false,
          mayEnableFuzzyMatching: false,
          mayWriteDb: false,
          mayPromoteLiveProof: false,
        },
      });
      expect(report.row_candidates[0]).toMatchObject({
        chain_key: "shufersal",
        store_ref: "shufersal:179",
        source_context_status: "test_only_not_store_evidence",
      });
      expect(report.row_candidates[0].top_candidates[0]).toMatchObject({
        canonical_key: "cp_catalog_laundry_gel",
        score_band: "review_candidate",
        hard_gates: [],
        may_auto_accept: false,
        may_activate_alias: false,
        may_match_runtime: false,
        may_enable_fuzzy_matching: false,
      });
    });

    it("fails closed when receipt source context belongs to a different coverage corpus", () => {
      const tempRoot = createTempRoot();
      const coveragePath = writeJson(tempRoot, "coverage-current.json", {
        parsed_rows_included: true,
        scans: [
          {
            receipt_id: "ignored_local_receipt_019",
            parsedRows: [
              {
                row_id: "parsed_row_01",
                code: "263830",
                code_shape: "other_numeric_shape",
                name: "חיתולי פרידום",
                line_total: 55,
              },
            ],
          },
        ],
      });
      const staleContextPath = writeJson(tempRoot, "receipt-source-context-stale.json", {
        artifact: "receipt_source_context_overlay",
        input_refs: {
          corpus_ref: "docs/data/older-corpus-with-reused-receipt-ids.json",
        },
        capability_flags: {
          mayWriteDb: false,
          mayEnableRuntimeMatching: false,
          mayEnableFuzzyMatching: false,
          mayPromoteLiveProof: false,
        },
        contexts: [
          {
            receipt_id: "ignored_local_receipt_019",
            chain_key: "shufersal",
            chain_code: "7290027600007",
            store_ref: null,
            source_context_status: "ocr_header_chain_only_not_store_evidence",
          },
        ],
      });
      const catalogPath = writeJson(tempRoot, "catalog.json", {
        canonical_products: [],
      });

      const result = runCli([
        "--coverage",
        coveragePath,
        "--catalog-fixture",
        catalogPath,
        "--receipt-source-context",
        staleContextPath,
      ]);

      expect(result.status).not.toBe(0);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain(
        "Receipt source context corpus_ref does not match coverage input",
      );
    });

    it("counts chain-only receipt source context as applied while preserving storeless evidence", () => {
      const tempRoot = createTempRoot();
      const coveragePath = writeJson(tempRoot, "coverage.json", {
        parsed_rows_included: true,
        scans: [
          {
            receipt_id: "ignored_local_receipt_001",
            parsedRows: [
              {
                row_id: "parsed_row_01",
                code: null,
                code_shape: null,
                name: "שניצל דק טרי פרימיום קג",
                line_total: 3,
              },
            ],
          },
        ],
      });
      const contextPath = writeJson(tempRoot, "receipt-source-context.json", {
        artifact: "receipt_source_context_overlay",
        capability_flags: {
          mayWriteDb: false,
          mayEnableRuntimeMatching: false,
          mayEnableFuzzyMatching: false,
          mayPromoteLiveProof: false,
        },
        contexts: [
          {
            receipt_id: "ignored_local_receipt_001",
            chain_key: "shufersal",
            chain_code: "7290027600007",
            store_ref: null,
            source_context_status: "receipt_source_manifest_chain_only_not_store_evidence",
          },
        ],
      });
      const catalogPath = writeJson(tempRoot, "catalog.json", {
        canonical_products: [
          {
            canonical_product_id: "201",
            canonical_key: "cp_catalog_schnitzel",
            canonical_name: "שניצל דק דק פרימיום",
            normalized_name: "שניצל דק דק פרימיום",
            brand: null,
            manufacturer_name: null,
            category: "meat",
            quantity_value: null,
            quantity_unit: null,
            pack_count: null,
            barcode_aliases: ["7290002681137"],
            source_rows: [
              {
                source_product_id: "301",
                canonical_key: "cp_catalog_schnitzel",
                source_item_code: "7290002681137",
                source_item_name: "שניצל דק דק פרימיום",
                normalized_name: "שניצל דק דק פרימיום",
                barcode_kind: "global_ean13",
                chain_key: "shufersal",
                chain_code: "7290027600007",
                store_ref: "shufersal:179",
              },
            ],
            current_prices: [
              {
                source_product_id: "301",
                source_item_code: "7290002681137",
                chain_code: "7290027600007",
                external_store_id: "179",
                price: 59.9,
                snapshot_date: "2026-06-20",
              },
            ],
          },
          {
            canonical_product_id: "202",
            canonical_key: "cp_wrong_chain_schnitzel",
            canonical_name: "שניצל דק דק פרימיום",
            normalized_name: "שניצל דק דק פרימיום",
            brand: null,
            manufacturer_name: null,
            category: "meat",
            quantity_value: null,
            quantity_unit: null,
            pack_count: null,
            barcode_aliases: ["7290002681137"],
            source_rows: [
              {
                source_product_id: "302",
                canonical_key: "cp_wrong_chain_schnitzel",
                source_item_code: "7290002681137",
                source_item_name: "שניצל דק דק פרימיום",
                normalized_name: "שניצל דק דק פרימיום",
                barcode_kind: "global_ean13",
                chain_key: "rami_levy",
                chain_code: "7290058140886",
                store_ref: "rami_levy:055",
              },
            ],
            current_prices: [],
          },
        ],
      });

      const result = runCli([
        "--coverage",
        coveragePath,
        "--catalog-fixture",
        catalogPath,
        "--receipt-source-context",
        contextPath,
        "--max-candidates-per-row",
        "1",
      ]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(result.stderr).toBe("");
      expect(report.input_counts).toMatchObject({
        candidate_pairs_considered: 2,
        candidate_pairs_prefiltered: 1,
        candidate_pairs_scored: 1,
        receipt_source_contexts_loaded: 1,
        receipt_source_contexts_applied: 1,
      });
      expect(report.row_candidates[0]).toMatchObject({
        chain_key: "shufersal",
        source_context_status: "receipt_source_manifest_chain_only_not_store_evidence",
        store_ref: null,
      });
    });

    it("uses same-chain catalog source rows for chain-only private-code scoring", () => {
      const tempRoot = createTempRoot();
      const coveragePath = writeJson(tempRoot, "coverage.json", {
        parsed_rows_included: true,
        scans: [
          {
            receipt_id: "ignored_local_receipt_001",
            parsedRows: [
              {
                row_id: "parsed_row_01",
                code: "3834413",
                code_shape: "other_numeric_shape",
                name: "גל כביסה פרסיל 2.5 ליטר",
                line_total: 29.9,
              },
            ],
          },
        ],
      });
      const contextPath = writeJson(tempRoot, "receipt-source-context.json", {
        artifact: "receipt_source_context_overlay",
        capability_flags: {
          mayWriteDb: false,
          mayEnableRuntimeMatching: false,
          mayEnableFuzzyMatching: false,
          mayPromoteLiveProof: false,
        },
        contexts: [
          {
            receipt_id: "ignored_local_receipt_001",
            chain_key: "shufersal",
            chain_code: "7290027600007",
            store_ref: null,
            source_context_status: "receipt_source_manifest_chain_only_not_store_evidence",
          },
        ],
      });
      const catalogPath = writeJson(tempRoot, "catalog.json", {
        canonical_products: [
          {
            canonical_product_id: "201",
            canonical_key: "cp_catalog_laundry_gel",
            canonical_name: "גל כביסה פרסיל 2.5 ליטר",
            normalized_name: "גל כביסה פרסיל 2.5 ליטר",
            brand: "פרסיל",
            manufacturer_name: "פרסיל",
            category: "cleaning",
            quantity_value: 2.5,
            quantity_unit: "ליטר",
            pack_count: null,
            barcode_aliases: ["4006381333931"],
            source_rows: [
              {
                source_product_id: "301",
                canonical_key: "cp_catalog_laundry_gel",
                source_item_code: "4006381333931",
                source_item_name: "גל כביסה פרסיל 2.5 ליטר",
                normalized_name: "גל כביסה פרסיל 2.5 ליטר",
                barcode_kind: "global_ean13",
                chain_key: "rami_levy",
                chain_code: "7290058140886",
                store_ref: "rami_levy:055",
              },
              {
                source_product_id: "302",
                canonical_key: "cp_catalog_laundry_gel",
                source_item_code: "4006381333931",
                source_item_name: "גל כביסה פרסיל 2.5 ליטר",
                normalized_name: "גל כביסה פרסיל 2.5 ליטר",
                barcode_kind: "global_ean13",
                chain_key: "shufersal",
                chain_code: "7290027600007",
                store_ref: "shufersal:179",
              },
            ],
            current_prices: [],
          },
          {
            canonical_product_id: "202",
            canonical_key: "cp_wrong_chain_laundry_gel",
            canonical_name: "גל כביסה פרסיל 2.5 ליטר",
            normalized_name: "גל כביסה פרסיל 2.5 ליטר",
            brand: "פרסיל",
            manufacturer_name: "פרסיל",
            category: "cleaning",
            quantity_value: 2.5,
            quantity_unit: "ליטר",
            pack_count: null,
            barcode_aliases: ["4006381333931"],
            source_rows: [
              {
                source_product_id: "303",
                canonical_key: "cp_wrong_chain_laundry_gel",
                source_item_code: "4006381333931",
                source_item_name: "גל כביסה פרסיל 2.5 ליטר",
                normalized_name: "גל כביסה פרסיל 2.5 ליטר",
                barcode_kind: "global_ean13",
                chain_key: "rami_levy",
                chain_code: "7290058140886",
                store_ref: "rami_levy:055",
              },
            ],
            current_prices: [],
          },
          {
            canonical_product_id: "203",
            canonical_key: "cp_same_chain_no_token_overlap",
            canonical_name: "נייר אפיה",
            normalized_name: "נייר אפיה",
            brand: null,
            manufacturer_name: null,
            category: "baking",
            quantity_value: null,
            quantity_unit: null,
            pack_count: null,
            barcode_aliases: ["7290000000000"],
            source_rows: [
              {
                source_product_id: "304",
                canonical_key: "cp_same_chain_no_token_overlap",
                source_item_code: "7290000000000",
                source_item_name: "נייר אפיה",
                normalized_name: "נייר אפיה",
                barcode_kind: "global_ean13",
                chain_key: "shufersal",
                chain_code: "7290027600007",
                store_ref: "shufersal:179",
              },
            ],
            current_prices: [],
          },
        ],
      });

      const result = runCli([
        "--coverage",
        coveragePath,
        "--catalog-fixture",
        catalogPath,
        "--receipt-source-context",
        contextPath,
        "--max-candidates-per-row",
        "1",
      ]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(report.input_counts).toMatchObject({
        candidate_pairs_considered: 3,
        candidate_pairs_prefiltered: 2,
        candidate_pairs_scored: 1,
      });
      expect(report.row_candidates[0].top_candidates[0]).toMatchObject({
        score_band: "review_candidate",
        may_match_runtime: false,
        may_enable_fuzzy_matching: false,
      });
      expect(report.row_candidates[0].top_candidates[0].blockers).toContain(
        "private_code_chain_only_review_only",
      );
      expect(report.row_candidates[0].top_candidates[0].hard_gates).toEqual([]);
      expect(report.row_candidates[0].top_candidates[0].hard_gates).not.toContain(
        "private_code_without_chain_context",
      );
    });

    it("surfaces unique no-code contained-name package candidates as review-only", () => {
      const tempRoot = createTempRoot();
      const coveragePath = writeJson(tempRoot, "coverage.json", {
        parsed_rows_included: true,
        scans: [
          {
            receipt_id: "ignored_local_receipt_001",
            parsedRows: [
              {
                row_id: "parsed_row_01",
                code: null,
                code_shape: "missing_code",
                name: "שעועית לבנה 1ק'ג",
                line_total: 18.9,
              },
            ],
          },
        ],
      });
      const contextPath = writeJson(tempRoot, "receipt-source-context.json", {
        artifact: "receipt_source_context_overlay",
        capability_flags: {
          mayWriteDb: false,
          mayEnableRuntimeMatching: false,
          mayEnableFuzzyMatching: false,
          mayPromoteLiveProof: false,
        },
        contexts: [
          {
            receipt_id: "ignored_local_receipt_001",
            chain_key: "shufersal",
            chain_code: "7290027600007",
            store_ref: null,
            source_context_status: "ocr_header_chain_only_not_store_evidence",
          },
        ],
      });
      const catalogPath = writeJson(tempRoot, "catalog.json", {
        canonical_products: [
          {
            canonical_product_id: "201",
            canonical_key: "cp_beans_white_1kg_sugat",
            canonical_name: "שעועית לבנה 1 ק\"ג סוגת",
            normalized_name: "שעועית לבנה 1 ק\"ג סוגת",
            brand: null,
            manufacturer_name: null,
            category: null,
            quantity_value: null,
            quantity_unit: null,
            pack_count: null,
            barcode_aliases: ["7290001990278"],
            source_rows: [
              {
                source_product_id: "301",
                canonical_key: "cp_beans_white_1kg_sugat",
                source_item_code: "7290001990278",
                source_item_name: "שעועית לבנה 1 ק\"ג סוגת",
                normalized_name: "שעועית לבנה 1 ק\"ג סוגת",
                barcode_kind: "global_ean13",
                chain_key: "shufersal",
                chain_code: "7290027600007",
                store_ref: "shufersal:179",
              },
            ],
            current_prices: [
              {
                source_product_id: "301",
                source_item_code: "7290001990278",
                chain_code: "7290027600007",
                external_store_id: "179",
                price: 8.9,
                snapshot_date: "2026-06-20",
              },
            ],
          },
          {
            canonical_product_id: "202",
            canonical_key: "cp_flour_white_1kg",
            canonical_name: "קמח לבן 1 ק\"ג",
            normalized_name: "קמח לבן 1 ק\"ג",
            brand: null,
            manufacturer_name: null,
            category: null,
            quantity_value: null,
            quantity_unit: null,
            pack_count: null,
            barcode_aliases: ["7290003107216"],
            source_rows: [
              {
                source_product_id: "302",
                canonical_key: "cp_flour_white_1kg",
                source_item_code: "7290003107216",
                source_item_name: "קמח לבן 1 ק\"ג",
                normalized_name: "קמח לבן 1 ק\"ג",
                barcode_kind: "global_ean13",
                chain_key: "shufersal",
                chain_code: "7290027600007",
                store_ref: "shufersal:179",
              },
            ],
            current_prices: [
              {
                source_product_id: "302",
                source_item_code: "7290003107216",
                chain_code: "7290027600007",
                external_store_id: "179",
                price: 5.9,
                snapshot_date: "2026-06-20",
              },
            ],
          },
        ],
      });

      const result = runCli([
        "--coverage",
        coveragePath,
        "--catalog-fixture",
        catalogPath,
        "--receipt-source-context",
        contextPath,
        "--max-candidates-per-row",
        "2",
      ]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(result.stderr).toBe("");
      expect(report.rows_with_review_candidates).toBe(1);
      expect(report.row_candidates[0].top_candidates[0]).toMatchObject({
        canonical_key: "cp_beans_white_1kg_sugat",
        score_band: "review_candidate",
        hard_gates: [],
        may_match_runtime: false,
        may_enable_fuzzy_matching: false,
      });
      expect(report.row_candidates[0].top_candidates[0].blockers).toContain(
        "source_independent_contained_package_review_only",
      );
    });

    it("does not promote no-code contained-name package rows with close ungated alternatives", () => {
      const tempRoot = createTempRoot();
      const coveragePath = writeJson(tempRoot, "coverage.json", {
        parsed_rows_included: true,
        scans: [
          {
            receipt_id: "ignored_local_receipt_001",
            parsedRows: [
              {
                row_id: "parsed_row_01",
                code: null,
                code_shape: "missing_code",
                name: "שעועית 1ק'ג",
                line_total: 18.9,
              },
            ],
          },
        ],
      });
      const catalogPath = writeJson(tempRoot, "catalog.json", {
        canonical_products: [
          {
            canonical_product_id: "201",
            canonical_key: "cp_beans_white_1kg_sugat",
            canonical_name: "שעועית לבנה 1 ק\"ג סוגת",
            normalized_name: "שעועית לבנה 1 ק\"ג סוגת",
            barcode_aliases: ["7290001990278"],
            source_rows: [
              {
                source_product_id: "301",
                canonical_key: "cp_beans_white_1kg_sugat",
                source_item_code: "7290001990278",
                source_item_name: "שעועית לבנה 1 ק\"ג סוגת",
                normalized_name: "שעועית לבנה 1 ק\"ג סוגת",
                barcode_kind: "global_ean13",
              },
            ],
            current_prices: [
              {
                source_product_id: "301",
                source_item_code: "7290001990278",
                price: 8.9,
                snapshot_date: "2026-06-20",
              },
            ],
          },
          {
            canonical_product_id: "202",
            canonical_key: "cp_beans_red_1kg_sugat",
            canonical_name: "שעועית אדומה 1 ק\"ג סוגת",
            normalized_name: "שעועית אדומה 1 ק\"ג סוגת",
            barcode_aliases: ["7290001990279"],
            source_rows: [
              {
                source_product_id: "302",
                canonical_key: "cp_beans_red_1kg_sugat",
                source_item_code: "7290001990279",
                source_item_name: "שעועית אדומה 1 ק\"ג סוגת",
                normalized_name: "שעועית אדומה 1 ק\"ג סוגת",
                barcode_kind: "global_ean13",
              },
            ],
            current_prices: [
              {
                source_product_id: "302",
                source_item_code: "7290001990279",
                price: 8.9,
                snapshot_date: "2026-06-20",
              },
            ],
          },
        ],
      });

      const result = runCli([
        "--coverage",
        coveragePath,
        "--catalog-fixture",
        catalogPath,
        "--max-candidates-per-row",
        "2",
      ]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(report.rows_with_review_candidates).toBe(0);
      expect(report.row_candidates[0].top_candidates).toHaveLength(2);
      expect(report.row_candidates[0].top_candidates[0].score_band).not.toBe(
        "review_candidate",
      );
    });

    it("does not promote contained-package rows when receipt tokens are not a catalog prefix", () => {
      const tempRoot = createTempRoot();
      const coveragePath = writeJson(tempRoot, "coverage.json", {
        parsed_rows_included: true,
        scans: [
          {
            receipt_id: "ignored_local_receipt_001",
            parsedRows: [
              {
                row_id: "parsed_row_01",
                code: null,
                code_shape: "missing_code",
                name: "לבנה שעועית 1ק'ג",
                line_total: 18.9,
              },
            ],
          },
        ],
      });
      const catalogPath = writeJson(tempRoot, "catalog.json", {
        canonical_products: [
          {
            canonical_product_id: "201",
            canonical_key: "cp_beans_white_1kg_sugat",
            canonical_name: "שעועית לבנה 1 ק\"ג סוגת",
            normalized_name: "שעועית לבנה 1 ק\"ג סוגת",
            barcode_aliases: ["7290001990278"],
            source_rows: [
              {
                source_product_id: "301",
                canonical_key: "cp_beans_white_1kg_sugat",
                source_item_code: "7290001990278",
                source_item_name: "שעועית לבנה 1 ק\"ג סוגת",
                normalized_name: "שעועית לבנה 1 ק\"ג סוגת",
                barcode_kind: "global_ean13",
              },
            ],
            current_prices: [
              {
                source_product_id: "301",
                source_item_code: "7290001990278",
                price: 8.9,
                snapshot_date: "2026-06-20",
              },
            ],
          },
        ],
      });

      const result = runCli([
        "--coverage",
        coveragePath,
        "--catalog-fixture",
        catalogPath,
        "--max-candidates-per-row",
        "1",
      ]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(report.rows_with_review_candidates).toBe(0);
      expect(report.row_candidates[0].top_candidates[0]).toMatchObject({
        canonical_key: "cp_beans_white_1kg_sugat",
      });
      expect(report.row_candidates[0].top_candidates[0].score_band).not.toBe(
        "review_candidate",
      );
    });

    it("surfaces unique private-code global-barcode suffix matches as review-only evidence", () => {
      const tempRoot = createTempRoot();
      const coveragePath = writeJson(tempRoot, "coverage.json", {
        parsed_rows_included: true,
        scans: [
          {
            receipt_id: "ignored_local_receipt_019",
            parsedRows: [
              {
                row_id: "parsed_row_11",
                code: "3427154",
                code_shape: "other_numeric_shape",
                name: "שמן זית כתית",
                line_total: 32.9,
              },
            ],
          },
        ],
      });
      const catalogPath = writeJson(tempRoot, "catalog.json", {
        canonical_products: [
          {
            canonical_product_id: "201",
            canonical_key: "cp_olive_oil_suffix",
            canonical_name: "שמן זית כתית מעולה ט",
            normalized_name: "שמן זית כתית מעולה ט",
            brand: null,
            manufacturer_name: null,
            category: null,
            quantity_value: null,
            quantity_unit: null,
            pack_count: null,
            barcode_aliases: [],
            source_rows: [
              {
                source_product_id: "301",
                canonical_key: "cp_olive_oil_suffix",
                source_item_code: "7290003427154",
                source_item_name: "שמן זית כתית מעולה ט",
                normalized_name: "שמן זית כתית מעולה ט",
                barcode_kind: "global_ean13",
              },
            ],
            current_prices: [
              {
                source_product_id: "301",
                source_item_code: "7290003427154",
                price: 29.9,
                snapshot_date: "2026-06-20",
              },
            ],
          },
        ],
      });

      const result = runCli([
        "--coverage",
        coveragePath,
        "--catalog-fixture",
        catalogPath,
        "--max-candidates-per-row",
        "1",
      ]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(report.rows_with_review_candidates).toBe(1);
      expect(report.row_candidates[0].top_candidates[0]).toMatchObject({
        canonical_key: "cp_olive_oil_suffix",
        score_band: "review_candidate",
        hard_gates: ["private_code_without_chain_context"],
        may_match_runtime: false,
        may_enable_fuzzy_matching: false,
      });
      expect(report.row_candidates[0].top_candidates[0].blockers).toContain(
        "private_code_global_suffix_review_only",
      );
    });

    it("uses narrow OCR token variants for private-code suffix review evidence only", () => {
      const tempRoot = createTempRoot();
      const coveragePath = writeJson(tempRoot, "coverage.json", {
        parsed_rows_included: true,
        scans: [
          {
            receipt_id: "ignored_local_receipt_019",
            parsedRows: [
              {
                row_id: "parsed_row_12",
                code: "2692393",
                code_shape: "other_numeric_shape",
                name: "שמן קנולה מןש",
                line_total: 9,
              },
            ],
          },
        ],
      });
      const catalogPath = writeJson(tempRoot, "catalog.json", {
        canonical_products: [
          {
            canonical_product_id: "201",
            canonical_key: "cp_canola_enriched_suffix",
            canonical_name: "שמן קנולה מזוכך מועש",
            normalized_name: "שמן קנולה מזוכך מועש",
            brand: null,
            manufacturer_name: null,
            category: null,
            quantity_value: null,
            quantity_unit: null,
            pack_count: null,
            barcode_aliases: [],
            source_rows: [
              {
                source_product_id: "301",
                canonical_key: "cp_canola_enriched_suffix",
                source_item_code: "7290002692393",
                source_item_name: "שמן קנולה מזוכך מועש",
                normalized_name: "שמן קנולה מזוכך מועש",
                barcode_kind: "global_ean13",
              },
            ],
            current_prices: [
              {
                source_product_id: "301",
                source_item_code: "7290002692393",
                price: 8.9,
                snapshot_date: "2026-06-20",
              },
            ],
          },
          {
            canonical_product_id: "202",
            canonical_key: "cp_canola_spray_no_suffix",
            canonical_name: "תרסיס שמן קנולה רמיל",
            normalized_name: "תרסיס שמן קנולה רמיל",
            brand: null,
            manufacturer_name: null,
            category: null,
            quantity_value: null,
            quantity_unit: null,
            pack_count: null,
            barcode_aliases: [],
            source_rows: [
              {
                source_product_id: "302",
                canonical_key: "cp_canola_spray_no_suffix",
                source_item_code: "7290117903001",
                source_item_name: "תרסיס שמן קנולה רמיל",
                normalized_name: "תרסיס שמן קנולה רמיל",
                barcode_kind: "global_ean13",
              },
            ],
            current_prices: [
              {
                source_product_id: "302",
                source_item_code: "7290117903001",
                price: 12.9,
                snapshot_date: "2026-06-20",
              },
            ],
          },
        ],
      });

      const result = runCli([
        "--coverage",
        coveragePath,
        "--catalog-fixture",
        catalogPath,
        "--max-candidates-per-row",
        "2",
      ]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(report.rows_with_review_candidates).toBe(1);
      const suffixCandidate = report.row_candidates[0].top_candidates.find(
        (candidate: { canonical_key: string }) =>
          candidate.canonical_key === "cp_canola_enriched_suffix",
      );
      const noSuffixCandidate = report.row_candidates[0].top_candidates.find(
        (candidate: { canonical_key: string }) =>
          candidate.canonical_key === "cp_canola_spray_no_suffix",
      );
      expect(suffixCandidate).toMatchObject({
        score_band: "review_candidate",
        hard_gates: ["private_code_without_chain_context"],
        may_match_runtime: false,
        may_enable_fuzzy_matching: false,
      });
      expect(suffixCandidate.blockers).toContain(
        "private_code_global_suffix_review_only",
      );
      expect(noSuffixCandidate?.score_band).not.toBe("review_candidate");
    });

    it("keeps private-code suffix matches blocked when the suffix is not unique", () => {
      const tempRoot = createTempRoot();
      const coveragePath = writeJson(tempRoot, "coverage.json", {
        parsed_rows_included: true,
        scans: [
          {
            receipt_id: "ignored_local_receipt_019",
            parsedRows: [
              {
                row_id: "parsed_row_11",
                code: "3427154",
                code_shape: "other_numeric_shape",
                name: "שמן זית כתית",
                line_total: 32.9,
              },
            ],
          },
        ],
      });
      const catalogProduct = (id: string, canonicalName: string) => ({
        canonical_product_id: id,
        canonical_key: `cp_olive_oil_suffix_${id}`,
        canonical_name: canonicalName,
        normalized_name: canonicalName,
        brand: null,
        manufacturer_name: null,
        category: null,
        quantity_value: null,
        quantity_unit: null,
        pack_count: null,
        barcode_aliases: [`7290003427154`],
        source_rows: [
          {
            source_product_id: `source_${id}`,
            canonical_key: `cp_olive_oil_suffix_${id}`,
            source_item_code: "7290003427154",
            source_item_name: canonicalName,
            normalized_name: canonicalName,
            barcode_kind: "global_ean13",
          },
        ],
        current_prices: [
          {
            source_product_id: `source_${id}`,
            source_item_code: "7290003427154",
            price: 29.9,
            snapshot_date: "2026-06-20",
          },
        ],
      });
      const catalogPath = writeJson(tempRoot, "catalog.json", {
        canonical_products: [
          catalogProduct("201", "שמן זית כתית מעולה ט"),
          catalogProduct("202", "שמן זית כתית מעולה ס"),
        ],
      });

      const result = runCli([
        "--coverage",
        coveragePath,
        "--catalog-fixture",
        catalogPath,
        "--max-candidates-per-row",
        "2",
      ]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(report.rows_with_review_candidates).toBe(0);
      expect(report.row_candidates[0].top_candidates).toHaveLength(2);
      expect(
        report.row_candidates[0].top_candidates.some(
          (candidate: { blockers: string[] }) =>
            candidate.blockers.includes("private_code_global_suffix_review_only"),
        ),
      ).toBe(false);
    });

    it("fails closed in imported DB mode without a database URL", () => {
      const tempRoot = createTempRoot();
      const coveragePath = writeJson(tempRoot, "coverage.json", {
        parsed_rows_included: true,
        scans: [],
      });

      const result = runCli(
        ["--coverage", coveragePath],
        {
          DATABASE_URL: undefined,
          TEST_DATABASE_URL: undefined,
        },
      );

      expect(result.status).not.toBe(0);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain("Set TEST_DATABASE_URL or DATABASE_URL");
    });
  },
);

function createTempRoot() {
  const tempRoot = mkdtempSync(path.join(tmpdir(), "meital-fuzzy-imported-catalog-"));
  tempRoots.push(tempRoot);
  return tempRoot;
}

function writeJson(tempRoot: string, fileName: string, value: unknown) {
  const filePath = path.join(tempRoot, fileName);
  writeFileSync(filePath, JSON.stringify(value), "utf8");
  return filePath;
}
