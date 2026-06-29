import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const scriptPath = path.join(process.cwd(), "scripts/db/import-full-chain-catalog.mjs");
const packageJsonPath = path.join(process.cwd(), "package.json");
const tempRoots: string[] = [];

afterEach(() => {
  for (const tempRoot of tempRoots.splice(0)) {
    rmSync(tempRoot, { force: true, recursive: true });
  }
});

describe("full-chain catalog import CLI", () => {
  it("dry-runs accepted Osher global and private codes without activating aliases", () => {
    const tempRoot = createTempRoot();
    const stagingPath = writeJson(tempRoot, "staging.json", buildStagingFixture());
    const collisionPath = writeJson(tempRoot, "collisions.json", buildCollisionReport());

    const result = runScript([
      "--chain",
      "osher_ad",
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
      artifactKind: "full_chain_catalog_import_report",
      capabilityFlags: {
        activeAliasesWritten: false,
        aliasActivationAllowed: false,
        canonicalProductsWritten: false,
        privateCodesWrittenAsBarcodeGlobalAliases: false,
        runtimePriceComparisonEligibleRows: false,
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
      mode: "dry-run",
      policy: {
        chain_key: "osher_ad",
        customer_facing_cheaper_claims_enabled: true,
        customer_facing_cheaper_claims_policy:
          "accepted_exact_source_rows_are_runtime_price_comparison_eligible",
        import_policy: "osher_ad_full_catalog_import_2026_06_27",
        private_code_alias_strategy: "source_bound_canonical_no_barcode_global_alias",
        promo_status_for_regular_rows: "regular_price",
        store_id_strategy: "sub_chain_store_id",
      },
      status: "dry_run_valid",
    });
    expect(report.acceptedCandidates).toEqual([
      expect.objectContaining({
        alias_strategy: "inactive_barcode_global_alias",
        canonical_key: "cp_osher_ad_global_7290119373048",
        source_rows: [
          expect.objectContaining({
            external_store_id: "001:001",
            import_policy: "osher_ad_full_catalog_import_2026_06_27",
            store_ref: "store_osher_ad_001_001",
          }),
        ],
        source_item_code: "7290119373048",
      }),
      expect.objectContaining({
        alias_strategy: "source_bound_canonical_only",
        canonical_key: "cp_osher_ad_private_12345",
        source_rows: [
          expect.objectContaining({
            external_store_id: "001:001",
            import_policy: "osher_ad_full_catalog_import_2026_06_27",
            store_ref: "store_osher_ad_001_001",
          }),
          expect.objectContaining({
            external_store_id: "002:001",
            import_policy: "osher_ad_full_catalog_import_2026_06_27",
            store_ref: "store_osher_ad_002_001",
          }),
        ],
        source_item_code: "12345",
        write_barcode_global_alias: false,
      }),
    ]);
  });

  it("plans existing global barcode canonicals without creating new barcode aliases", () => {
    const tempRoot = createTempRoot();
    const stagingPath = writeJson(tempRoot, "staging.json", {
      snapshot: {
        id: "fixture",
        snapshot_date: "2026-06-27",
        source: "fixture",
      },
      stagingRows: [
        row({
          barcodeKind: "global_ean13",
          itemCode: "7290012345678",
          itemName: "דגני בוקר אושר",
          normalizedName: "דגני בוקר אושר",
          storeCode: "001",
        }),
      ],
    });
    const collisionPath = writeJson(tempRoot, "collisions.json", {
      artifactKind: "full_chain_source_code_collision_report",
      chain: {
        chainCode: "7290103152017",
        chainKey: "osher_ad",
      },
      acceptedCodes: [
        {
          existingCanonicalProductId: "existing-canonical-1",
          itemCode: "7290012345678",
          metadataDifferences: ["normalized_name"],
          status: "accepted_existing_global_canonical",
        },
      ],
      blockedCodes: [],
    });

    const result = runScript([
      "--chain",
      "osher_ad",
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
    expect(report.counts).toMatchObject({
      accepted_candidates: 1,
      accepted_chain_private_codes: 0,
      accepted_existing_global_canonical_codes: 1,
      accepted_global_codes: 1,
    });
    expect(report.acceptedCandidates).toEqual([
      expect.objectContaining({
        alias_strategy: "existing_barcode_global_alias",
        canonical_key: "cp_existing_global_7290012345678",
        existing_canonical_product_id: "existing-canonical-1",
        is_global_barcode: true,
        source_item_code: "7290012345678",
        write_barcode_global_alias: false,
      }),
    ]);
  });

  it("dry-runs accepted Tiv Taam global and private codes with sub-chain store refs", () => {
    const tempRoot = createTempRoot();
    const stagingPath = writeJson(tempRoot, "staging.json", {
      snapshot: {
        id: "fixture",
        snapshot_date: "2026-06-28",
        source: "fixture",
      },
      stagingRows: [
        tivRow({
          barcodeKind: "global_ean13",
          itemCode: "7290119373048",
          itemName: "חלב תנובה",
          normalizedName: "חלב תנובה",
          storeCode: "002",
        }),
        tivRow({
          barcodeKind: "chain_private",
          itemCode: "12345",
          itemName: "קוד פרטי טיב",
          normalizedName: "קוד פרטי טיב",
          storeCode: "003",
        }),
      ],
    });
    const collisionPath = writeJson(tempRoot, "collisions.json", {
      artifactKind: "full_chain_source_code_collision_report",
      chain: {
        chainCode: "7290873255550",
        chainKey: "tiv_taam",
      },
      acceptedCodes: [
        {
          itemCode: "7290119373048",
          status: "accepted_global",
        },
        {
          itemCode: "12345",
          status: "accepted_chain_private",
        },
      ],
      blockedCodes: [],
    });

    const result = runScript([
      "--chain",
      "tiv_taam",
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
      counts: {
        accepted_candidates: 2,
        accepted_chain_private_codes: 1,
        accepted_global_codes: 1,
      },
      policy: {
        chain_key: "tiv_taam",
        customer_facing_cheaper_claims_enabled: true,
        customer_facing_cheaper_claims_policy:
          "accepted_exact_source_rows_are_runtime_price_comparison_eligible",
        import_policy: "tiv_taam_full_catalog_import_2026_06_28",
        store_id_strategy: "store_id",
      },
    });
    expect(report.acceptedCandidates).toEqual([
      expect.objectContaining({
        canonical_key: "cp_tiv_taam_global_7290119373048",
        source_rows: [
          expect.objectContaining({
            external_store_id: "002",
            store_ref: "store_tiv_taam_002",
          }),
        ],
      }),
      expect.objectContaining({
        canonical_key: "cp_tiv_taam_private_12345",
        source_rows: [
          expect.objectContaining({
            external_store_id: "003",
            store_ref: "store_tiv_taam_003",
          }),
        ],
        write_barcode_global_alias: false,
      }),
    ]);
  });

  it("rejects summary collision reports as import input", () => {
    const tempRoot = createTempRoot();
    const stagingPath = writeJson(tempRoot, "staging.json", buildStagingFixture());
    const collisionPath = writeJson(tempRoot, "collisions-summary.json", {
      artifactKind: "full_chain_source_code_collision_report",
      chain: {
        chainCode: "7290103152017",
        chainKey: "osher_ad",
      },
      acceptedCodesOmitted: 2,
      acceptedCodesSample: [
        {
          itemCode: "7290119373048",
          status: "accepted_global",
        },
      ],
      blockedCodesOmitted: 1,
      blockedCodesSample: [
        {
          itemCode: "2000000000008",
          status: "blocked_weighted_internal",
        },
      ],
      reportDetail: "summary",
    });

    const result = runScript([
      "--chain",
      "osher_ad",
      "--fixture",
      stagingPath,
      "--collision-report",
      collisionPath,
      "--report-detail",
      "full",
    ]);

    expect(result.status).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain(
      "Full collision report required for import; rerun collision report with --report-detail full.",
    );
  });

  it("plans safe Osher promo rows without materializing ambiguous promo rows", () => {
    const tempRoot = createTempRoot();
    const stagingPath = writeJson(tempRoot, "staging.json", buildStagingFixture({ includePromoRows: true }));
    const collisionPath = writeJson(tempRoot, "collisions.json", buildCollisionReport());

    const result = runScript([
      "--chain",
      "osher_ad",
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
    expect(report.counts).toMatchObject({
      promo_rows_seen: 3,
      safe_promo_rows: 1,
      unsafe_promo_rows: 2,
    });
    expect(report.policy).toMatchObject({
      promo_effective_price_strategy: "safe_single_item_promos_only",
    });
    expect(report.safePromoRows).toEqual([
      expect.objectContaining({
        item_code: "7290119373048",
        safe_promo_min_qty: 1,
        safe_promo_unit_price: 7.9,
        safety_status: "safe_effective_price",
      }),
    ]);
  });

  it("dry-runs accepted Yohananof global and private codes with local-only policy", () => {
    const tempRoot = createTempRoot();
    const stagingPath = writeJson(tempRoot, "yohananof-staging.json", {
      snapshot: {
        id: "fixture",
        snapshot_date: "2026-06-29",
        source: "kaggle",
      },
      stagingRows: [
        chainRow({
          barcodeKind: "global_ean13",
          chainCode: "7290803800003",
          chainKey: "yohananof",
          itemCode: "7290119373048",
          itemName: "חלב תנובה",
          normalizedName: "חלב תנובה",
          storeCode: "095",
        }),
        chainRow({
          barcodeKind: "chain_private",
          chainCode: "7290803800003",
          chainKey: "yohananof",
          itemCode: "1502",
          itemName: "מלפפון",
          normalizedName: "מלפפון",
          storeCode: "095",
        }),
      ],
    });
    const collisionPath = writeJson(tempRoot, "yohananof-collisions.json", {
      artifactKind: "full_chain_source_code_collision_report",
      chain: {
        chainCode: "7290803800003",
        chainKey: "yohananof",
      },
      acceptedCodes: [
        {
          itemCode: "7290119373048",
          status: "accepted_global",
        },
        {
          itemCode: "1502",
          status: "accepted_chain_private",
        },
      ],
      blockedCodes: [],
    });

    const result = runScript([
      "--chain",
      "yohananof",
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
      counts: {
        accepted_candidates: 2,
        accepted_chain_private_codes: 1,
        accepted_global_codes: 1,
      },
      policy: {
        chain_key: "yohananof",
        import_policy: "yohananof_full_catalog_import_2026_06_29",
        private_code_alias_strategy: "source_bound_canonical_no_barcode_global_alias",
        store_id_strategy: "store_id",
      },
    });
    expect(report.acceptedCandidates).toEqual([
      expect.objectContaining({
        canonical_key: "cp_yohananof_global_7290119373048",
        source_rows: [
          expect.objectContaining({
            external_store_id: "095",
            import_policy: "yohananof_full_catalog_import_2026_06_29",
            store_ref: "store_yohananof_095",
          }),
        ],
      }),
      expect.objectContaining({
        alias_strategy: "source_bound_canonical_only",
        canonical_key: "cp_yohananof_private_1502",
        source_item_code: "1502",
        write_barcode_global_alias: false,
      }),
    ]);
  });

  it("requires an explicit database URL before write mode and ignores ambient DATABASE_URL", () => {
    const tempRoot = createTempRoot();
    const stagingPath = writeJson(tempRoot, "staging.json", buildStagingFixture());
    const collisionPath = writeJson(tempRoot, "collisions.json", buildCollisionReport());

    const result = runScript(["--chain", "osher_ad", "--fixture", stagingPath, "--collision-report", collisionPath, "--write"], {
      DATABASE_URL: "postgresql:///meital_production",
      TEST_DATABASE_URL: undefined,
    });

    expect(result.status).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain("--write requires --database-url.");
    expect(result.stderr).not.toContain("meital_production");
  });

  it("requires a local database URL when importing from a staged DB snapshot", () => {
    const tempRoot = createTempRoot();
    const collisionPath = writeJson(tempRoot, "collisions.json", buildCollisionReport());

    const result = runScript([
      "--chain",
      "tiv_taam",
      "--staging-import-snapshot-id",
      "58",
      "--collision-report",
      collisionPath,
    ]);

    expect(result.status).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain("--staging-import-snapshot-id requires --database-url.");
  });

  it("rejects staged DB snapshot reads against non-allowlisted databases before DB access", () => {
    const tempRoot = createTempRoot();
    const collisionPath = writeJson(tempRoot, "collisions.json", buildCollisionReport());

    const result = runScript([
      "--chain",
      "tiv_taam",
      "--staging-import-snapshot-id",
      "58",
      "--collision-report",
      collisionPath,
      "--database-url",
      "postgresql:///meital_production",
    ]);

    expect(result.status).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain('Refusing full-chain catalog import DB access to database "meital_production"');
  });

  it("uses plain store IDs when staged Osher store IDs do not collide across subchains", () => {
    const tempRoot = createTempRoot();
    const stagingPath = writeJson(tempRoot, "staging.json", buildStagingFixture({ duplicateStoreIdsAcrossSubchains: false }));
    const collisionPath = writeJson(tempRoot, "collisions.json", buildCollisionReport());

    const result = runScript([
      "--chain",
      "osher_ad",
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
    expect(report.policy).toMatchObject({
      store_id_strategy: "store_id",
    });
    expect(report.acceptedCandidates[0].source_rows[0]).toMatchObject({
      external_store_id: "001",
      store_ref: "store_osher_ad_001",
    });
    expect(report.acceptedCandidates[1].source_rows[1]).toMatchObject({
      external_store_id: "002",
      store_ref: "store_osher_ad_002",
    });
  });

  it("keeps accepted collision-report rows without snapshot dates out of the import plan", () => {
    const tempRoot = createTempRoot();
    const stagingPath = writeJson(tempRoot, "staging.json", buildStagingFixture({ missingGlobalSnapshotDate: true }));
    const collisionPath = writeJson(tempRoot, "collisions.json", buildCollisionReport());

    const result = runScript([
      "--chain",
      "osher_ad",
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
    expect(report.counts).toMatchObject({
      accepted_candidates: 1,
      accepted_global_codes: 0,
      rejected_rows: 2,
    });
    expect(report.rejectedReasonCounts).toMatchObject({
      accepted_code_missing_importable_staging_rows: 1,
      missing_snapshot_date: 1,
    });
    expect(report.acceptedCandidates).toEqual([
      expect.objectContaining({
        source_item_code: "12345",
      }),
    ]);
  });

  it("rejects writes to non-allowlisted local databases before DB access", () => {
    const tempRoot = createTempRoot();
    const stagingPath = writeJson(tempRoot, "staging.json", buildStagingFixture());
    const collisionPath = writeJson(tempRoot, "collisions.json", buildCollisionReport());

    const result = runScript([
      "--chain",
      "osher_ad",
      "--fixture",
      stagingPath,
      "--collision-report",
      collisionPath,
      "--write",
      "--database-url",
      "postgresql:///meital_production",
    ]);

    expect(result.status).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain('Refusing full-chain catalog import DB access to database "meital_production"');
  });

  it("contains the regular-price materialization and private-code alias safety path", () => {
    const scriptSource = readFileSync(scriptPath, "utf8");

    expect(scriptSource).toContain("effective_store_prices");
    expect(scriptSource).toContain("--staging-import-snapshot-id");
    expect(scriptSource).toContain("FROM staging_price_rows");
    expect(scriptSource).toContain("FROM staging_promo_rows");
    expect(scriptSource).toContain("local_staging_snapshot");
    expect(scriptSource).toContain("INSERT INTO staging_promo_rows");
    expect(scriptSource).toContain("replaceStagingPromoRows");
    expect(scriptSource).toContain("DELETE FROM staging_promo_rows WHERE import_snapshot_id = $1");
    expect(scriptSource).toContain("promo_rows_deleted_before_write");
    expect(scriptSource).toContain("promo_staging_row_id = NULL");
    expect(scriptSource).toContain("applySafePromos");
    expect(scriptSource).toContain("loadBarcodeGlobalAliasMap");
    expect(scriptSource).toContain("normalized_alias = ANY($1::text[])");
    expect(scriptSource).toContain("staging_promo_rows.safety_status = 'safe_effective_price'");
    expect(scriptSource).toContain("LEAST(regular_price, safe_promo_unit_price)");
    expect(scriptSource).toContain("staging_promo_rows.start_date <= store_prices.snapshot_date");
    expect(scriptSource).toContain("staging_promo_rows.end_date >= store_prices.snapshot_date");
    expect(scriptSource).toContain("'regular_price'");
    expect(scriptSource).toContain("safe_effective_price");
    expect(scriptSource).toContain("alias_creation_method = 'barcode_global'");
    expect(scriptSource).toContain("stores.external_store_id = source_targets.external_store_id");
    expect(scriptSource).toContain("stores.raw->>'store_ref' = source_targets.store_ref");
    expect(scriptSource).toContain("store_prices.snapshot_date = source_targets.snapshot_date");
    expect(scriptSource).toContain("count(DISTINCT source_product_id)::int AS distinct_source_products");
    expect(scriptSource).toContain("resolved_source_product_rows");
    expect(scriptSource).toContain("privateCodesWrittenAsBarcodeGlobalAliases: false");
    expect(scriptSource).toContain("source_bound_canonical_no_barcode_global_alias");
  });

  it("exposes generic and Osher-specific package scripts for import and verification", () => {
    const packageJson = JSON.parse(readFileSync(packageJsonPath, "utf8"));

    expect(packageJson.scripts).toMatchObject({
      "db:import:full-chain-catalog": "node scripts/db/import-full-chain-catalog.mjs",
      "db:import:kaggle-supermarket-snapshot": "node scripts/db/stage-kaggle-supermarket-snapshot.mjs",
      "db:import:mahsani-hashuk-full-catalog": "node scripts/db/import-full-chain-catalog.mjs --chain mahsani_hashuk",
      "db:import:osher-ad-full-catalog": "node scripts/db/import-full-chain-catalog.mjs --chain osher_ad",
      "db:import:tiv-taam-full-catalog": "node scripts/db/import-full-chain-catalog.mjs --chain tiv_taam",
      "db:import:victory-full-catalog": "node scripts/db/import-full-chain-catalog.mjs --chain victory",
      "db:import:yohananof-full-catalog": "node scripts/db/import-full-chain-catalog.mjs --chain yohananof",
      "db:import:zol-vebegadol-full-catalog": "node scripts/db/import-full-chain-catalog.mjs --chain zol_vebegadol",
      "db:verify:full-chain-catalog": "node scripts/db/import-full-chain-catalog.mjs --verify-only",
      "db:verify:mahsani-hashuk-full-catalog": "node scripts/db/import-full-chain-catalog.mjs --chain mahsani_hashuk --verify-only",
      "db:verify:osher-ad-full-catalog": "node scripts/db/import-full-chain-catalog.mjs --chain osher_ad --verify-only",
      "db:verify:tiv-taam-full-catalog": "node scripts/db/import-full-chain-catalog.mjs --chain tiv_taam --verify-only",
      "db:verify:victory-full-catalog": "node scripts/db/import-full-chain-catalog.mjs --chain victory --verify-only",
      "db:verify:yohananof-full-catalog": "node scripts/db/import-full-chain-catalog.mjs --chain yohananof --verify-only",
      "db:verify:zol-vebegadol-full-catalog": "node scripts/db/import-full-chain-catalog.mjs --chain zol_vebegadol --verify-only",
    });
  });
});

function createTempRoot() {
  const tempRoot = mkdtempSync(path.join(tmpdir(), "meital-full-chain-import-"));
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

function buildStagingFixture({
  duplicateStoreIdsAcrossSubchains = true,
  includePromoRows = false,
  missingGlobalSnapshotDate = false,
} = {}) {
  return {
    snapshot: {
      id: "fixture",
      snapshot_date: "2026-06-27",
      source: "fixture",
    },
    stagingRows: [
      row({
        barcodeKind: "global_ean13",
        itemCode: "7290119373048",
        itemName: "חלב תנובה 3%",
        normalizedName: "חלב תנובה 3%",
        snapshotDate: missingGlobalSnapshotDate ? null : "2026-06-27",
        sourceFile: missingGlobalSnapshotDate ? "PriceFullFixtureWithoutDate.xml" : undefined,
        storeCode: "001",
      }),
      row({
        barcodeKind: "chain_private",
        itemCode: "12345",
        itemName: "קוד פרטי יציב",
        normalizedName: "קוד פרטי יציב",
        storeCode: "001",
      }),
      row({
        barcodeKind: "chain_private",
        itemCode: "12345",
        itemName: "קוד פרטי יציב",
        normalizedName: "קוד פרטי יציב",
        storeCode: duplicateStoreIdsAcrossSubchains ? "001" : "002",
        subChainId: duplicateStoreIdsAcrossSubchains ? "002" : "001",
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
    ...(includePromoRows
      ? {
          promoRows: [
            promoRow({
              itemCode: "7290119373048",
              promotionId: "safe",
              safePromoUnitPrice: 7.9,
              safetyStatus: "safe_effective_price",
            }),
            promoRow({
              itemCode: "12345",
              promotionId: "bundle",
              safetyReasons: ["multi_item_promotion"],
              safetyStatus: "blocked_ambiguous",
            }),
            promoRow({
              itemCode: "not-imported",
              promotionId: "not-imported",
              safePromoUnitPrice: 1.5,
              safetyStatus: "safe_effective_price",
            }),
          ],
        }
      : {}),
  };
}

function buildCollisionReport() {
  return {
    artifactKind: "full_chain_source_code_collision_report",
    chain: {
      chainCode: "7290103152017",
      chainKey: "osher_ad",
    },
    acceptedCodes: [
      {
        itemCode: "7290119373048",
        status: "accepted_global",
      },
      {
        itemCode: "12345",
        status: "accepted_chain_private",
      },
    ],
    blockedCodes: [
      {
        itemCode: "2000000000008",
        status: "blocked_weighted_internal",
      },
    ],
  };
}

function row({
  barcodeKind,
  isWeighted = false,
  itemCode,
  itemName,
  normalizedName,
  snapshotDate = "2026-06-27",
  sourceFile,
  storeCode,
  subChainId = "001",
}: {
  barcodeKind: string;
  isWeighted?: boolean;
  itemCode: string;
  itemName: string;
  normalizedName: string;
  snapshotDate?: string | null;
  sourceFile?: string;
  storeCode: string;
  subChainId?: string;
}) {
  return {
    chain_code: "7290103152017",
    chain_key: "osher_ad",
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
    price_update_date: "2026-06-27",
    quantity_unit: "יחידה",
    quantity_value: 1,
    raw: {
      code_classification: {
        barcodeKind,
        isGlobalBarcode: barcodeKind === "global_ean13" || barcodeKind === "global_upca",
        isWeighted,
      },
      normalized_name: normalizedName,
      ...(snapshotDate ? { snapshot_date: snapshotDate } : {}),
      sub_chain_id: subChainId,
    },
    snapshot_date: snapshotDate,
    source_file: sourceFile ?? `PriceFull7290103152017-${subChainId}-${storeCode}-20260627-140501.gz`,
    source_row_ref: `fixture#${itemCode}:${storeCode}`,
    store_code: storeCode,
    sub_chain_id: subChainId,
    unit_of_measure: "יחידה",
    unit_price: 8.9,
  };
}

function chainRow({
  barcodeKind,
  chainCode,
  chainKey,
  itemCode,
  itemName,
  normalizedName,
  storeCode,
}: {
  barcodeKind: string;
  chainCode: string;
  chainKey: string;
  itemCode: string;
  itemName: string;
  normalizedName: string;
  storeCode: string;
}) {
  return {
    chain_code: chainCode,
    chain_key: chainKey,
    code_classification: {
      barcodeKind,
      isGlobalBarcode: barcodeKind === "global_ean13" || barcodeKind === "global_upca",
      isWeighted: false,
    },
    item_code: itemCode,
    item_name: itemName,
    item_price: 8.9,
    manufacturer_name: "fixture",
    normalized_name: normalizedName,
    price_update_date: "2026-06-29",
    quantity_unit: "יחידה",
    quantity_value: 1,
    raw: {
      code_classification: {
        barcodeKind,
        isGlobalBarcode: barcodeKind === "global_ean13" || barcodeKind === "global_upca",
        isWeighted: false,
      },
      snapshot_date: "2026-06-29",
    },
    snapshot_date: "2026-06-29",
    source_file: `price_full_file_${chainKey}.csv`,
    source_row_ref: `fixture#${itemCode}:${storeCode}`,
    store_code: storeCode,
    sub_chain_id: "001",
    unit_of_measure: "יחידה",
    unit_price: 8.9,
  };
}

function promoRow({
  itemCode,
  promotionId,
  safePromoUnitPrice = null,
  safetyReasons = [],
  safetyStatus,
}: {
  itemCode: string;
  promotionId: string;
  safePromoUnitPrice?: number | null;
  safetyReasons?: string[];
  safetyStatus: string;
}) {
  return {
    chain_code: "7290103152017",
    chain_key: "osher_ad",
    discounted_price: safePromoUnitPrice,
    discounted_price_per_mida: null,
    end_date: "2026-06-28",
    group_id: "1",
    is_coupon: false,
    is_weighted: false,
    item_code: itemCode,
    item_type: "1",
    max_qty: null,
    min_no_of_item_offered: null,
    min_qty: 1,
    promotion_description: `מבצע ${promotionId}`,
    promotion_id: promotionId,
    promotion_update_time: "2026-06-27T14:05:22.000Z",
    raw: {},
    reward_type: "1",
    safe_promo_min_qty: safePromoUnitPrice === null ? null : 1,
    safe_promo_unit_price: safePromoUnitPrice,
    safety_reasons: safetyReasons,
    safety_status: safetyStatus,
    source_file: "PromoFull7290103152017-001-001-20260627-140522.gz",
    start_date: "2026-06-27",
    store_code: "001",
    sub_chain_code: "001",
  };
}

function tivRow({
  barcodeKind,
  isWeighted = false,
  itemCode,
  itemName,
  normalizedName,
  storeCode,
}: {
  barcodeKind: string;
  isWeighted?: boolean;
  itemCode: string;
  itemName: string;
  normalizedName: string;
  storeCode: string;
}) {
  return {
    chain_code: "7290873255550",
    chain_key: "tiv_taam",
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
    price_update_date: "2026-06-28",
    quantity_unit: "יחידה",
    quantity_value: 1,
    raw: {
      code_classification: {
        barcodeKind,
        isGlobalBarcode: barcodeKind === "global_ean13" || barcodeKind === "global_upca",
        isWeighted,
      },
      normalized_name: normalizedName,
      snapshot_date: "2026-06-28",
      sub_chain_id: "000",
    },
    snapshot_date: "2026-06-28",
    source_file: `PriceFull7290873255550-000-${storeCode}-20260628-004004.gz`,
    source_row_ref: `fixture#${itemCode}:${storeCode}`,
    store_code: storeCode,
    sub_chain_id: "000",
    unit_of_measure: "יחידה",
    unit_price: 8.9,
  };
}
