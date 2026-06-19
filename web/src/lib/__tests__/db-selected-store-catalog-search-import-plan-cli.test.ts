import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const scriptPath = path.join(
  process.cwd(),
  "scripts/db/report-selected-store-catalog-search-import-plan.mjs",
);
const tempRoots: string[] = [];

afterEach(() => {
  for (const tempRoot of tempRoots.splice(0)) {
    rmSync(tempRoot, { force: true, recursive: true });
  }
});

describe("selected-store catalog search import plan CLI", () => {
  it("classifies searchable catalog rows without enabling aliases or fuzzy matching", () => {
    const tempRoot = createTempRoot();
    const fixturePath = writeJson(tempRoot, "fixture.json", buildFixture());
    const result = runScript(["--fixture", fixturePath]);

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    const report = JSON.parse(result.stdout);

    expect(report).toMatchObject({
      artifactKind: "selected_store_catalog_search_import_plan_report",
      mode: "fixture",
      status: "dry_run_review_required",
      counts: {
        ambiguousGlobalCodeGroups: 1,
        groupedGlobalCodeCandidates: 1,
        searchableSourceRows: 4,
        singleSourceSearchableRows: 2,
        stagingRows: 7,
        unsupportedRows: 1,
      },
      capabilityFlags: {
        activeAliasesWritten: false,
        aliasActivationAllowed: false,
        canonicalProductsWritten: false,
        fuzzyMatchingAllowed: false,
        liveProofPromoted: false,
        sourceProductsWritten: false,
        storePricesWritten: false,
      },
    });
    expect(report.dispositionCounts).toMatchObject({
      grouped_global_canonical_candidate: 2,
      single_source_searchable_candidate: 2,
      blocked_ambiguous_global_group: 2,
      blocked_unsupported_source_code: 1,
    });
    expect(report.samples.groupedGlobalCandidates[0]).toMatchObject({
      item_code: "7290000000001",
      source_rows: expect.arrayContaining([
        expect.objectContaining({ chain_key: "rami_levy" }),
        expect.objectContaining({ chain_key: "shufersal" }),
      ]),
    });
    expect(report.samples.singleSourceSearchableRows).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          disposition: "single_source_searchable_candidate",
          item_code: "11210000094",
        }),
        expect.objectContaining({
          disposition: "single_source_searchable_candidate",
          item_code: "7290000000002",
        }),
      ]),
    );
    expect(report.samples.blockedRows).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          disposition: "blocked_ambiguous_global_group",
          item_code: "7290000000003",
        }),
        expect.objectContaining({
          disposition: "blocked_unsupported_source_code",
          item_code: "",
        }),
      ]),
    );
  });

  it("fails closed in DB mode without a database URL", () => {
    const result = runScript([], {
      DATABASE_URL: undefined,
      TEST_DATABASE_URL: undefined,
    });

    expect(result.status).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain(
      "Set TEST_DATABASE_URL or DATABASE_URL before running selected-store catalog search import plan.",
    );
  });
});

function createTempRoot() {
  const tempRoot = mkdtempSync(path.join(tmpdir(), "meital-catalog-search-plan-"));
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
      id: "fixture",
      snapshot_date: "2026-06-19",
      source: "fixture",
    },
    stagingRows: [
      stagingRow({
        chain_key: "shufersal",
        item_code: "7290000000001",
        item_name: "מוצר גלובלי 500 גרם",
        normalized_name: "מוצר גלובלי 500 גרם",
        quantity_value: 500,
        quantity_unit: "גרם",
        store_code: "179",
      }),
      stagingRow({
        chain_key: "rami_levy",
        item_code: "7290000000001",
        item_name: "מוצר גלובלי 500 גרם",
        normalized_name: "מוצר גלובלי 500 גרם",
        quantity_value: 500,
        quantity_unit: "גרם",
        store_code: "055",
      }),
      stagingRow({
        chain_key: "rami_levy",
        code_classification: {
          barcodeKind: "chain_private",
          isGlobalBarcode: false,
          isWeighted: false,
        },
        item_code: "11210000094",
        item_name: "רוטב טבסקו 60 מל",
        normalized_name: "רוטב טבסקו 60 מל",
        quantity_value: 60,
        quantity_unit: "מל",
        store_code: "055",
      }),
      stagingRow({
        chain_key: "shufersal",
        item_code: "7290000000002",
        item_name: "מוצר חנות אחת",
        normalized_name: "מוצר חנות אחת",
        quantity_value: 1,
        quantity_unit: "יחידה",
        store_code: "179",
      }),
      stagingRow({
        chain_key: "shufersal",
        item_code: "7290000000003",
        item_name: "שם אחד",
        normalized_name: "שם אחד",
        quantity_value: 1,
        quantity_unit: "יחידה",
        store_code: "179",
      }),
      stagingRow({
        chain_key: "rami_levy",
        item_code: "7290000000003",
        item_name: "שם אחר",
        normalized_name: "שם אחר",
        quantity_value: 2,
        quantity_unit: "יחידה",
        store_code: "055",
      }),
      stagingRow({
        chain_key: "shufersal",
        code_classification: {
          barcodeKind: "unknown",
          isGlobalBarcode: false,
          isWeighted: false,
        },
        item_code: "",
        item_name: "קוד חסר",
        normalized_name: "קוד חסר",
        store_code: "179",
      }),
    ],
  };
}

function stagingRow(overrides: Record<string, unknown>) {
  const codeClassification = (overrides.code_classification as Record<string, unknown>) ?? {
    barcodeKind: "global_ean13",
    isGlobalBarcode: true,
    isWeighted: false,
  };
  return {
    code_classification: codeClassification,
    item_price: 10,
    price_update_date: "2026-06-19",
    source_file: "fixture-pricefull.xml.gz",
    unit_price: 10,
    ...overrides,
    raw: {
      code_classification: codeClassification,
      normalized_name: overrides.normalized_name,
      unit_of_measure: "100 גרם",
    },
  };
}
