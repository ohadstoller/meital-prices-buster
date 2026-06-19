import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const scriptPath = path.join(process.cwd(), "scripts/db/report-selected-store-staging-drift.mjs");
const tempRoots: string[] = [];

afterEach(() => {
  for (const tempRoot of tempRoots.splice(0)) {
    rmSync(tempRoot, { force: true, recursive: true });
  }
});

describe("selected-store staging drift report CLI", () => {
  it("classifies staged catalog drift as review-only evidence", () => {
    const tempRoot = createTempRoot();
    const fixturePath = writeJson(tempRoot, "fixture.json", buildFixture());
    const result = runScript(["--fixture", fixturePath]);

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    const report = JSON.parse(result.stdout);

    expect(report).toMatchObject({
      artifactKind: "selected_store_staging_drift_report",
      status: "blocked_review_only_selected_store_staging_drift",
      mode: "fixture",
      counts: {
        catalogCurrentPriceRows: 3,
        catalogSourceRows: 3,
        driftRows: 5,
        importedCurrentPriceRowsMissingFromStaging: 1,
        stagingRows: 5,
        stagingRowsWithCurrentStorePrice: 2,
        stagingRowsWithImportedSource: 2,
      },
      reasonCounts: {
        missing_imported_source_product: 2,
        normalized_name_changed: 1,
        price_changed: 1,
        unit_price_changed: 1,
        quantity_value_changed: 1,
        "unsupported_barcode_kind:chain_private": 1,
      },
      capabilityFlags: {
        aliasActivationAllowed: false,
        canonicalWritesAllowed: false,
        fuzzyMatchingAllowed: false,
        liveProofPromoted: false,
        productAliasesWritten: false,
        sourceProductsWritten: false,
        sourceTruthWritesAllowed: false,
        storePricesWritten: false,
      },
    });
    expect(report.expansionCandidateSummary).toMatchObject({
      counts: {
        oneStoreMissingSupportedRows: 0,
        twoStoreMissingGlobalCandidates: 1,
        twoStoreMissingGlobalCandidatesWithIdentityRisks: 1,
        twoStoreMissingGlobalCandidatesWithoutIdentityRisks: 0,
      },
      identityRiskCounts: {
        normalized_name_disagreement: 1,
      },
    });
    expect(report.samples.expansionCandidates[0]).toMatchObject({
      item_code: "7290000000004",
      status: "review_only_two_store_global_candidate_with_identity_risks",
    });
    expect(report.reviewQueues).toMatchObject({
      sourceExpansionCandidates: [
        expect.objectContaining({
          item_code: "7290000000004",
        }),
      ],
      staleCurrentPriceRows: [
        expect.objectContaining({
          item_code: "7290000000003",
        }),
      ],
      storePriceRefreshRows: [
        expect.objectContaining({
          current_store_price_row: expect.objectContaining({
            price: 10,
            snapshot_date: "2026-06-18",
            source_product_id: "1",
            unit_price: 10,
          }),
          item_code: "7290000000001",
          imported_source_rows: [
            expect.objectContaining({
              source_product_id: "1",
            }),
          ],
          reasons: ["price_changed", "unit_price_changed"],
          staging_row: expect.objectContaining({
            item_price: 11,
            unit_price: 11,
          }),
        }),
      ],
    });
    expect(report.samples.driftRows).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          item_code: "7290000000001",
          reasons: ["price_changed", "unit_price_changed"],
        }),
        expect.objectContaining({
          item_code: "7290000000002",
          reasons: ["normalized_name_changed", "quantity_value_changed"],
        }),
        expect.objectContaining({
          item_code: "7290000000004",
          reasons: ["missing_imported_source_product"],
        }),
      ]),
    );
    expect(report.samples.importedCurrentPriceRowsMissingFromStaging[0]).toMatchObject({
      item_code: "7290000000003",
    });
  });

  it("fails closed in DB mode without a database URL", () => {
    const result = runScript([], {
      DATABASE_URL: undefined,
      TEST_DATABASE_URL: undefined,
    });

    expect(result.status).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain("Set TEST_DATABASE_URL or DATABASE_URL");
  });
});

function createTempRoot() {
  const tempRoot = mkdtempSync(path.join(tmpdir(), "meital-selected-store-drift-"));
  tempRoots.push(tempRoot);
  return tempRoot;
}

function writeJson(tempRoot: string, fileName: string, value: unknown) {
  const filePath = path.join(tempRoot, fileName);
  writeFileSync(filePath, JSON.stringify(value), "utf8");
  return filePath;
}

function runScript(args: string[], env: Partial<NodeJS.ProcessEnv> = {}) {
  return spawnSync(process.execPath, [scriptPath, ...args], {
    cwd: process.cwd(),
    encoding: "utf8",
    env: {
      ...process.env,
      ...env,
    },
  });
}

function buildFixture() {
  return {
    snapshot: {
      id: "23",
      snapshot_date: "2026-06-19",
      source: "portal",
    },
    stagingRows: [
      {
        chain_key: "shufersal",
        code_classification: { barcodeKind: "global_ean13" },
        item_code: "7290000000001",
        item_name: "מוצר מחיר חדש",
        item_price: 11,
        normalized_name: "מוצר מחיר חדש",
        store_code: "179",
        unit_price: 11,
      },
      {
        chain_key: "rami_levy",
        code_classification: { barcodeKind: "global_ean13" },
        item_code: "7290000000002",
        item_name: "שם חדש",
        item_price: 5,
        normalized_name: "שם חדש",
        quantity_value: 2,
        quantity_unit: "יחידה",
        store_code: "055",
      },
      {
        chain_key: "rami_levy",
        code_classification: { barcodeKind: "chain_private" },
        item_code: "22",
        item_name: "קוד פנימי",
        item_price: 3,
        store_code: "055",
      },
      {
        chain_key: "shufersal",
        code_classification: { barcodeKind: "global_ean13" },
        item_code: "7290000000004",
        item_name: "מוצר לא מיובא",
        item_price: 7,
        normalized_name: "מוצר לא מיובא",
        store_code: "179",
      },
      {
        chain_key: "rami_levy",
        code_classification: { barcodeKind: "global_ean13" },
        item_code: "7290000000004",
        item_name: "שם אחר לאותו קוד",
        item_price: 6,
        normalized_name: "שם אחר לאותו קוד",
        store_code: "055",
      },
    ],
    catalogRows: [
      {
        chain_key: "shufersal",
        item_code: "7290000000001",
        item_name: "מוצר מחיר חדש",
        normalized_name: "מוצר מחיר חדש",
        price: 10,
        snapshot_date: "2026-06-18",
        source_product_id: "1",
        store_code: "179",
        unit_price: 10,
      },
      {
        chain_key: "rami_levy",
        item_code: "7290000000002",
        item_name: "שם ישן",
        normalized_name: "שם ישן",
        price: 5,
        quantity_value: 1,
        quantity_unit: "יחידה",
        source_product_id: "2",
        store_code: "055",
      },
      {
        chain_key: "rami_levy",
        item_code: "7290000000003",
        item_name: "נעלם מהסטייגינג",
        normalized_name: "נעלם מהסטייגינג",
        price: 9,
        snapshot_date: "2026-06-18",
        source_product_id: "3",
        store_code: "055",
      },
    ],
  };
}
