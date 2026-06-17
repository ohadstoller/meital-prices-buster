import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import {
  createReportCliRunner,
  REPORT_CLI_TEST_TIMEOUT_MS,
} from "../../../../test-utils/report-cli";

const runCli = createReportCliRunner(
  "scripts/product-identity/offline-alias-candidate-report.ts",
);
const tempRoots: string[] = [];

afterEach(() => {
  for (const tempRoot of tempRoots.splice(0)) {
    rmSync(tempRoot, { force: true, recursive: true });
  }
});

describe(
  "offline alias candidate report CLI",
  { timeout: REPORT_CLI_TEST_TIMEOUT_MS },
  () => {
    it("scores parsed receipt rows as review-only alias candidates", () => {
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
            canonical_key: "cp_tnuva_milk_3pct_1l",
            canonical_name: "חלב תנובה 3% 1 ליטר",
            normalized_name: "חלב תנובה 3% 1 ליטר",
            category: "dairy_chilled",
            brand: "תנובה",
            manufacturer_name: "תנובה",
            quantity_value: 1,
            quantity_unit: "ליטר",
            pack_count: null,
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
            pack_count: null,
            shared_global_barcode: "7290000090901",
            source_row_refs: [],
            seed_readiness: "fixture_only_not_import_ready",
          },
        ],
      });

      const result = runCli([
        "--coverage",
        coveragePath,
        "--fixture",
        fixturePath,
        "--max-candidates-per-row",
        "2",
      ]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(result.stderr).toBe("");
      expect(report).toMatchObject({
        artifact: "offline_alias_candidate_report",
        status: "blocked_review_only_offline_alias_candidates",
        input_counts: {
          parsed_rows: 1,
          parsed_rows_with_names: 1,
          canonical_products: 2,
          candidate_pairs_scored: 2,
        },
        rows_with_review_candidates: 1,
        rows_with_strong_review_candidates: 0,
        capability_flags: {
          mayAutoAcceptAliases: false,
          mayActivateAliases: false,
          mayMatchRuntime: false,
          mayEnableFuzzyMatching: false,
          mayWriteDb: false,
          mayPromoteGoldSet: false,
          mayPromoteLiveProof: false,
        },
      });
      expect(report.row_candidates[0].top_candidates[0]).toMatchObject({
        canonical_key: "cp_tnuva_milk_3pct_1l",
        score_band: "review_candidate",
        may_auto_accept: false,
        may_activate_alias: false,
        may_match_runtime: false,
      });
    });

    it("fails closed without parsed receipt rows in the OCR coverage artifact", () => {
      const tempRoot = createTempRoot();
      const coveragePath = writeJson(tempRoot, "coverage.json", {
        parsed_rows_included: false,
        scans: [],
      });
      const fixturePath = writeJson(tempRoot, "fixture.json", {
        canonical_products: [],
      });

      const result = runCli(["--coverage", coveragePath, "--fixture", fixturePath]);

      expect(result.status).not.toBe(0);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain("--include-parsed-rows");
    });
  },
);

function createTempRoot() {
  const tempRoot = mkdtempSync(path.join(tmpdir(), "meital-alias-report-"));
  tempRoots.push(tempRoot);
  return tempRoot;
}

function writeJson(tempRoot: string, fileName: string, value: unknown) {
  const filePath = path.join(tempRoot, fileName);
  writeFileSync(filePath, JSON.stringify(value), "utf8");
  return filePath;
}
