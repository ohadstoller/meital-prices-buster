import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import {
  createReportCliRunner,
  REPORT_CLI_TEST_TIMEOUT_MS,
} from "../../../../test-utils/report-cli";

const runCli = createReportCliRunner(
  "scripts/product-identity/selected-store-receipt-context-collection-report.ts",
);
const tempRoots: string[] = [];

afterEach(() => {
  for (const tempRoot of tempRoots.splice(0)) {
    rmSync(tempRoot, { force: true, recursive: true });
  }
});

describe(
  "selected-store receipt context collection report CLI",
  { timeout: REPORT_CLI_TEST_TIMEOUT_MS },
  () => {
    it("lists supported-chain manifest rows that still need selected-store context", () => {
      const tempRoot = createTempRoot();
      const sourceManifestPath = writeJson(tempRoot, "sources.json", {
        entries: [
          manifestEntry({
            filename: "receipt-001-shufersal-redacted.jpg",
            retailer: "Shufersal Online",
            sourcePageUrl: "https://example.test/private-ish-source",
          }),
          manifestEntry({
            filename: "receipt-002-rami-levy-redacted.jpg",
            retailer: "Rami Levy",
          }),
          manifestEntry({
            filename: "receipt-003-victory-redacted.jpg",
            retailer: "Victory",
          }),
        ],
      });

      const result = runCli([
        "--source-manifest",
        sourceManifestPath,
        "--format=json",
      ]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(result.stderr).toBe("");
      expect(report).toMatchObject({
        artifact: "selected_store_receipt_context_collection_report",
        status: "blocked_selected_store_context_missing",
        counts: {
          entries_total: 3,
          selected_store_context_ready_entries: 0,
          supported_chain_entries: 2,
          supported_chain_entries_missing_selected_store_context: 2,
          unsupported_chain_entries: 1,
        },
        capability_flags: {
          mayActivateAliases: false,
          mayClaimArbitraryHebrewReceiptSupport: false,
          mayEnableFuzzyMatching: false,
          mayEnableRuntimeCandidateMatching: false,
          mayPromoteLiveProof: false,
          mayUseAsProductTruth: false,
          mayWriteDb: false,
          mayWriteManifest: false,
        },
      });
      expect(report.collection_rows).toEqual([
        expect.objectContaining({
          chain_key: "shufersal",
          current_context_status: "chain_only_missing_selected_store",
          entry_ref: "manifest_entry_001",
          evidence_role: "receipt_source_context_only_not_product_truth",
          safe_next_action: "collect_sanitized_selected_store_context",
          selected_store_target: expect.objectContaining({
            external_store_id: "179",
            store_ref: "store_shufersal_express_ramat_gan_haraa_152",
          }),
        }),
        expect.objectContaining({
          chain_key: "rami_levy",
          current_context_status: "chain_only_missing_selected_store",
          entry_ref: "manifest_entry_002",
          safe_next_action: "collect_sanitized_selected_store_context",
          selected_store_target: expect.objectContaining({
            external_store_id: "055",
            store_ref: "store_rami_levy_ramat_hahayal_dvora_127",
          }),
        }),
      ]);
      const serialized = JSON.stringify(report);
      expect(serialized).not.toContain("receipt-001-shufersal-redacted.jpg");
      expect(serialized).not.toContain("example.test");
    });

    it("marks selected-store manifest rows ready without enabling matching", () => {
      const tempRoot = createTempRoot();
      const sourceManifestPath = writeJson(tempRoot, "sources.json", {
        entries: [
          manifestEntry({
            externalStoreId: "179",
            filename: "receipt-001-shufersal-redacted.jpg",
            retailer: "Shufersal Online",
            storeRef: "store_shufersal_express_ramat_gan_haraa_152",
          }),
          manifestEntry({
            filename: "receipt-002-rami-levy-redacted.jpg",
            retailer: "Rami Levy",
            sanitizedHeaderText: "רמי לוי שיווק השקמה סניף רמת החייל StoreID 55",
          }),
        ],
      });

      const result = runCli([
        "--source-manifest",
        sourceManifestPath,
        "--format=json",
      ]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(report).toMatchObject({
        status: "ready_to_rerun_source_context_overlay",
        counts: {
          selected_store_context_ready_entries: 2,
          supported_chain_entries_missing_selected_store_context: 0,
        },
        collection_rows: [],
        ready_rows: [
          expect.objectContaining({
            chain_key: "shufersal",
            context_source: "explicit_manifest_store",
            entry_ref: "manifest_entry_001",
          }),
          expect.objectContaining({
            chain_key: "rami_levy",
            context_source: "sanitized_manifest_header",
            entry_ref: "manifest_entry_002",
          }),
        ],
      });
      expect(report.capability_flags.mayEnableRuntimeCandidateMatching).toBe(false);
      expect(report.capability_flags.mayWriteManifest).toBe(false);
      expect(JSON.stringify(report)).not.toContain("רמת החייל");
    });

    it("blocks invalid or non-selected store fields instead of accepting them", () => {
      const tempRoot = createTempRoot();
      const sourceManifestPath = writeJson(tempRoot, "sources.json", {
        entries: [
          manifestEntry({
            externalStoreId: "999",
            filename: "receipt-001-shufersal-redacted.jpg",
            retailer: "Shufersal Online",
            storeRef: "store_shufersal_unknown_999",
          }),
        ],
      });

      const result = runCli([
        "--source-manifest",
        sourceManifestPath,
        "--format=json",
      ]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(report).toMatchObject({
        status: "blocked_invalid_selected_store_context",
        counts: {
          invalid_or_non_selected_store_context_entries: 1,
          selected_store_context_ready_entries: 0,
        },
        collection_rows: [
          expect.objectContaining({
            current_context_status: "invalid_or_non_selected_store_context",
            safe_next_action: "correct_or_remove_invalid_store_context",
          }),
        ],
      });
      expect(report.blockers).toContain(
        "invalid_or_non_selected_store_context_must_be_corrected",
      );
    });

    it("does not accept selected external_store_id without matching store_ref", () => {
      const tempRoot = createTempRoot();
      const sourceManifestPath = writeJson(tempRoot, "sources.json", {
        entries: [
          manifestEntry({
            externalStoreId: "179",
            filename: "receipt-001-shufersal-redacted.jpg",
            retailer: "Shufersal Online",
          }),
        ],
      });

      const result = runCli([
        "--source-manifest",
        sourceManifestPath,
        "--format=json",
      ]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(report).toMatchObject({
        status: "blocked_invalid_selected_store_context",
        counts: {
          invalid_or_non_selected_store_context_entries: 1,
          selected_store_context_ready_entries: 0,
        },
        collection_rows: [
          expect.objectContaining({
            current_context_status: "invalid_or_non_selected_store_context",
            safe_next_action: "correct_or_remove_invalid_store_context",
          }),
        ],
        ready_rows: [],
      });
    });

    it("does not accept selected store_ref without matching external_store_id", () => {
      const tempRoot = createTempRoot();
      const sourceManifestPath = writeJson(tempRoot, "sources.json", {
        entries: [
          manifestEntry({
            filename: "receipt-001-rami-levy-redacted.jpg",
            retailer: "Rami Levy",
            storeRef: "store_rami_levy_ramat_hahayal_dvora_127",
          }),
        ],
      });

      const result = runCli([
        "--source-manifest",
        sourceManifestPath,
        "--format=json",
      ]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(report).toMatchObject({
        status: "blocked_invalid_selected_store_context",
        counts: {
          invalid_or_non_selected_store_context_entries: 1,
          selected_store_context_ready_entries: 0,
        },
        collection_rows: [
          expect.objectContaining({
            current_context_status: "invalid_or_non_selected_store_context",
            safe_next_action: "correct_or_remove_invalid_store_context",
          }),
        ],
        ready_rows: [],
      });
    });

    it("allows sanitized header text to prove selected-store context when manifest store fields are absent", () => {
      const tempRoot = createTempRoot();
      const sourceManifestPath = writeJson(tempRoot, "sources.json", {
        entries: [
          manifestEntry({
            filename: "receipt-001-rami-levy-redacted.jpg",
            retailer: "Rami Levy",
            sanitizedHeaderText: "רמי לוי שיווק השקמה סניף רמת החייל StoreID 55",
          }),
        ],
      });

      const result = runCli([
        "--source-manifest",
        sourceManifestPath,
        "--format=json",
      ]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(report).toMatchObject({
        status: "ready_to_rerun_source_context_overlay",
        counts: {
          selected_store_context_ready_entries: 1,
          supported_chain_entries_missing_selected_store_context: 0,
        },
        ready_rows: [
          expect.objectContaining({
            chain_key: "rami_levy",
            context_source: "sanitized_manifest_header",
          }),
        ],
      });
      expect(JSON.stringify(report)).not.toContain("רמת החייל");
    });

    it("fails closed when the manifest shape is unsupported", () => {
      const tempRoot = createTempRoot();
      const sourceManifestPath = writeJson(tempRoot, "sources.json", {
        rows: [],
      });

      const result = runCli([
        "--source-manifest",
        sourceManifestPath,
      ]);

      expect(result.status).not.toBe(0);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain("Receipt source manifest must include entries[]");
    });
  },
);

function createTempRoot() {
  const tempRoot = mkdtempSync(path.join(tmpdir(), "meital-selected-store-context-"));
  tempRoots.push(tempRoot);
  return tempRoot;
}

function writeJson(tempRoot: string, fileName: string, value: unknown) {
  const filePath = path.join(tempRoot, fileName);
  writeFileSync(filePath, JSON.stringify(value), "utf8");
  return filePath;
}

function manifestEntry({
  externalStoreId,
  filename,
  retailer,
  sanitizedHeaderText,
  sourcePageUrl,
  storeRef,
}: {
  externalStoreId?: string;
  filename: string;
  retailer: string;
  sanitizedHeaderText?: string;
  sourcePageUrl?: string;
  storeRef?: string;
}) {
  return {
    external_store_id: externalStoreId,
    filename,
    retailer,
    sanitized_header_text: sanitizedHeaderText,
    source_page_url: sourcePageUrl,
    source_type: "public online receipt image",
    store_ref: storeRef,
  };
}
