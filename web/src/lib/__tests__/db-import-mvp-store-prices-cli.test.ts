import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";

const webRoot = process.cwd();
const repoRoot = path.join(webRoot, "..");
const importScript = path.join(webRoot, "scripts/db/import-mvp-store-prices.mjs");
const seedApprovalPath = path.join(repoRoot, "docs/data/mvp-2chain-seed-import-approval.json");
const fixturePath = path.join(repoRoot, "docs/data/mvp-canonical-seed-fixture.json");

interface FixtureSourceProductRow {
  canonical_key: string;
  chain_key: "shufersal" | "rami_levy";
  source_item_code: string;
  source_item_name: string;
}

interface Fixture {
  source_product_rows: FixtureSourceProductRow[];
}

function dbScriptEnv(overrides: Record<string, string | undefined> = {}) {
  const env = { ...process.env };

  delete env.ALLOW_DB_RESET;
  delete env.DATABASE_SSL;
  delete env.DATABASE_SSL_CA;
  delete env.DATABASE_SSL_INSECURE;
  delete env.DATABASE_URL;
  delete env.PGSSLMODE;
  delete env.TEST_DATABASE_URL;

  return {
    ...env,
    ...overrides,
  };
}

function runImportScript(args: string[], env: Record<string, string | undefined> = {}) {
  return spawnSync(process.execPath, [importScript, ...args], {
    cwd: webRoot,
    encoding: "utf8",
    env: dbScriptEnv(env),
  });
}

function withPriceSourceDir<T>(
  options: { omitCode?: string } = {},
  callback: (sourceDir: string) => T,
): T {
  const sourceDir = mkdtempSync(path.join(tmpdir(), "mvp-store-prices-"));

  try {
    const fixture = JSON.parse(readFileSync(fixturePath, "utf8")) as Fixture;
    const shufersalRows = fixture.source_product_rows.filter(
      (row) => row.chain_key === "shufersal" && row.source_item_code !== options.omitCode,
    );
    const ramiRows = fixture.source_product_rows.filter(
      (row) => row.chain_key === "rami_levy" && row.source_item_code !== options.omitCode,
    );

    writeFileSync(
      path.join(sourceDir, "PriceFull7290027600007-007-179-20260615-125709.gz"),
      gzipSync(buildPriceFullXml("ChainID", "StoreID", "7290027600007", "179", shufersalRows)),
    );
    writeFileSync(
      path.join(sourceDir, "PriceFull7290058140886-055-202606160010.gz"),
      gzipSync(buildPriceFullXml("ChainId", "StoreId", "7290058140886", "055", ramiRows)),
    );

    return callback(sourceDir);
  } finally {
    rmSync(sourceDir, { recursive: true, force: true });
  }
}

function buildPriceFullXml(
  chainTag: string,
  storeTag: string,
  chainCode: string,
  storeId: string,
  rows: FixtureSourceProductRow[],
) {
  return `
    <Root>
      <${chainTag}>${chainCode}</${chainTag}>
      <${storeTag}>${storeId}</${storeTag}>
      <Items>
        ${rows.map((row, index) => buildItemXml(row, index)).join("\n")}
      </Items>
    </Root>
  `;
}

function buildItemXml(row: FixtureSourceProductRow, index: number) {
  const price = (5 + index / 10).toFixed(2);

  return `
    <Item>
      <PriceUpdateDate>2026-06-15 10:00:00</PriceUpdateDate>
      <PriceUpdateTime>2026-06-15T10:00:00</PriceUpdateTime>
      <ItemCode>${row.source_item_code}</ItemCode>
      <ItemName>${row.source_item_name}</ItemName>
      <ManufacturerName>fixture</ManufacturerName>
      <ManufactureName>fixture</ManufactureName>
      <UnitQty>unit</UnitQty>
      <Quantity>1.00</Quantity>
      <UnitOfMeasure>1 unit</UnitOfMeasure>
      <ItemPrice>${price}</ItemPrice>
      <UnitOfMeasurePrice>${price}</UnitOfMeasurePrice>
    </Item>
  `;
}

describe("MVP store-price import CLI guardrails", () => {
  it("parses all selected price rows in dry-run mode without database access", () => {
    withPriceSourceDir({}, (sourceDir) => {
      const result = runImportScript([
        "--dry-run",
        "--format=json",
        "--price-source-dir",
        sourceDir,
      ]);

      expect(result.status).toBe(0);
      expect(result.stderr).toBe("");

      const report = JSON.parse(result.stdout) as {
        artifactKind: string;
        capabilityFlags: Record<string, boolean>;
        databaseCounts: Record<string, number>;
        mode: string;
        plannedCounts: Record<string, number>;
        sourceFiles: Array<{ fileName: string; itemCount: number; snapshotDate: string }>;
        status: string;
      };

      expect(report).toMatchObject({
        artifactKind: "mvp_store_price_import_result",
        mode: "dry-run",
        status: "dry_run_valid",
        plannedCounts: {
          selected_source_products: 18,
          source_files: 2,
          store_prices: 18,
          import_snapshots: 1,
        },
        databaseCounts: {
          selected_source_products: 18,
          source_files: 2,
          store_prices: 18,
          import_snapshots: 1,
        },
        capabilityFlags: {
          activeAliasesPromoted: false,
          livePriceComparisonReady: false,
          liveProofReady: false,
          runtimeMatchingEnabled: false,
          storePricesAvailable: true,
          storePricesWritten: false,
        },
      });
      expect(report.sourceFiles).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            fileName: "PriceFull7290027600007-007-179-20260615-125709.gz",
            itemCount: 10,
            snapshotDate: "2026-06-15",
          }),
          expect.objectContaining({
            fileName: "PriceFull7290058140886-055-202606160010.gz",
            itemCount: 10,
            snapshotDate: "2026-06-16",
          }),
        ]),
      );
    });
  });

  it("does not require rows for products excluded from the first live price proof", () => {
    withPriceSourceDir({ omitCode: "7290000047621" }, (sourceDir) => {
      const result = runImportScript([
        "--dry-run",
        "--format=json",
        "--price-source-dir",
        sourceDir,
      ]);

      expect(result.status).toBe(0);
      const report = JSON.parse(result.stdout) as {
        databaseCounts: Record<string, number>;
        plannedCounts: Record<string, number>;
      };
      expect(report.plannedCounts.store_prices).toBe(18);
      expect(report.databaseCounts.store_prices).toBe(18);
    });
  });

  it("fails closed when a selected source product is absent from a price file", () => {
    withPriceSourceDir({ omitCode: "7290004131074" }, (sourceDir) => {
      const result = runImportScript([
        "--dry-run",
        "--format=json",
        "--price-source-dir",
        sourceDir,
      ]);

      expect(result.status).toBe(1);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain("Missing selected price rows");
      expect(result.stderr).toContain("7290004131074");
    });
  });

  it("fails write mode before live portal reads when no database target is configured", () => {
    const result = runImportScript([]);

    expect(result.status).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain(
      "Set TEST_DATABASE_URL or DATABASE_URL before running MVP store-price import.",
    );
  });

  it("rejects the non-price seed approval artifact", () => {
    const result = runImportScript(["--dry-run", "--approval", seedApprovalPath]);

    expect(result.status).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain(
      "Unsupported store-price approval artifact: expected mvp_store_price_import_approval.",
    );
  });
});
