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
          external_store_id: null,
          receipt_id: "ignored_local_receipt_001",
          source_context_status: "receipt_source_manifest_chain_only_not_store_evidence",
          store_ref: null,
        }),
        expect.objectContaining({
          chain_code: "7290058140886",
          chain_key: "rami_levy",
          external_store_id: null,
          receipt_id: "ignored_local_receipt_002",
          source_context_status: "receipt_source_manifest_chain_only_not_store_evidence",
          store_ref: null,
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
          external_store_id: "179",
          receipt_id: "ignored_local_receipt_001",
          source_context_status: "receipt_source_manifest_store_context_not_product_evidence",
          store_ref: "store_shufersal_express_ramat_gan_haraa_152",
        }),
      ]);
      expect(JSON.stringify(report)).not.toContain("receipt-001-shufersal-redacted.jpg");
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
