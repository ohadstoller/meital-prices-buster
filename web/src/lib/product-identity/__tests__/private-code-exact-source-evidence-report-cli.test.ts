import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import {
  createReportCliRunner,
  REPORT_CLI_TEST_TIMEOUT_MS,
} from "../../../../test-utils/report-cli";

const runCli = createReportCliRunner(
  "scripts/product-identity/private-code-exact-source-evidence-report.ts",
);
const tempRoots: string[] = [];

afterEach(() => {
  for (const tempRoot of tempRoots.splice(0)) {
    rmSync(tempRoot, { force: true, recursive: true });
  }
});

describe(
  "private-code exact source evidence report CLI",
  { timeout: REPORT_CLI_TEST_TIMEOUT_MS },
  () => {
    it("surfaces exact same-chain private source-code evidence as review-only", () => {
      const tempRoot = createTempRoot();
      const coveragePath = writeJson(
        tempRoot,
        "private-code-coverage.json",
        privateCodeCoverage({
          code: "1234567",
          chainKey: "shufersal",
          chainCode: "7290027600007",
        }),
      );
      const catalogPath = writeJson(tempRoot, "catalog.json", {
        capability_flags: failClosedCatalogFlags(),
        canonical_products: [
          catalogProduct({
            canonicalProductId: "101",
            canonicalName: "שעועית לבנה 1 קג",
            chainKey: "shufersal",
            chainCode: "7290027600007",
            sourceItemCode: "1234567",
            sourceProductId: "201",
          }),
        ],
      });

      const result = runCli([
        "--private-code-coverage",
        coveragePath,
        "--catalog-fixture",
        catalogPath,
      ]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(result.stderr).toBe("");
      expect(report).toMatchObject({
        artifact: "private_code_exact_source_evidence_report",
        status: "review_only_exact_chain_private_source_candidates_present",
        counts: {
          private_code_rows: 1,
          rows_with_chain_context: 1,
          rows_with_exact_same_chain_source_code: 1,
          rows_with_exact_same_chain_current_price: 1,
          review_only_exact_chain_private_source_candidates: 1,
        },
        capability_flags: {
          mayActivateAliases: false,
          mayClaimArbitraryHebrewReceiptSupport: false,
          mayEnableExactPrivateSourceCodeRuntimeMatching: false,
          mayEnableFuzzyMatching: false,
          mayPromoteLiveProof: false,
          mayWriteDb: false,
        },
      });
      expect(report.rows[0]).toMatchObject({
        decision: {
          status: "review_only_exact_chain_private_source_candidate",
          next_action: "separate_exact_private_source_runtime_gate_required",
        },
        exact_source_evidence: {
          matching_chain_source_rows: [
            {
              canonical_product_id: "101",
              chain_key: "shufersal",
              source_item_code: "1234567",
              source_product_id: "201",
            },
          ],
          matching_chain_current_prices: [
            {
              price: 9.9,
              source_product_id: "201",
            },
          ],
        },
      });
    });

    it("blocks exact private codes that only exist outside the detected receipt chain", () => {
      const tempRoot = createTempRoot();
      const coveragePath = writeJson(
        tempRoot,
        "private-code-coverage.json",
        privateCodeCoverage({
          code: "1234567",
          chainKey: "shufersal",
          chainCode: "7290027600007",
        }),
      );
      const catalogPath = writeJson(tempRoot, "catalog.json", {
        capability_flags: failClosedCatalogFlags(),
        canonical_products: [
          catalogProduct({
            canonicalProductId: "201",
            canonicalName: "תירוש של סגל 1 ליטר",
            chainKey: "rami_levy",
            chainCode: "7290058140886",
            sourceItemCode: "1234567",
            sourceProductId: "301",
          }),
        ],
      });

      const result = runCli([
        "--private-code-coverage",
        coveragePath,
        "--catalog-fixture",
        catalogPath,
      ]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(report).toMatchObject({
        status: "blocked_no_exact_chain_private_source_candidates",
        counts: {
          rows_with_exact_other_chain_only: 1,
          rows_with_exact_same_chain_source_code: 0,
          review_only_exact_chain_private_source_candidates: 0,
        },
      });
      expect(report.rows[0].decision).toMatchObject({
        status: "blocked_exact_private_source_code_other_chain_only",
        next_action: "keep_unmatched_or_filtered",
      });
    });

    it("blocks exact private codes that map to multiple canonical products in the same chain", () => {
      const tempRoot = createTempRoot();
      const coveragePath = writeJson(
        tempRoot,
        "private-code-coverage.json",
        privateCodeCoverage({
          code: "1234567",
          chainKey: "shufersal",
          chainCode: "7290027600007",
        }),
      );
      const catalogPath = writeJson(tempRoot, "catalog.json", {
        capability_flags: failClosedCatalogFlags(),
        canonical_products: [
          catalogProduct({
            canonicalProductId: "101",
            canonicalName: "שעועית לבנה 1 קג",
            chainKey: "shufersal",
            chainCode: "7290027600007",
            sourceItemCode: "1234567",
            sourceProductId: "201",
          }),
          catalogProduct({
            canonicalProductId: "102",
            canonicalName: "פול ירוק 1 קג",
            chainKey: "shufersal",
            chainCode: "7290027600007",
            sourceItemCode: "1234567",
            sourceProductId: "202",
          }),
        ],
      });

      const result = runCli([
        "--private-code-coverage",
        coveragePath,
        "--catalog-fixture",
        catalogPath,
      ]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(report).toMatchObject({
        status: "blocked_no_exact_chain_private_source_candidates",
        counts: {
          ambiguous_exact_same_chain_rows: 1,
          rows_with_exact_same_chain_source_code: 1,
          review_only_exact_chain_private_source_candidates: 0,
        },
      });
      expect(report.rows[0].decision).toMatchObject({
        status: "blocked_ambiguous_exact_private_source_code",
      });
      expect(report.blockers).toContain("ambiguous_exact_private_source_code_rows_blocked");
    });

    it("fails closed if an input advertises runtime or write capability", () => {
      const tempRoot = createTempRoot();
      const coveragePath = writeJson(tempRoot, "private-code-coverage.json", {
        ...privateCodeCoverage({
          code: "1234567",
          chainKey: "shufersal",
          chainCode: "7290027600007",
        }),
        capability_flags: {
          ...failClosedCoverageFlags(),
          mayWriteDb: true,
        },
      });
      const catalogPath = writeJson(tempRoot, "catalog.json", {
        capability_flags: failClosedCatalogFlags(),
        canonical_products: [],
      });

      const result = runCli([
        "--private-code-coverage",
        coveragePath,
        "--catalog-fixture",
        catalogPath,
      ]);

      expect(result.status).not.toBe(0);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain("mayWriteDb must be false");
    });
  },
);

function createTempRoot() {
  const tempRoot = mkdtempSync(path.join(tmpdir(), "meital-private-code-exact-"));
  tempRoots.push(tempRoot);
  return tempRoot;
}

function writeJson(tempRoot: string, fileName: string, value: unknown) {
  const filePath = path.join(tempRoot, fileName);
  writeFileSync(filePath, JSON.stringify(value), "utf8");
  return filePath;
}

function privateCodeCoverage({
  chainCode,
  chainKey,
  code,
}: {
  chainCode: string;
  chainKey: string;
  code: string;
}) {
  return {
    artifact: "private_code_runtime_candidate_coverage_report",
    capability_flags: failClosedCoverageFlags(),
    rows: [
      {
        parsed_name: "שעועית לבנה 1 קג",
        receipt_code: code,
        receipt_code_shape: "other_numeric_shape",
        receipt_id: "ignored_local_receipt_001",
        receipt_line_total: 18.9,
        receipt_quantity: 1,
        receipt_unit_price: 18.9,
        row_id: "parsed_row_01",
        source_context: {
          chain_context_available: true,
          receipt_chain_code: chainCode,
          receipt_chain_context_source: "receipt_source_manifest_chain_only_not_store_evidence",
          receipt_chain_key: chainKey,
          receipt_store_ref: null,
          store_context_available: false,
        },
      },
    ],
  };
}

function failClosedCoverageFlags() {
  return {
    mayActivateAliases: false,
    mayClaimArbitraryHebrewReceiptSupport: false,
    mayEnableFuzzyMatching: false,
    mayEnableRuntimeCandidateMatching: false,
    mayPromoteLiveProof: false,
    mayWriteDb: false,
  };
}

function failClosedCatalogFlags() {
  return {
    mayActivateAliases: false,
    mayEnableFuzzyMatching: false,
    mayMatchRuntime: false,
    mayPromoteLiveProof: false,
    mayWriteDb: false,
  };
}

function catalogProduct({
  canonicalName,
  canonicalProductId,
  chainCode,
  chainKey,
  sourceItemCode,
  sourceProductId,
}: {
  canonicalName: string;
  canonicalProductId: string;
  chainCode: string;
  chainKey: string;
  sourceItemCode: string;
  sourceProductId: string;
}) {
  return {
    canonical_product_id: canonicalProductId,
    canonical_key: `cp_${canonicalProductId}`,
    canonical_name: canonicalName,
    source_rows: [
      {
        barcode_kind: "chain_private",
        chain_code: chainCode,
        chain_key: chainKey,
        external_store_id: "179",
        item_price: 9.9,
        price_update_date: "2026-06-20",
        source_file: "PriceFull7290027600007-179-202606200000.gz",
        source_item_code: sourceItemCode,
        source_item_name: canonicalName,
        source_product_id: sourceProductId,
        source_row_ref: "row:1",
        store_ref: `${chainKey}:179`,
      },
    ],
    current_prices: [
      {
        chain_code: chainCode,
        external_store_id: "179",
        price: 9.9,
        price_update_date: "2026-06-20",
        snapshot_date: "2026-06-20",
        source_item_code: sourceItemCode,
        source_product_id: sourceProductId,
        store_name: "Proof store",
      },
    ],
  };
}
