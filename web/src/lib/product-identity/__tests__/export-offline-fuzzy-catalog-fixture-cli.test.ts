import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import {
  createReportCliRunner,
  REPORT_CLI_TEST_TIMEOUT_MS,
} from "../../../../test-utils/report-cli";

const runCli = createReportCliRunner(
  "scripts/product-identity/export-offline-fuzzy-catalog-fixture.mjs",
);
const tempRoots: string[] = [];

afterEach(() => {
  for (const tempRoot of tempRoots.splice(0)) {
    rmSync(tempRoot, { force: true, recursive: true });
  }
});

describe(
  "offline fuzzy catalog fixture export CLI",
  { timeout: REPORT_CLI_TEST_TIMEOUT_MS },
  () => {
    it("exports a dry-run selected-store import report as a read-only fuzzy fixture", () => {
      const tempRoot = createTempRoot();
      const importReportPath = writeJson(tempRoot, "import-report.json", {
        artifactKind: "selected_store_catalog_search_import_report",
        inputRefs: {
          input_ref: ".omx/tmp/selected-store-official-catalog-staging-full.json",
          input_sha256: "abc123",
        },
        capabilityFlags: {
          canonicalProductsWritten: false,
        },
        acceptedCandidates: [
          {
            canonical_key: "catalog:8410376037883",
            canonical_name: "עוגיות שוקולד ציפס",
            normalized_name: "עוגיות שוקולד ציפס",
            manufacturer_name: "fixture manufacturer",
            quantity_value: "180",
            quantity_unit: "גרמים",
            source_rows: [
              {
                barcode_kind: "global_ean13",
                chain_code: "7290058140886",
                chain_key: "rami_levy",
                item_price: "11.9",
                manufacturer_name: "fixture manufacturer",
                normalized_source_item_name: "עוגיות שוקולד ציפס",
                price_update_date: "2026-06-18",
                quantity_unit: "גרמים",
                quantity_value: "180",
                source_file: "fixture.gz",
                source_item_code: "8410376037883",
                source_item_name: "עוגיות שוקולד ציפס",
                source_row_ref: "rami_levy:055:8410376037883",
                store_code: "055",
                store_ref: "rami_levy:055",
                unit_of_measure: "100 גרם",
                snapshot_date: "2026-06-18",
              },
              {
                barcode_kind: "chain_private",
                chain_code: "7290058140886",
                chain_key: "rami_levy",
                item_price: "10.7",
                normalized_source_item_name: "פסק זמן",
                source_item_code: "3834413",
                source_item_name: "פסק זמן",
                source_row_ref: "rami_levy:055:3834413",
                store_code: "055",
              },
            ],
          },
        ],
      });

      const result = runCli(["--import-report", importReportPath]);
      const fixture = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(result.stderr).toBe("");
      expect(fixture).toMatchObject({
        artifact: "offline_fuzzy_imported_catalog_fixture",
        artifact_version: "1.0",
        input_refs: {
          import_report_input_ref:
            ".omx/tmp/selected-store-official-catalog-staging-full.json",
          import_report_input_sha256: "abc123",
        },
        counts: {
          canonical_products: 1,
          source_rows: 2,
          current_prices: 2,
          global_barcode_aliases: 1,
        },
        capability_flags: {
          mayActivateAliases: false,
          mayEnableFuzzyMatching: false,
          mayMatchRuntime: false,
          mayPromoteLiveProof: false,
          mayWriteDb: false,
        },
      });
      expect(fixture.canonical_products[0]).toMatchObject({
        canonical_key: "catalog:8410376037883",
        quantity_value: 180,
        quantity_unit: "גרם",
        barcode_aliases: ["8410376037883"],
      });
      expect(fixture.canonical_products[0].source_rows[0]).toMatchObject({
        source_product_id: "rami_levy:055:8410376037883",
        source_item_code: "8410376037883",
        quantity_unit: "גרם",
      });
      expect(fixture.canonical_products[0].source_rows[1].barcode_kind).toBe(
        "chain_private",
      );
    });

    it("rejects DB-write import artifacts", () => {
      const tempRoot = createTempRoot();
      const importReportPath = writeJson(tempRoot, "import-report.json", {
        artifactKind: "selected_store_catalog_search_import_report",
        capabilityFlags: {
          canonicalProductsWritten: true,
        },
        acceptedCandidates: [],
      });

      const result = runCli(["--import-report", importReportPath]);

      expect(result.status).not.toBe(0);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain("Expected a dry-run/fixture import report");
    });

    it("rejects compact reports that omit accepted candidate detail", () => {
      const tempRoot = createTempRoot();
      const importReportPath = writeJson(tempRoot, "import-report.json", {
        artifactKind: "selected_store_catalog_search_import_report",
        capabilityFlags: {
          canonicalProductsWritten: false,
        },
      });

      const result = runCli(["--import-report", importReportPath]);

      expect(result.status).not.toBe(0);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain("generated with --report-detail full");
    });
  },
);

function createTempRoot() {
  const tempRoot = mkdtempSync(path.join(tmpdir(), "meital-fuzzy-fixture-export-"));
  tempRoots.push(tempRoot);
  return tempRoot;
}

function writeJson(tempRoot: string, fileName: string, value: unknown) {
  const filePath = path.join(tempRoot, fileName);
  writeFileSync(filePath, JSON.stringify(value), "utf8");
  return filePath;
}
