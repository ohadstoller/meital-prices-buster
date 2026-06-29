import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const scriptPath = path.join(process.cwd(), "scripts/db/report-full-chain-source-code-collisions.mjs");
const tempRoots: string[] = [];

afterEach(() => {
  for (const tempRoot of tempRoots.splice(0)) {
    rmSync(tempRoot, { force: true, recursive: true });
  }
});

describe("full-chain source-code collision report CLI", () => {
  it("classifies Osher Ad source codes and reuses single existing global canonicals", () => {
    const tempRoot = createTempRoot();
    const fixturePath = writeJson(tempRoot, "staging.json", {
      snapshot: { id: "fixture", snapshot_date: "2026-06-27" },
      stagingRows: [
        row({
          barcodeKind: "global_ean13",
          item_code: "7290119373048",
          item_name: "חלב תנובה 3%",
          normalized_name: "חלב תנובה 3%",
          store_code: "001",
        }),
        row({
          barcodeKind: "chain_private",
          item_code: "12345",
          item_name: "קוד פרטי יציב",
          normalized_name: "קוד פרטי יציב",
          store_code: "001",
        }),
        row({
          barcodeKind: "chain_private",
          item_code: "77777",
          item_name: "קפה שחור",
          normalized_name: "קפה שחור",
          store_code: "001",
        }),
        row({
          barcodeKind: "chain_private",
          item_code: "77777",
          item_name: "תה ירוק",
          normalized_name: "תה ירוק",
          store_code: "002",
        }),
        row({
          barcodeKind: "weighted_internal",
          isWeighted: true,
          item_code: "2000000000008",
          item_name: "עגבניה במשקל",
          normalized_name: "עגבניה במשקל",
          store_code: "001",
        }),
        row({
          barcodeKind: "invalid",
          item_code: "7290119373049",
          item_name: "ברקוד שגוי",
          normalized_name: "ברקוד שגוי",
          store_code: "001",
        }),
        row({
          barcodeKind: "global_ean13",
          item_code: "7290012345678",
          item_name: "דגני בוקר",
          normalized_name: "דגני בוקר",
          store_code: "001",
        }),
        row({
          barcodeKind: "global_ean13",
          item_code: "7290099999999",
          item_name: "ברקוד קיים כפול",
          normalized_name: "ברקוד קיים כפול",
          store_code: "001",
        }),
      ],
    });
    const existingCanonicalPath = writeJson(tempRoot, "existing-canonical.json", {
      globalBarcodeAliases: [
        {
          canonicalProductId: "existing-canonical-1",
          normalizedAlias: "7290012345678",
          canonicalProduct: {
            manufacturer_name: "fixture",
            normalized_name: "קפה שחור",
            quantity_unit: "יחידה",
            quantity_value: 1,
          },
        },
        {
          canonicalProductId: "existing-canonical-a",
          normalizedAlias: "7290099999999",
          canonicalProduct: {
            manufacturer_name: "fixture",
            normalized_name: "ברקוד קיים כפול א",
            quantity_unit: "יחידה",
            quantity_value: 1,
          },
        },
        {
          canonicalProductId: "existing-canonical-b",
          normalizedAlias: "7290099999999",
          canonicalProduct: {
            manufacturer_name: "fixture",
            normalized_name: "ברקוד קיים כפול ב",
            quantity_unit: "יחידה",
            quantity_value: 1,
          },
        },
      ],
    });

    const result = spawnSync(
      process.execPath,
      [
        scriptPath,
        "--chain",
        "osher_ad",
        "--fixture",
        fixturePath,
        "--existing-canonical-fixture",
        existingCanonicalPath,
      ],
      {
        cwd: process.cwd(),
        encoding: "utf8",
        env: sanitizedEnv(),
      },
    );

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    const report = JSON.parse(result.stdout);
    expect(report).toMatchObject({
      artifactKind: "full_chain_source_code_collision_report",
      chain: {
        chainCode: "7290103152017",
        chainKey: "osher_ad",
      },
      counts: {
        accepted_chain_private: 1,
        accepted_existing_global_canonical: 1,
        accepted_global: 1,
        blocked_conflicting_identity: 1,
        blocked_global_barcode_canonical_conflict: 1,
        blocked_unsupported_code: 1,
        blocked_weighted_internal: 1,
      },
      status: "blocked_conflicts_present",
    });
    expect(report.acceptedCodes).toEqual(expect.arrayContaining([
      expect.objectContaining({
        itemCode: "7290012345678",
        status: "accepted_existing_global_canonical",
        existingCanonicalProductId: "existing-canonical-1",
        metadataDifferences: expect.arrayContaining(["normalized_name"]),
      }),
      expect.objectContaining({ itemCode: "7290119373048", status: "accepted_global" }),
      expect.objectContaining({ itemCode: "12345", status: "accepted_chain_private" }),
    ]));
    expect(report.blockedCodes).toEqual(expect.arrayContaining([
      expect.objectContaining({
        itemCode: "7290099999999",
        status: "blocked_global_barcode_canonical_conflict",
        conflicts: expect.arrayContaining(["multiple_existing_canonical_products"]),
      }),
      expect.objectContaining({
        itemCode: "77777",
        status: "blocked_conflicting_identity",
        conflicts: expect.arrayContaining(["normalized_name"]),
      }),
      expect.objectContaining({
        itemCode: "2000000000008",
        status: "blocked_weighted_internal",
      }),
      expect.objectContaining({
        itemCode: "7290119373049",
        status: "blocked_unsupported_code",
      }),
    ]));
  });

  it("blocks Tiv Taam reuse of an existing canonical when structured identity drifts", () => {
    const tempRoot = createTempRoot();
    const fixturePath = writeJson(tempRoot, "staging.json", {
      snapshot: { id: "fixture", snapshot_date: "2026-06-28" },
      stagingRows: [
        tivRow({
          barcodeKind: "global_ean13",
          item_code: "7290119373048",
          item_name: "חלב תנובה 3%",
          normalized_name: "חלב תנובה 3%",
          quantity_unit: "יחידה",
          quantity_value: 1,
          store_code: "002",
        }),
        tivRow({
          barcodeKind: "global_ean13",
          item_code: "7290012345678",
          item_name: "דגני בוקר טיב טעם",
          normalized_name: "דגני בוקר טיב טעם",
          pack_count: 6,
          quantity_unit: "גרם",
          quantity_value: 500,
          store_code: "002",
        }),
      ],
    });
    const existingCanonicalPath = writeJson(tempRoot, "existing-canonical.json", {
      globalBarcodeAliases: [
        {
          canonicalProductId: "existing-canonical-advisory",
          normalizedAlias: "7290119373048",
          canonicalProduct: {
            manufacturer_name: "תנובה",
            normalized_name: "חלב תנובה",
            quantity_unit: "יחידה",
            quantity_value: 1,
          },
        },
        {
          canonicalProductId: "existing-canonical-hard-conflict",
          normalizedAlias: "7290012345678",
          canonicalProduct: {
            manufacturer_name: "fixture",
            normalized_name: "דגני בוקר",
            pack_count: 12,
            quantity_unit: "גרם",
            quantity_value: 250,
          },
        },
      ],
    });

    const result = spawnSync(
      process.execPath,
      [
        scriptPath,
        "--chain",
        "tiv_taam",
        "--fixture",
        fixturePath,
        "--existing-canonical-fixture",
        existingCanonicalPath,
        "--report-detail",
        "summary",
      ],
      {
        cwd: process.cwd(),
        encoding: "utf8",
        env: sanitizedEnv(),
      },
    );

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    const report = JSON.parse(result.stdout);
    expect(report).toMatchObject({
      chain: {
        chainCode: "7290873255550",
        chainKey: "tiv_taam",
      },
      counts: {
        accepted_existing_global_canonical: 1,
        blocked_global_barcode_structured_identity_conflict: 1,
      },
      reportDetail: "summary",
    });
    expect(report).not.toHaveProperty("acceptedCodes");
    expect(report).not.toHaveProperty("blockedCodes");
    expect(report.acceptedCodesSample).toEqual(expect.arrayContaining([
      expect.objectContaining({
        itemCode: "7290119373048",
        metadataDifferences: expect.arrayContaining(["normalized_name", "manufacturer_name"]),
        status: "accepted_existing_global_canonical",
        structuredIdentityConflicts: [],
      }),
    ]));
    expect(report.blockedCodesSample).toEqual([
      expect.objectContaining({
        conflicts: ["quantity_value", "pack_count"],
        itemCode: "7290012345678",
        metadataDifferences: expect.arrayContaining(["normalized_name", "quantity_value", "pack_count"]),
        status: "blocked_global_barcode_structured_identity_conflict",
        structuredIdentityConflicts: ["quantity_value", "pack_count"],
      }),
    ]);
  });

  it("classifies Yohananof source codes through the generic full-chain collision path", () => {
    const tempRoot = createTempRoot();
    const fixturePath = writeJson(tempRoot, "staging.json", {
      snapshot: { id: "fixture", snapshot_date: "2026-06-29" },
      stagingRows: [
        chainRow({
          barcodeKind: "global_ean13",
          chainCode: "7290803800003",
          chainKey: "yohananof",
          item_code: "7290119373048",
          item_name: "חלב תנובה",
          normalized_name: "חלב תנובה",
          store_code: "095",
        }),
        chainRow({
          barcodeKind: "chain_private",
          chainCode: "7290803800003",
          chainKey: "yohananof",
          item_code: "1502",
          item_name: "מלפפון",
          normalized_name: "מלפפון",
          store_code: "095",
        }),
        chainRow({
          barcodeKind: "weighted_internal",
          chainCode: "7290803800003",
          chainKey: "yohananof",
          isWeighted: true,
          item_code: "2000000000008",
          item_name: "עגבניה במשקל",
          normalized_name: "עגבניה במשקל",
          store_code: "095",
        }),
      ],
    });

    const result = spawnSync(
      process.execPath,
      [scriptPath, "--chain", "yohananof", "--fixture", fixturePath],
      {
        cwd: process.cwd(),
        encoding: "utf8",
        env: sanitizedEnv(),
      },
    );

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    const report = JSON.parse(result.stdout);
    expect(report).toMatchObject({
      chain: {
        chainCode: "7290803800003",
        chainKey: "yohananof",
      },
      counts: {
        accepted_chain_private: 1,
        accepted_global: 1,
        blocked_weighted_internal: 1,
      },
      status: "blocked_conflicts_present",
    });
  });

  it("ignores schema-unsupported existing-canonical fields in drift evidence", () => {
    const tempRoot = createTempRoot();
    const fixturePath = writeJson(tempRoot, "staging.json", {
      snapshot: { id: "fixture", snapshot_date: "2026-06-28" },
      stagingRows: [
        tivRow({
          barcodeKind: "global_ean13",
          item_code: "7290119373048",
          item_name: "חלב תנובה 3%",
          normalized_name: "חלב תנובה 3%",
          quantity_unit: "יחידה",
          quantity_value: 1,
          store_code: "002",
          unit_of_measure: "יחידה",
        }),
      ],
    });
    const existingCanonicalPath = writeJson(tempRoot, "existing-canonical.json", {
      globalBarcodeAliases: [
        {
          canonicalProductId: "existing-canonical-advisory",
          normalizedAlias: "7290119373048",
          canonicalProduct: {
            manufacturer_name: "fixture",
            normalized_name: "חלב תנובה 3%",
            quantity_unit: "יחידה",
            quantity_value: 1,
            unit_of_measure: "קג",
          },
        },
      ],
    });

    const result = spawnSync(
      process.execPath,
      [
        scriptPath,
        "--chain",
        "tiv_taam",
        "--fixture",
        fixturePath,
        "--existing-canonical-fixture",
        existingCanonicalPath,
      ],
      {
        cwd: process.cwd(),
        encoding: "utf8",
        env: sanitizedEnv(),
      },
    );

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    const report = JSON.parse(result.stdout);
    expect(report.counts).toMatchObject({
      accepted_existing_global_canonical: 1,
      blocked_global_barcode_structured_identity_conflict: 0,
    });
    expect(report.acceptedCodes).toEqual([
      expect.objectContaining({
        itemCode: "7290119373048",
        metadataDifferences: [],
        status: "accepted_existing_global_canonical",
        structuredIdentityConflicts: [],
      }),
    ]);
  });

  it("rejects DB-backed canonical checks against non-allowlisted databases before DB access", () => {
    const tempRoot = createTempRoot();
    const fixturePath = writeJson(tempRoot, "staging.json", {
      stagingRows: [
        row({
          barcodeKind: "global_ean13",
          item_code: "7290119373048",
          item_name: "חלב תנובה 3%",
          normalized_name: "חלב תנובה 3%",
          store_code: "001",
        }),
      ],
    });

    const result = spawnSync(
      process.execPath,
      [scriptPath, "--chain", "osher_ad", "--fixture", fixturePath, "--database-url", "postgresql:///meital_production"],
      {
        cwd: process.cwd(),
        encoding: "utf8",
        env: sanitizedEnv(),
      },
    );

    expect(result.status).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain('Refusing full-chain collision report DB read from database "meital_production"');
  });

  it("requires a local database URL when reading staged rows from a DB snapshot", () => {
    const result = spawnSync(
      process.execPath,
      [scriptPath, "--chain", "tiv_taam", "--staging-import-snapshot-id", "58"],
      {
        cwd: process.cwd(),
        encoding: "utf8",
        env: sanitizedEnv(),
      },
    );

    expect(result.status).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain("--staging-import-snapshot-id requires --database-url.");
  });

  it("rejects DB-backed staged-row reads against non-allowlisted databases before DB access", () => {
    const result = spawnSync(
      process.execPath,
      [
        scriptPath,
        "--chain",
        "tiv_taam",
        "--staging-import-snapshot-id",
        "58",
        "--database-url",
        "postgresql:///meital_production",
      ],
      {
        cwd: process.cwd(),
        encoding: "utf8",
        env: sanitizedEnv(),
      },
    );

    expect(result.status).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain('Refusing full-chain collision report DB read from database "meital_production"');
  });

  it("declares the DB-backed canonical alias query used by local collision reports", () => {
    const scriptSource = readFileSync(scriptPath, "utf8");

    expect(scriptSource).toContain("FROM product_aliases");
    expect(scriptSource).toContain("JOIN canonical_products");
    expect(scriptSource).toContain("FROM staging_price_rows");
    expect(scriptSource).toContain("raw->>'pack_count'");
    expect(scriptSource).toContain("--staging-import-snapshot-id");
    expect(scriptSource).toContain("alias_creation_method = 'barcode_global'");
  });
});

