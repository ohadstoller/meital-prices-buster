import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, describe, expect, it } from "vitest";

const scriptPath = path.join(process.cwd(), "scripts/db/import-rami-levy-full-catalog.mjs");
const tempRoots: string[] = [];

afterEach(() => {
  for (const tempRoot of tempRoots.splice(0)) {
    rmSync(tempRoot, { force: true, recursive: true });
  }
});

describe("Rami Levy full catalog import CLI", () => {
  it("dry-runs accepted global and private Rami codes without activating fuzzy or private barcode aliases", () => {
    const tempRoot = createTempRoot();
    const stagingPath = writeJson(tempRoot, "staging.json", buildStagingFixture());
    const collisionPath = writeJson(tempRoot, "collisions.json", buildCollisionReport());

    const result = runScript([
      "--fixture",
      stagingPath,
      "--collision-report",
      collisionPath,
      "--report-detail",
      "full",
    ]);

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    const report = JSON.parse(result.stdout);
    expect(report).toMatchObject({
      artifactKind: "rami_levy_full_catalog_import_report",
      mode: "dry-run",
      status: "dry_run_valid",
      capabilityFlags: {
        activeAliasesWritten: false,
        aliasActivationAllowed: false,
        canonicalProductsWritten: false,
        fuzzyMatchingAllowed: false,
        liveProofPromoted: false,
        privateCodesWrittenAsBarcodeGlobalAliases: false,
        sourceProductsWritten: false,
        storePricesWritten: false,
      },
      counts: {
        accepted_candidates: 2,
        accepted_chain_private_codes: 1,
        accepted_global_codes: 1,
        accepted_source_rows: 3,
        accepted_store_prices: 3,
        blocked_collision_codes: 1,
      },
      policy: {
        chain_key: "rami_levy",
        import_policy: "rami_levy_full_catalog_import_2026_06_25",
        private_code_alias_strategy: "source_bound_canonical_no_barcode_global_alias",
        promo_status_for_regular_rows: "regular_price",
      },
    });
    expect(report.acceptedCandidates).toEqual([
      expect.objectContaining({
        alias_strategy: "inactive_barcode_global_alias",
        canonical_key: "cp_rami_levy_global_7290012345678",
        source_item_code: "7290012345678",
      }),
      expect.objectContaining({
        alias_strategy: "source_bound_canonical_only",
        canonical_key: "cp_rami_levy_private_3834413",
        source_item_code: "3834413",
        write_barcode_global_alias: false,
      }),
    ]);
  });

  it("requires a database target before write mode", () => {
    const tempRoot = createTempRoot();
    const stagingPath = writeJson(tempRoot, "staging.json", buildStagingFixture());
    const collisionPath = writeJson(tempRoot, "collisions.json", buildCollisionReport());

    const result = runScript(["--fixture", stagingPath, "--collision-report", collisionPath, "--write"], {
      DATABASE_URL: undefined,
      TEST_DATABASE_URL: undefined,
    });

    expect(result.status).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain(
      "Set TEST_DATABASE_URL or DATABASE_URL before running Rami Levy full catalog import write/verify mode.",
    );
  });

  it("builds source-bound private-code candidates without barcode-global alias writes", async () => {
    const { __testExports } = await import(pathToFileURL(scriptPath).href);
    const plan = __testExports.buildImportPlan({
      collisionReport: buildCollisionReport(),
      inputRef: "fixture",
      inputSha256: "sha",
      mode: "fixture",
      snapshot: { id: "fixture", snapshot_date: "2026-06-25", source: "fixture" },
      stagingRows: buildStagingFixture().stagingRows,
    });

    const privateCandidate = plan.acceptedCandidates.find(
      (candidate: Record<string, unknown>) => candidate.source_item_code === "3834413",
    );
    expect(privateCandidate).toMatchObject({
      alias_strategy: "source_bound_canonical_only",
      identity_rule: "rami_levy_accepted_chain_private_source_code",
      write_barcode_global_alias: false,
    });
    expect(privateCandidate.source_rows).toHaveLength(2);
  });

  it("uses PriceFull source-file dates for store and effective price writes", async () => {
    const { __testExports } = await import(pathToFileURL(scriptPath).href);
    const sourceFile = "pricefull7290058140886-039-202606240531.gz";
    const stagingRows = __testExports.normalizeStagingRows(
      [
        row({
          barcodeKind: "global_ean13",
          itemCode: "7290012345678",
          itemName: "חלב 3%",
          normalizedName: "חלב 3%",
          snapshotDate: null,
          sourceFile,
          storeCode: "039",
        }),
      ],
      "2026-06-25",
    );
    const plan = __testExports.buildImportPlan({
      collisionReport: {
        ...buildCollisionReport(),
        acceptedCodes: [{ itemCode: "7290012345678", status: "accepted_global" }],
      },
      inputRef: "postgres_staging_price_rows",
      inputSha256: null,
      mode: "postgres",
      snapshot: { id: "fixture", snapshot_date: "2026-06-25", source: "portal" },
      stagingRows,
    });
    const queryCalls: Array<{ text: string; values?: unknown[] }> = [];
    const client = {
      query: async (text: string, values?: unknown[]) => {
        queryCalls.push({ text, values });
        return { rows: [], rowCount: 0 };
      },
    };

    await __testExports.runBulkRamiLevyFullCatalogImport(client, plan.acceptedCandidates, 123);

    expect(plan.acceptedCandidates[0].source_rows[0]).toMatchObject({
      snapshot_date: "2026-06-24",
      source_file: sourceFile,
    });
    expect(queryCalls[0].text).toMatch(
      /INSERT INTO store_prices[\s\S]*source_row\.snapshot_date,\s*'portal'/u,
    );
    expect(queryCalls[0].text).toMatch(
      /INSERT INTO effective_store_prices[\s\S]*source_row\.snapshot_date,\s*source_row\.item_price/u,
    );
    const payload = JSON.parse(String(queryCalls[1].values?.[0]));
    expect(payload[0].source_rows[0].snapshot_date).toBe("2026-06-24");
  });

  it("contains the regular-only effective price materialization write path", () => {
    const scriptSource = readFileSync(scriptPath, "utf8");

    expect(scriptSource).toContain("effective_store_prices");
    expect(scriptSource).toContain("'regular_price'");
    expect(scriptSource).toContain("safe_effective_price");
    expect(scriptSource).toContain("candidate.write_barcode_global_alias IS TRUE");
    expect(scriptSource).toContain("privateCodesWrittenAsBarcodeGlobalAliases: false");
  });
});

