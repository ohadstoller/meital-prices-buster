import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { gzipSync } from "node:zlib";
import { afterEach, describe, expect, it } from "vitest";

const scriptPath = path.join(process.cwd(), "scripts/db/stage-official-catalog.mjs");
const tempRoots: string[] = [];

afterEach(() => {
  for (const tempRoot of tempRoots.splice(0)) {
    rmSync(tempRoot, { force: true, recursive: true });
  }
});

describe("official catalog staging CLI", () => {
  it("builds a read-only staging report with normalized rows, warnings, and blocked capabilities", () => {
    const tempRoot = createTempRoot();
    const officialSourceEvidencePath = writeJson(tempRoot, "official-source-evidence.json", {
      source_files: [
        {
          chain_key: "shufersal",
          chain_code: "7290027600007",
          external_store_id: "179",
          file_name: "PriceFull7290027600007-007-179-20260618-030000.gz",
          snapshot_date: "2026-06-18",
          rows: [
            {
              item_code: "7290119373048",
              item_name: "חלב, תנובה 3%",
              price: "8.90",
              price_update_date: "2026-06-18 03:00:00",
              quantity: "1",
              quantity_unit: "יחידה",
            },
            {
              item_code: "884912129512",
              item_name: "דגני בוקר קוקו פבלס 311 גרם",
              price: 21.9,
              price_update_date: "20260618",
              quantity: "0",
            },
            {
              item_code: "2000000000008",
              item_name: "עגבניה במשקל",
              price: 4.8,
              price_update_date: "2026-06-18",
            },
            {
              item_code: "12345",
              item_name: "קוד פרטי",
              price: 5.5,
              price_update_date: "2026-06-18",
            },
            {
              item_code: "7290119373049",
              item_name: "ברקוד שגוי",
              price: 7.1,
              price_update_date: "2026-06-18",
            },
            {
              item_code: "7290119373048",
              item_name: "חלב כפול",
              price: 8.95,
              price_update_date: "2026-06-18",
            },
            {
              item_code: "7290000000001",
              item_name: "מחיר לא תקין",
              price: "not-a-price",
              price_update_date: "2026-06-18",
            },
            {
              item_code: "77777",
              item_name: "תאריך לא תקין",
              price: 3.5,
              price_update_date: "18/06/2026",
            },
          ],
        },
      ],
    });

    const result = runScript(["--official-source-evidence", officialSourceEvidencePath]);

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");

    const report = JSON.parse(result.stdout);
    expect(report).toMatchObject({
      artifactKind: "official_catalog_staging_report",
      mode: "read-only",
      status: "read_only_valid",
      capabilityFlags: {
        aliasActivationAllowed: false,
        canonicalWritesAllowed: false,
        fuzzyMatchingAllowed: false,
        liveProofPromoted: false,
        productAliasesWritten: false,
        sourceProductsWritten: false,
        sourceTruthWritesAllowed: false,
        stagingRowsWritten: false,
        storePricesWritten: false,
      },
      counts: {
        duplicate_rows: 1,
        source_files: 1,
        source_rows_seen: 8,
        staging_rows: 5,
        warnings: 4,
        code_kind_counts: {
          chain_private: 1,
          global_ean13: 1,
          global_upca: 1,
          invalid: 1,
          weighted_internal: 1,
        },
      },
    });
    expect(report.stagingRows[0]).toMatchObject({
      item_code: "7290119373048",
      item_name: "חלב, תנובה 3%",
      normalized_name: "חלב תנובה 3%",
      source_row_ref:
        "PriceFull7290027600007-007-179-20260618-030000.gz#row=1&ItemCode=7290119373048",
    });
    expect(report.stagingRows[1]).toMatchObject({
      item_code: "884912129512",
      quantity_value: null,
    });
    expect(report.warnings.map((warning: { reason: string }) => warning.reason)).toEqual([
      "invalid_quantity_value:0",
      "duplicate_chain_store_item_source_snapshot",
      "invalid_item_price:not-a-price",
      "invalid_price_update_date:18/06/2026",
    ]);
  });

  it("parses local PriceFull gzip files into staging-shaped rows without database access", () => {
    const tempRoot = createTempRoot();
    const sourceDir = path.join(tempRoot, "prices");
    rmSync(sourceDir, { force: true, recursive: true });
    mkdirSourceDir(sourceDir);
    writeFileSync(
      path.join(sourceDir, "PriceFull7290027600007-007-179-20260618-030000.gz"),
      gzipSync(
        buildPriceFullXml({
          chainCode: "7290027600007",
          itemCode: "7290119373048",
          itemName: "דגני בוקר",
          price: "12.30",
          storeId: "179",
        }),
      ),
    );

    const result = runScript(["--price-source-dir", sourceDir]);

    expect(result.status).toBe(0);
    const report = JSON.parse(result.stdout);
    expect(report).toMatchObject({
      inputRefs: {
        input_type: "price_source_dir",
      },
      counts: {
        source_files: 1,
        source_rows_seen: 1,
        staging_rows: 1,
      },
    });
    expect(report.stagingRows[0]).toMatchObject({
      chain_key: "shufersal",
      item_code: "7290119373048",
      item_price: 12.3,
      store_code: "179",
    });
  });

  it("can emit a compact summary report without embedding every staging row", () => {
    const tempRoot = createTempRoot();
    const sourceDir = path.join(tempRoot, "prices");
    rmSync(sourceDir, { force: true, recursive: true });
    mkdirSourceDir(sourceDir);
    writeFileSync(
      path.join(sourceDir, "PriceFull7290027600007-007-179-20260618-030000.gz"),
      gzipSync(
        buildPriceFullXml({
          chainCode: "7290027600007",
          itemCode: "7290119373048",
          itemName: "דגני בוקר",
          price: "12.30",
          storeId: "179",
        }),
      ),
    );

    const result = runScript(["--price-source-dir", sourceDir, "--report-detail", "summary"]);

    expect(result.status).toBe(0);
    const report = JSON.parse(result.stdout);
    expect(report).not.toHaveProperty("stagingRows");
    expect(report).toMatchObject({
      reportDetail: "summary",
      stagingRowsOmitted: 1,
      stagingRowsSample: [
        {
          item_code: "7290119373048",
          item_price: 12.3,
        },
      ],
    });
  });

  it("requires an explicit database target before staging write mode", () => {
    const tempRoot = createTempRoot();
    const officialSourceEvidencePath = writeJson(tempRoot, "official-source-evidence.json", {
      source_files: [
        {
          chain_key: "rami_levy",
          chain_code: "7290058140886",
          external_store_id: "055",
          file_name: "PriceFull7290058140886-055-202606181800.gz",
          rows: [
            {
              item_code: "884912129512",
              item_name: "דגני בוקר",
              price: 21.9,
              price_update_date: "2026-06-18",
            },
          ],
        },
      ],
    });

    const result = runScript(["--official-source-evidence", officialSourceEvidencePath, "--write-staging"], {
      DATABASE_URL: undefined,
      TEST_DATABASE_URL: undefined,
    });

    expect(result.status).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain(
      "Set TEST_DATABASE_URL or DATABASE_URL before running official catalog staging write mode.",
    );
  });
});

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