function createTempRoot() {
  const tempRoot = mkdtempSync(path.join(tmpdir(), "meital-full-chain-collisions-"));
  tempRoots.push(tempRoot);
  return tempRoot;
}

function writeJson(tempRoot: string, fileName: string, value: unknown) {
  const filePath = path.join(tempRoot, fileName);
  writeFileSync(filePath, JSON.stringify(value), "utf8");
  return filePath;
}

function row(overrides: Record<string, unknown>) {
  const barcodeKind = String(overrides.barcodeKind ?? "chain_private");
  const isWeighted = overrides.isWeighted === true;
  return {
    chain_code: "7290103152017",
    chain_key: "osher_ad",
    code_classification: {
      barcodeKind,
      isGlobalBarcode: barcodeKind === "global_ean13" || barcodeKind === "global_upca",
      isWeighted,
    },
    item_code: overrides.item_code,
    item_name: overrides.item_name,
    item_price: 8.9,
    manufacturer_name: "fixture",
    normalized_name: overrides.normalized_name,
    price_update_date: "2026-06-27",
    quantity_unit: "יחידה",
    quantity_value: 1,
    raw: {
      code_classification: {
        barcodeKind,
        isGlobalBarcode: barcodeKind === "global_ean13" || barcodeKind === "global_upca",
        isWeighted,
      },
      sub_chain_id: "001",
    },
    snapshot_date: "2026-06-27",
    source_file: `PriceFull7290103152017-001-${overrides.store_code}-20260627140501.gz`,
    source_row_ref: `fixture#${overrides.item_code}`,
    store_code: overrides.store_code,
    sub_chain_id: "001",
    unit_of_measure: overrides.unit_of_measure ?? "יחידה",
    unit_price: 8.9,
  };
}

