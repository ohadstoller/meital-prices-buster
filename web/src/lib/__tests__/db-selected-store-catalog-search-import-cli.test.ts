import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const scriptPath = path.join(process.cwd(), "scripts/db/import-selected-store-catalog-search.mjs");
const tempRoots: string[] = [];

afterEach(() => {
  for (const tempRoot of tempRoots.splice(0)) {
    rmSync(tempRoot, { force: true, recursive: true });
  }
});

describe("selected-store catalog search import CLI", () => {
  it("dry-runs global exact-code search imports without activating aliases or fuzzy matching", () => {
    const tempRoot = createTempRoot();
    const fixturePath = writeJson(tempRoot, "fixture.json", buildFixture());
    const result = runScript(["--fixture", fixturePath]);

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    const report = JSON.parse(result.stdout);

    expect(report).toMatchObject({
      artifactKind: "selected_store_catalog_search_import_report",
      mode: "dry-run",
      status: "dry_run_valid",
      capabilityFlags: {
        activeAliasesWritten: false,
        aliasActivationAllowed: false,
        canonicalProductsWritten: false,
        fuzzyMatchingAllowed: false,
        liveProofPromoted: false,
        sourceProductsWritten: false,
        storePricesWritten: false,
      },
      counts: {
        accepted_new_candidates: 2,
        accepted_new_source_rows: 3,
        blocked_candidates: 3,
        selected_stores: 2,
      },
      policy: {
        arbitrary_hebrew_receipt_support_claimed: false,
        customer_facing_cheaper_evidence_requires_strictly_cheaper_price: true,
        fuzzy_matching_enabled: false,
        no_manual_receipt_codes_as_truth: true,
      },
    });
    expect(report.blockedReasonCounts).toMatchObject({
      "source_code_alias_policy_pending:chain_private": 1,
      ambiguous_global_code_group: 1,
      unsupported_barcode_kind: 1,
    });
    expect(report.acceptedCandidatesSample).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          canonical_key: "cp_catalog_search_global_7290000000001",
          identity_rule: "same_valid_global_barcode_in_locked_selected_stores",
          source_rows: expect.arrayContaining([
            expect.objectContaining({ chain_key: "shufersal" }),
            expect.objectContaining({ chain_key: "rami_levy" }),
          ]),
        }),
        expect.objectContaining({
          canonical_key: "cp_catalog_search_single_shufersal_179_7290000000002",
          identity_rule: "single_selected_store_valid_global_barcode_searchable",
        }),
      ]),
    );
  });

  it("requires a database target before write mode", () => {
    const tempRoot = createTempRoot();
    const fixturePath = writeJson(tempRoot, "fixture.json", buildFixture());
    const result = runScript(["--fixture", fixturePath, "--write"], {
      DATABASE_URL: undefined,
      TEST_DATABASE_URL: undefined,
    });

    expect(result.status).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain(
      "Set TEST_DATABASE_URL or DATABASE_URL before running selected-store catalog search import write/verify mode.",
    );
  });

  it("treats its own import_policy rows as compatible during verify-only/idempotent writes", () => {
    const scriptSource = readFileSync(scriptPath, "utf8");

    expect(scriptSource).toContain(
      "COALESCE(source_products.raw->>'import_policy', source_products.raw->>'catalog_expansion_policy')",
    );
    expect(scriptSource).toContain("COMPATIBLE_EXISTING_SOURCE_POLICIES.has(policy)");
    expect(scriptSource).toContain("existing_source_canonical_key_mismatch");
  });

  it("uses one bulk server-side write path for catalog search materialization", () => {
    const scriptSource = readFileSync(scriptPath, "utf8");

    expect(scriptSource).toContain("runBulkCatalogSearchImport");
    expect(scriptSource).toContain("CREATE OR REPLACE FUNCTION pg_temp.import_selected_store_catalog_search");
    expect(scriptSource).toContain("IF alias_count = 0 THEN");
    expect(scriptSource).toContain('write_strategy: "bulk_server_side_upsert"');
    expect(scriptSource).toContain('writeStrategy === "bulk_server_side_upsert"');
  });

  it("bulk-loads existing source rows before conflict filtering", () => {
    const scriptSource = readFileSync(scriptPath, "utf8");

    expect(scriptSource).toContain("loadExistingSourceRowsByKey");
    expect(scriptSource).toContain("jsonb_to_recordset($1::jsonb)");
    expect(scriptSource).toContain("SELECT DISTINCT chain_id, source_item_code");
    expect(scriptSource).toContain("existingSourceRowsByKey.get");
  });

  it("rejects compatible-policy existing source rows when identity fields drift", async () => {
    const { __testExports } = (await import(pathToFileUrl(scriptPath))) as {
      __testExports: {
        existingSourceConflict: (
          existingRow: Record<string, unknown>,
          candidate: Record<string, unknown>,
          sourceRow: Record<string, unknown>,
        ) => string | null;
      };
    };
    const candidate = {
      canonical_key: "cp_catalog_search_global_7290000000001",
      identity_rule: "same_valid_global_barcode_in_locked_selected_stores",
    };
    const sourceRow = {
      barcode_kind: "global_ean13",
      source_item_code: "7290000000001",
      store_ref: "store_shufersal_express_ramat_gan_haraa_152",
    };

    expect(
      __testExports.existingSourceConflict(
        {
          barcode_kind: "global_ean13",
          canonical_key: candidate.canonical_key,
          identity_rule: candidate.identity_rule,
          source_policy: "selected_store_catalog_search_import_2026_06_19",
          store_ref: sourceRow.store_ref,
        },
        candidate,
        sourceRow,
      ),
    ).toBeNull();
    expect(
      __testExports.existingSourceConflict(
        {
          barcode_kind: "global_ean13",
          canonical_key: "cp_catalog_7290000000001",
          identity_rule: candidate.identity_rule,
          source_policy: "selected_store_official_exact_code_expansion_2026_06_18",
          store_ref: sourceRow.store_ref,
        },
        candidate,
        sourceRow,
      ),
    ).toBe("existing_source_canonical_key_mismatch:7290000000001");
    expect(
      __testExports.existingSourceConflict(
        {
          barcode_kind: "global_ean13",
          canonical_key: candidate.canonical_key,
          identity_rule: candidate.identity_rule,
          source_policy: null,
          store_ref: sourceRow.store_ref,
        },
        candidate,
        sourceRow,
      ),
    ).toBe("incompatible_existing_source_policy:missing");
  });

  it("verifies content-bound alias, source, and store-price rows", () => {
    const scriptSource = readFileSync(scriptPath, "utf8");

    expect(scriptSource).toContain("content_bound_alias_rows");
    expect(scriptSource).toContain("source_products.raw->>'import_policy' = $2");
    expect(scriptSource).toContain(
      "store_prices.canonical_product_id IS NOT DISTINCT FROM product_aliases.canonical_product_id",
    );
    expect(scriptSource).toContain("skipped_conflicting_candidates_sample");
    expect(scriptSource).toContain("Catalog search store-price content mismatches");
  });
});

