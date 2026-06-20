import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import {
  createReportCliRunner,
  REPORT_CLI_TEST_TIMEOUT_MS,
} from "../../../../test-utils/report-cli";

const runCli = createReportCliRunner(
  "scripts/product-identity/receipt-source-context-overlay-report.ts",
);
const tempRoots: string[] = [];

afterEach(() => {
  for (const tempRoot of tempRoots.splice(0)) {
    rmSync(tempRoot, { force: true, recursive: true });
  }
});

describe(
  "receipt source-context overlay report CLI",
  { timeout: REPORT_CLI_TEST_TIMEOUT_MS },
  () => {
    it("emits sanitized chain-only contexts for supported receipt sources", () => {
      const tempRoot = createTempRoot();
      const corpusPath = writeJson(tempRoot, "corpus.json", {
        artifact: "live_ocr_corpus_smoke",
        parsed_rows_included: true,
        scans: [
          {
            receipt_id: "ignored_local_receipt_001",
            ordinal: 1,
            parsedRows: [
              {
                row_id: "parsed_row_01",
                code: "3834413",
                code_shape: "other_numeric_shape",
                name: "גל כביסה פרסיל 2.5 ליטר",
                line_total: 29.9,
              },
              {
                row_id: "parsed_row_02",
                code: null,
                code_shape: null,
                name: "שניצל דק טרי פרימיום קג",
                line_total: 3,
              },
            ],
          },
          {
            receipt_id: "ignored_local_receipt_002",
            ordinal: 2,
            parsedRows: [
              {
                row_id: "parsed_row_01",
                code: "3833648",
                code_shape: "other_numeric_shape",
                name: "שעועית לבנה 1 קג",
                line_total: 18.9,
              },
            ],
          },
          {
            receipt_id: "ignored_local_receipt_003",
            ordinal: 3,
            parsedRows: [
              {
                row_id: "parsed_row_01",
                code: "1234567",
                code_shape: "other_numeric_shape",
                name: "רשת אחרת",
                line_total: 1,
              },
            ],
          },
        ],
      });
      const sourceManifestPath = writeJson(tempRoot, "sources.json", {
        entries: [
          {
            filename: "receipt-001-shufersal-redacted.jpg",
            retailer: "Shufersal Online",
          },
          {
            filename: "receipt-002-rami-levy-redacted.jpg",
            retailer: "Rami Levy",
          },
          {
            filename: "receipt-003-victory-redacted.jpg",
            retailer: "Victory",
          },
        ],
      });
      writeText(tempRoot, "receipt-001-shufersal-redacted.jpg", "fake-image-1");
      writeText(tempRoot, "receipt-002-rami-levy-redacted.jpg", "fake-image-2");
      writeText(tempRoot, "receipt-003-victory-redacted.jpg", "fake-image-3");

      const result = runCli([
        "--corpus",
        corpusPath,
        "--receipts-dir",
        tempRoot,
        "--source-manifest",
        sourceManifestPath,
      ]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(result.stderr).toBe("");
      expect(report).toMatchObject({
        artifact: "receipt_source_context_overlay",
        status: "blocked_context_only_not_matching_evidence",
        counts: {
          contexts_emitted: 2,
          no_code_rows: 1,
          no_code_rows_with_context: 1,
          private_or_non_global_rows: 3,
          private_or_non_global_rows_with_context: 2,
          unsupported_chain_receipts: 1,
        },
        capability_flags: {
          mayEnableFuzzyMatching: false,
          mayEnableRuntimeMatching: false,
          mayPromoteLiveProof: false,
          mayWriteDb: false,
        },
      });
      expect(report.contexts).toEqual([
        expect.objectContaining({
          chain_code: "7290027600007",
          chain_key: "shufersal",
          context_source: "manifest_retailer_or_chain",
          external_store_id: null,
          receipt_id: "ignored_local_receipt_001",
          source_context_status: "receipt_source_manifest_chain_only_not_store_evidence",
          store_ref: null,
          store_context_match_method: null,
        }),
        expect.objectContaining({
          chain_code: "7290058140886",
          chain_key: "rami_levy",
          context_source: "manifest_retailer_or_chain",
          external_store_id: null,
          receipt_id: "ignored_local_receipt_002",
          source_context_status: "receipt_source_manifest_chain_only_not_store_evidence",
          store_ref: null,
          store_context_match_method: null,
        }),
      ]);
      expect(JSON.stringify(report)).not.toContain("receipt-001-shufersal-redacted.jpg");
    });

    it("emits store-level context only when the manifest explicitly provides it", () => {
      const tempRoot = createTempRoot();
      const corpusPath = writeJson(tempRoot, "corpus.json", {
        artifact: "live_ocr_corpus_smoke",
        parsed_rows_included: true,
        scans: [
          {
            receipt_id: "ignored_local_receipt_001",
            ordinal: 1,
            parsedRows: [
              {
                row_id: "parsed_row_01",
                code: "3834413",
                code_shape: "other_numeric_shape",
                name: "גל כביסה פרסיל 2.5 ליטר",
                line_total: 29.9,
              },
              {
                row_id: "parsed_row_02",
                code: null,
                code_shape: null,
                name: "שניצל דק טרי פרימיום קג",
                line_total: 3,
              },
            ],
          },
        ],
      });
      const sourceManifestPath = writeJson(tempRoot, "sources.json", {
        entries: [
          {
            filename: "receipt-001-shufersal-redacted.jpg",
            retailer: "Shufersal Online",
            external_store_id: "179",
            store_ref: "store_shufersal_express_ramat_gan_haraa_152",
          },
        ],
      });
      writeText(tempRoot, "receipt-001-shufersal-redacted.jpg", "fake-image-1");

      const result = runCli([
        "--corpus",
        corpusPath,
        "--receipts-dir",
        tempRoot,
        "--source-manifest",
        sourceManifestPath,
      ]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(report).toMatchObject({
        counts: {
          contexts_emitted: 1,
          contexts_with_store_ref: 1,
          no_code_rows_with_store_context: 1,
          private_or_non_global_rows_with_store_context: 1,
        },
      });
      expect(report.contexts).toEqual([
        expect.objectContaining({
          chain_code: "7290027600007",
          chain_key: "shufersal",
          context_source: "explicit_manifest_store",
          external_store_id: "179",
          receipt_id: "ignored_local_receipt_001",
          source_context_status: "receipt_source_manifest_store_context_not_product_evidence",
          store_ref: "store_shufersal_express_ramat_gan_haraa_152",
          store_context_match_method: "explicit_manifest_store",
        }),
      ]);
      expect(JSON.stringify(report)).not.toContain("receipt-001-shufersal-redacted.jpg");
    });

    it("derives selected-store context from sanitized OCR header text without leaking it", () => {
      const tempRoot = createTempRoot();
      const corpusPath = writeJson(tempRoot, "corpus.json", {
        artifact: "live_ocr_corpus_smoke",
        parsed_rows_included: true,
        scans: [
          {
            receipt_id: "ignored_local_receipt_001",
            ordinal: 1,
            sanitized_header_text: "רמי לוי שיווק השקמה סניף רמת החייל StoreID 55",
            parsedRows: [
              {
                row_id: "parsed_row_01",
                code: "2118195",
                code_shape: "other_numeric_shape",
                name: "ליפטון ילו לייבל100ש",
                line_total: 14.9,
              },
              {
                row_id: "parsed_row_02",
                code: null,
                code_shape: null,
                name: "שניצל דק טרי",
                line_total: 9.9,
              },
            ],
          },
        ],
      });
      const sourceManifestPath = writeJson(tempRoot, "sources.json", {
        entries: [
          {
            filename: "receipt-001-unknown-redacted.jpg",
            retailer: "Unknown public receipt",
          },
        ],
      });
      writeText(tempRoot, "receipt-001-unknown-redacted.jpg", "fake-image-1");

      const result = runCli([
        "--corpus",
        corpusPath,
        "--receipts-dir",
        tempRoot,
        "--source-manifest",
        sourceManifestPath,
      ]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(report).toMatchObject({
        counts: {
          contexts_emitted: 1,
          contexts_from_ocr_header: 1,
          contexts_with_store_ref: 1,
          no_code_rows_with_store_context: 1,
          private_or_non_global_rows_with_store_context: 1,
        },
      });
      expect(report.contexts).toEqual([
        expect.objectContaining({
          chain_code: "7290058140886",
          chain_key: "rami_levy",
          context_source: "sanitized_ocr_header",
          external_store_id: "055",
          receipt_id: "ignored_local_receipt_001",
          source_context_status: "ocr_header_store_context_not_product_evidence",
          store_ref: "store_rami_levy_ramat_hahayal_dvora_127",
          store_context_match_method: "selected_store_id",
        }),
      ]);
      expect(JSON.stringify(report)).not.toContain("StoreID 55");
      expect(JSON.stringify(report)).not.toContain("receipt-001-unknown-redacted.jpg");
    });

    it("derives selected-store context from fixed sanitized OCR header hint tokens", () => {
      const tempRoot = createTempRoot();
      const corpusPath = writeJson(tempRoot, "corpus.json", {
        artifact: "live_ocr_corpus_smoke",
        parsed_rows_included: true,
        scans: [
          {
            receipt_id: "ignored_local_receipt_001",
            ordinal: 1,
            sanitized_header_text: "rami_levy selected_store_id 055",
            parsedRows: [
              {
                row_id: "parsed_row_01",
                code: "2118195",
                code_shape: "other_numeric_shape",
                name: "ליפטון ילו לייבל100ש",
                line_total: 14.9,
              },
            ],
          },
        ],
      });
      const sourceManifestPath = writeJson(tempRoot, "sources.json", {
        entries: [
          {
            filename: "receipt-001-unknown-redacted.jpg",
            retailer: "Unknown public receipt",
          },
        ],
      });
      writeText(tempRoot, "receipt-001-unknown-redacted.jpg", "fake-image-1");

      const result = runCli([
        "--corpus",
        corpusPath,
        "--receipts-dir",
        tempRoot,
        "--source-manifest",
        sourceManifestPath,
      ]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(report.contexts).toEqual([
        expect.objectContaining({
          chain_key: "rami_levy",
          context_source: "sanitized_ocr_header",
          external_store_id: "055",
          source_context_status: "ocr_header_store_context_not_product_evidence",
          store_ref: "store_rami_levy_ramat_hahayal_dvora_127",
          store_context_match_method: "selected_store_id",
        }),
      ]);
      expect(JSON.stringify(report)).not.toContain("רמת החייל");
    });

    it("derives selected-store context from sanitized manifest header text", () => {
      const tempRoot = createTempRoot();
      const corpusPath = writeJson(tempRoot, "corpus.json", {
        artifact: "live_ocr_corpus_smoke",
        parsed_rows_included: true,
        scans: [
          {
            receipt_id: "ignored_local_receipt_001",
            ordinal: 1,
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
      const sourceManifestPath = writeJson(tempRoot, "sources.json", {
        entries: [
          {
            filename: "receipt-001-shufersal-redacted.jpg",
            retailer: "Shufersal",
            sanitized_header_text: "שופרסל שלי הרואה 152",
          },
        ],
      });
      writeText(tempRoot, "receipt-001-shufersal-redacted.jpg", "fake-image-1");

      const result = runCli([
        "--corpus",
        corpusPath,
        "--receipts-dir",
        tempRoot,
        "--source-manifest",
        sourceManifestPath,
      ]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(report).toMatchObject({
        counts: {
          contexts_emitted: 1,
          contexts_from_source_manifest: 1,
          contexts_with_store_ref: 1,
        },
      });
      expect(report.contexts[0]).toMatchObject({
        chain_code: "7290027600007",
        chain_key: "shufersal",
        context_source: "sanitized_manifest_header",
        external_store_id: "179",
        source_context_status: "receipt_source_manifest_store_context_not_product_evidence",
        store_ref: "store_shufersal_express_ramat_gan_haraa_152",
        store_context_match_method: "selected_store_address_phrase",
      });
      expect(JSON.stringify(report)).not.toContain("הרואה 152");
    });

    it("ignores raw-looking header fields without sanitized provenance", () => {
      const tempRoot = createTempRoot();
      const corpusPath = writeJson(tempRoot, "corpus.json", {
        artifact: "live_ocr_corpus_smoke",
        parsed_rows_included: true,
        scans: [
          {
            receipt_id: "ignored_local_receipt_001",
            ordinal: 1,
            ocr_header_text: "רמי לוי שיווק השקמה סניף רמת החייל StoreID 55",
            parsedRows: [
              {
                row_id: "parsed_row_01",
                code: "2118195",
                code_shape: "other_numeric_shape",
                name: "ליפטון ילו לייבל100ש",
                line_total: 14.9,
              },
            ],
          },
        ],
      });
      const sourceManifestPath = writeJson(tempRoot, "sources.json", {
        entries: [
          {
            filename: "receipt-001-unknown-redacted.jpg",
            retailer: "Unknown public receipt",
          },
        ],
      });
      writeText(tempRoot, "receipt-001-unknown-redacted.jpg", "fake-image-1");

      const result = runCli([
        "--corpus",
        corpusPath,
        "--receipts-dir",
        tempRoot,
        "--source-manifest",
        sourceManifestPath,
      ]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(report).toMatchObject({
        contexts: [],
        counts: {
          contexts_emitted: 0,
          contexts_from_ocr_header: 0,
          unsupported_chain_receipts: 1,
        },
      });
      expect(JSON.stringify(report)).not.toContain("StoreID 55");
    });

    it("does not infer a supported chain from filename when manifest identifies an unsupported retailer", () => {
      const tempRoot = createTempRoot();
      const corpusPath = writeJson(tempRoot, "corpus.json", {
        artifact: "live_ocr_corpus_smoke",
        parsed_rows_included: true,
        scans: [
          {
            receipt_id: "ignored_local_receipt_001",
            ordinal: 1,
            parsedRows: [
              {
                row_id: "parsed_row_01",
                code: "1234567",
                code_shape: "other_numeric_shape",
                name: "בדיקת רשת אחרת",
                line_total: 12.3,
              },
            ],
          },
        ],
      });
      const sourceManifestPath = writeJson(tempRoot, "sources.json", {
        entries: [
          {
            filename: "receipt-001-rami-levy-redacted.jpg",
            retailer: "Hazi Hinam",
            sanitized_header_text: "חצי חינם",
          },
        ],
      });
      writeText(tempRoot, "receipt-001-rami-levy-redacted.jpg", "fake-image-1");

      const result = runCli([
        "--corpus",
        corpusPath,
        "--receipts-dir",
        tempRoot,
        "--source-manifest",
        sourceManifestPath,
      ]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(report).toMatchObject({
        contexts: [],
        counts: {
          contexts_emitted: 0,
          private_or_non_global_rows: 1,
          private_or_non_global_rows_with_context: 0,
          unsupported_chain_receipts: 1,
        },
      });
      expect(JSON.stringify(report)).not.toContain("receipt-001-rami-levy-redacted.jpg");
      expect(JSON.stringify(report)).not.toContain("חצי חינם");
    });

    it("fails closed when sanitized header and manifest sources disagree on chain", () => {
      const tempRoot = createTempRoot();
      const corpusPath = writeJson(tempRoot, "corpus.json", {
        artifact: "live_ocr_corpus_smoke",
        parsed_rows_included: true,
        scans: [
          {
            receipt_id: "ignored_local_receipt_001",
            ordinal: 1,
            sanitized_header_text: "רמי לוי שיווק השקמה סניף רמת החייל StoreID 55",
            parsedRows: [
              {
                row_id: "parsed_row_01",
                code: "2118195",
                code_shape: "other_numeric_shape",
                name: "ליפטון ילו לייבל100ש",
                line_total: 14.9,
              },
            ],
          },
        ],
      });
      const sourceManifestPath = writeJson(tempRoot, "sources.json", {
        entries: [
          {
            filename: "receipt-001-shufersal-redacted.jpg",
            retailer: "Shufersal",
            sanitized_header_text: "שופרסל שלי הרואה 152",
          },
        ],
      });
      writeText(tempRoot, "receipt-001-shufersal-redacted.jpg", "fake-image-1");

      const result = runCli([
        "--corpus",
        corpusPath,
        "--receipts-dir",
        tempRoot,
        "--source-manifest",
        sourceManifestPath,
      ]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(report).toMatchObject({
        contexts: [],
        counts: {
          contexts_emitted: 0,
          contexts_from_ocr_header: 0,
          contexts_from_source_manifest: 0,
          unsupported_chain_receipts: 1,
        },
      });
      expect(JSON.stringify(report)).not.toContain("StoreID 55");
      expect(JSON.stringify(report)).not.toContain("הרואה 152");
    });

    it("fails closed when sanitized header and manifest sources disagree on same-chain store", () => {
      const tempRoot = createTempRoot();
      const corpusPath = writeJson(tempRoot, "corpus.json", {
        artifact: "live_ocr_corpus_smoke",
        parsed_rows_included: true,
        scans: [
          {
            receipt_id: "ignored_local_receipt_001",
            ordinal: 1,
            sanitized_header_text: "רמי לוי שיווק השקמה סניף רמת החייל StoreID 55",
            parsedRows: [
              {
                row_id: "parsed_row_01",
                code: "2118195",
                code_shape: "other_numeric_shape",
                name: "ליפטון ילו לייבל100ש",
                line_total: 14.9,
              },
            ],
          },
        ],
      });
      const sourceManifestPath = writeJson(tempRoot, "sources.json", {
        entries: [
          {
            chain_key: "rami_levy",
            external_store_id: "999",
            filename: "receipt-001-rami-levy-redacted.jpg",
            retailer: "Rami Levy",
            store_ref: "store_rami_levy_unknown_999",
          },
        ],
      });
      writeText(tempRoot, "receipt-001-rami-levy-redacted.jpg", "fake-image-1");

      const result = runCli([
        "--corpus",
        corpusPath,
        "--receipts-dir",
        tempRoot,
        "--source-manifest",
        sourceManifestPath,
      ]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(report).toMatchObject({
        contexts: [],
        counts: {
          contexts_emitted: 0,
          contexts_from_ocr_header: 0,
          contexts_from_source_manifest: 0,
          unsupported_chain_receipts: 1,
        },
      });
      expect(JSON.stringify(report)).not.toContain("StoreID 55");
      expect(JSON.stringify(report)).not.toContain("store_rami_levy_unknown_999");
    });

    it("fails closed when the corpus does not include parsed rows", () => {
      const tempRoot = createTempRoot();
      const corpusPath = writeJson(tempRoot, "corpus.json", {
        artifact: "live_ocr_corpus_smoke",
        parsed_rows_included: false,
        scans: [],
      });
      const sourceManifestPath = writeJson(tempRoot, "sources.json", { entries: [] });

      const result = runCli([
        "--corpus",
        corpusPath,
        "--source-manifest",
        sourceManifestPath,
      ]);

      expect(result.status).not.toBe(0);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain("Corpus input must be generated with parsed rows included");
    });
  },
);

function createTempRoot() {
  const tempRoot = mkdtempSync(path.join(tmpdir(), "meital-receipt-context-"));
  tempRoots.push(tempRoot);
  return tempRoot;
}

function writeJson(tempRoot: string, fileName: string, value: unknown) {
  const filePath = path.join(tempRoot, fileName);
  writeFileSync(filePath, JSON.stringify(value), "utf8");
  return filePath;
}

function writeText(tempRoot: string, fileName: string, value: string) {
  const filePath = path.join(tempRoot, fileName);
  writeFileSync(filePath, value, "utf8");
  return filePath;
}