function createTempRoot() {
  const tempRoot = mkdtempSync(path.join(tmpdir(), "meital-rami-full-import-"));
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

function buildStagingFixture() {
  return {
    snapshot: {
      id: "fixture",
      snapshot_date: "2026-06-25",
      source: "fixture",
    },
    stagingRows: [
      row({
        barcodeKind: "global_ean13",
        itemCode: "7290012345678",
        itemName: "חלב 3%",
        normalizedName: "חלב 3%",
        storeCode: "001",
      }),
      row({
        barcodeKind: "chain_private",
        itemCode: "3834413",
        itemName: "טחינה גולמית 500 גרם",
        normalizedName: "טחינה גולמית 500 גרם",
        storeCode: "001",
      }),
      row({
        barcodeKind: "chain_private",
        itemCode: "3834413",
        itemName: "טחינה גולמית 500 גרם",
        normalizedName: "טחינה גולמית 500 גרם",
        storeCode: "055",
      }),
      row({
        barcodeKind: "weighted_internal",
        isWeighted: true,
        itemCode: "2000000000008",
        itemName: "עגבניה במשקל",
        normalizedName: "עגבניה במשקל",
        storeCode: "001",
      }),
    ],
  };
}

function buildCollisionReport() {
  return {
    artifactKind: "rami_levy_source_code_collision_report",
    acceptedCodes: [
      {
        itemCode: "7290012345678",
        status: "accepted_global",
      },
      {
        itemCode: "3834413",
        status: "accepted_chain_private",
      },
    ],
    blockedCodes: [
      {
        itemCode: "2000000000008",
        status: "blocked_weighted_internal",
      },
    ],
    status: "blocked_conflicts_present",
  };
}

function row({
  barcodeKind,
  isWeighted = false,
  itemCode,
  itemName,
  normalizedName,
  snapshotDate = "2026-06-25",
  sourceFile,
  storeCode,
}: {
  barcodeKind: string;
  isWeighted?: boolean;
  itemCode: string;
  itemName: string;
  normalizedName: string;
  snapshotDate?: string | null;
  sourceFile?: string;
  storeCode: string;
}) {
  const resolvedSourceFile = sourceFile ?? `PriceFull7290058140886-${storeCode}-202606251800.gz`;
  return {
    chain_code: "7290058140886",
    chain_key: "rami_levy",
    code_classification: {
      barcodeKind,
      isGlobalBarcode: barcodeKind === "global_ean13" || barcodeKind === "global_upca",
      isWeighted,
    },
    item_code: itemCode,
    item_name: itemName,
    item_price: 8.9,
    manufacturer_name: "fixture",
    normalized_name: normalizedName,
    price_update_date: "2026-06-25",
    quantity_unit: "יחידה",
    quantity_value: 1,
    raw: {
      code_classification: {
        barcodeKind,
        isWeighted,
      },
      normalized_name: normalizedName,
      unit_of_measure: "יחידה",
    },
    snapshot_date: snapshotDate,
    source_file: resolvedSourceFile,
    source_row_ref: `fixture#${itemCode}:${storeCode}`,
    store_code: storeCode,
    unit_of_measure: "יחידה",
    unit_price: 8.9,
  };
}