function tivRow(overrides: Record<string, unknown>) {
  const barcodeKind = String(overrides.barcodeKind ?? "chain_private");
  const isWeighted = overrides.isWeighted === true;
  return {
    chain_code: "7290873255550",
    chain_key: "tiv_taam",
    code_classification: {
      barcodeKind,
      isGlobalBarcode: barcodeKind === "global_ean13" || barcodeKind === "global_upca",
      isWeighted,
    },
    item_code: overrides.item_code,
    item_name: overrides.item_name,
    item_price: 8.9,
    manufacturer_name: "fixture",
    normalized_name: overrides.normalized_name,
    pack_count: overrides.pack_count,
    price_update_date: "2026-06-28",
    quantity_unit: overrides.quantity_unit ?? "יחידה",
    quantity_value: overrides.quantity_value ?? 1,
    raw: {
      code_classification: {
        barcodeKind,
        isGlobalBarcode: barcodeKind === "global_ean13" || barcodeKind === "global_upca",
        isWeighted,
      },
      normalized_name: overrides.normalized_name,
      snapshot_date: "2026-06-28",
      sub_chain_id: "000",
    },
    snapshot_date: "2026-06-28",
    source_file: `PriceFull7290873255550-000-${overrides.store_code}-20260628-004004.gz`,
    source_row_ref: `fixture#${overrides.item_code}`,
    store_code: overrides.store_code,
    sub_chain_id: "000",
    unit_of_measure: "יחידה",
    unit_price: 8.9,
  };
}