function pathToFileUrl(filePath: string) {
  return `file://${filePath}`;
}

function createTempRoot() {
  const tempRoot = mkdtempSync(path.join(tmpdir(), "meital-catalog-search-import-"));
  tempRoots.push(tempRoot);
  return tempRoot;
}

function writeJson(tempRoot: string, fileName: string, value: unknown) {
  const filePath = path.join(tempRoot, fileName);
  writeFileSync(filePath, JSON.stringify(value), "utf8");
  return filePath;
}

function runScript(args: string[], envOverrides: Record<string, string | undefined> = {}) {
  const env = { ...process.env };
  delete env.DATABASE_SSL;
  delete env.DATABASE_SSL_CA;
  delete env.DATABASE_SSL_INSECURE;
  delete env.DATABASE_URL;
  delete env.PGSSLMODE;
  delete env.TEST_DATABASE_URL;

  return spawnSync(process.execPath, [scriptPath, ...args], {
    cwd: process.cwd(),
    encoding: "utf8",
    env: {
      ...env,
      ...envOverrides,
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
      row({
        chainKey: "shufersal",
        code: "7290000000001",
        name: "מוצר גלובלי 500 גרם",
        quantityUnit: "גרם",
        quantityValue: 500,
        storeCode: "179",
      }),
      row({
        chainKey: "rami_levy",
        code: "7290000000001",
        name: "מוצר גלובלי 500 גרם",
        quantityUnit: "גרם",
        quantityValue: 500,
        storeCode: "055",
      }),
      row({
        chainKey: "shufersal",
        code: "7290000000002",
        name: "מוצר חנות אחת",
        storeCode: "179",
      }),
      row({
        barcodeKind: "chain_private",
        chainKey: "rami_levy",
        code: "11210000094",
        name: "קוד פרטי",
        storeCode: "055",
      }),
      row({
        chainKey: "shufersal",
        code: "7290000000003",
        name: "שם אחד",
        quantityValue: 1,
        storeCode: "179",
      }),
      row({
        chainKey: "rami_levy",
        code: "7290000000003",
        name: "שם אחר",
        quantityValue: 2,
        storeCode: "055",
      }),
      row({
        barcodeKind: "invalid",
        chainKey: "shufersal",
        code: "bad-code",
        name: "קוד לא נתמך",
        storeCode: "179",
      }),
    ],
  };
}

function row({
  barcodeKind = "global_ean13",
  chainKey,
  code,
  name,
  price = 10,
  quantityUnit = null,
  quantityValue = null,
  storeCode,
}: {
  barcodeKind?: string;
  chainKey: "shufersal" | "rami_levy";
  code: string;
  name: string;
  price?: number;
  quantityUnit?: string | null;
  quantityValue?: number | null;
  storeCode: string;
}) {
  const chainCode = chainKey === "shufersal" ? "7290027600007" : "7290058140886";
  return {
    chain_code: chainCode,
    chain_key: chainKey,
    code_classification: {
      barcodeKind,
      isWeighted: false,
    },
    item_code: code,
    item_name: name,
    item_price: price,
    manufacturer_name: null,
    normalized_name: name,
    price_update_date: "2026-06-19",
    quantity_unit: quantityUnit,
    quantity_value: quantityValue,
    snapshot_date: "2026-06-19",
    source_file: `${chainKey}-pricefull.xml.gz`,
    source_row_ref: `${chainKey}-pricefull.xml.gz#ItemCode=${code}`,
    store_code: storeCode,
    unit_of_measure: null,
    unit_price: price,
  };
}