function createTempRoot() {
  const tempRoot = mkdtempSync(path.join(tmpdir(), "meital-catalog-staging-"));
  tempRoots.push(tempRoot);
  return tempRoot;
}

function writeJson(tempRoot: string, fileName: string, value: unknown) {
  const filePath = path.join(tempRoot, fileName);
  writeFileSync(filePath, JSON.stringify(value), "utf8");
  return filePath;
}

function mkdirSourceDir(sourceDir: string) {
  mkdirSync(sourceDir, { recursive: true });
}

function buildPriceFullXml({
  chainCode,
  itemCode,
  itemName,
  price,
  storeId,
}: {
  chainCode: string;
  itemCode: string;
  itemName: string;
  price: string;
  storeId: string;
}) {
  return `
    <Root>
      <ChainID>${chainCode}</ChainID>
      <StoreID>${storeId}</StoreID>
      <Items>
        <Item>
          <PriceUpdateDate>2026-06-18 03:00:00</PriceUpdateDate>
          <ItemCode>${itemCode}</ItemCode>
          <ItemName>${itemName}</ItemName>
          <ManufacturerName>fixture</ManufacturerName>
          <UnitQty>יחידה</UnitQty>
          <Quantity>1.00</Quantity>
          <UnitOfMeasure>1 unit</UnitOfMeasure>
          <ItemPrice>${price}</ItemPrice>
          <UnitOfMeasurePrice>${price}</UnitOfMeasurePrice>
        </Item>
      </Items>
    </Root>
  `;
}