function chainRow(overrides: Record<string, unknown>) {
  const barcodeKind = String(overrides.barcodeKind ?? "chain_private");
  const isWeighted = overrides.isWeighted === true;
  const chainKey = String(overrides.chainKey);
  const chainCode = String(overrides.chainCode);
  const storeCode = String(overrides.store_code);
  return {
    chain_code: chainCode,
    chain_key: chainKey,
    code_classification: {
      barcodeKind,
      isGlobalBarcode: barcodeKind === "global_ean13" || barcodeKind === "global_upca",
      isWeighted,
    },
    item_code: overrides.item_code,
    item_name: overrides.item_name,
    item_price: 8.9,
    manufacturer_name: "fixture",
    normalized_name: overrides.normalized_name,
    price_update_date: "2026-06-29",
    quantity_unit: "יחידה",
    quantity_value: 1,
    raw: {
      code_classification: {
        barcodeKind,
        isGlobalBarcode: barcodeKind === "global_ean13" || barcodeKind === "global_upca",
        isWeighted,
      },
      snapshot_date: "2026-06-29",
    },
    snapshot_date: "2026-06-29",
    source_file: `price_full_file_${chainKey}.csv`,
    source_row_ref: `fixture#${overrides.item_code}`,
    store_code: storeCode,
    sub_chain_id: "001",
    unit_of_measure: "יחידה",
    unit_price: 8.9,
  };
}

function sanitizedEnv() {
  const env = { ...process.env };
  delete env.DATABASE_URL;
  delete env.TEST_DATABASE_URL;
  delete env.DATABASE_SSL;
  delete env.DATABASE_SSL_CA;
  delete env.DATABASE_SSL_INSECURE;
  delete env.PGSSLMODE;
  return env;
}
