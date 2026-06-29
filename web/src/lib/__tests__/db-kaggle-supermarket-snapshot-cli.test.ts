import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const scriptPath = path.join(process.cwd(), "scripts/db/stage-kaggle-supermarket-snapshot.mjs");
const tempRoots: string[] = [];

afterEach(() => {
  for (const tempRoot of tempRoots.splice(0)) {
    rmSync(tempRoot, { force: true, recursive: true });
  }
});

describe("Kaggle supermarket snapshot staging CLI", () => {
  it("streams selected chain CSVs from a zip into staging-shaped rows", () => {
    const tempRoot = createTempRoot();
    const zipPath = path.join(tempRoot, "israeli-supermarkets-2024.zip");
    writeFileSync(
      zipPath,
      zipEntries({
        "price_full_file_yohananof.csv": buildCsv(
          [
            "found_folder",
            "file_name",
            "chainid",
            "subchainid",
            "storeid",
            "bikoretno",
            "priceupdatedate",
            "itemcode",
            "itemtype",
            "itemname",
            "manufacturername",
            "manufacturecountry",
            "manufactureritemdescription",
            "unitqty",
            "quantity",
            "unitofmeasure",
            "bisweighted",
            "qtyinpackage",
            "itemprice",
            "unitofmeasureprice",
            "allowdiscount",
            "itemstatus",
            "itemid",
            "priceupdatetime",
            "lastsaledatetime",
            "manufacturename",
            "manufactureitemdescription",
          ],
          [
            [
              "app_data/dumps/Yohananof",
              "PriceFull7290803800003-095-202606280010.xml",
              "7290803800003",
              "001",
              "095",
              "3",
              "2026-06-28 00:10:00",
              "7290119373048",
              "1",
              "חלב תנובה",
              "תנובה",
              "ישראל",
              "חלב תנובה",
              "יחידה",
              "1",
              "יחידה",
              "0",
              "1",
              "8.90",
              "8.9000",
              "1",
              "1",
              "10",
              "2026-06-28 00:10:00",
              "",
              "",
              "",
            ],
            [
              "",
              "",
              "",
              "",
              "",
              "",
              "",
              "1502",
              "",
              "מלפפון",
              "לא ידוע",
              "",
              "מלפפון",
              "קג",
              "1",
              "קג",
              "0",
              "",
              "5.50",
              "5.5000",
              "1",
              "1",
              "11",
              "",
              "",
              "",
              "",
            ],
          ],
        ),
        "promo_full_file_yohananof.csv": buildCsv(
          [
            "found_folder",
            "file_name",
            "chainid",
            "subchainid",
            "storeid",
            "bikoretno",
            "promotionid",
            "promotiondescription",
            "promotionupdatedate",
            "promotionstartdate",
            "promotionstarthour",
            "promotionenddate",
            "promotionendhour",
            "rewardtype",
            "allowmultiplediscounts",
            "isweightedpromo",
            "additionalrestrictions",
            "minqty",
            "discountedprice",
            "discountedpricepermida",
            "minnoofitemofered",
            "promotionitems",
            "clubs",
            "weightunit",
            "maxqty",
            "minpurchaseamnt",
            "remarks",
            "discountrate",
            "discounttype",
            "promotionupdatetime",
            "promotionstartdatetime",
            "promotionenddatetime",
            "promotiondays",
            "redemptionlimit",
            "minnoofitemoffered",
            "clubid",
            "isgiftitem",
            "additionaliscoupon",
            "groups",
          ],
          [
            [
              "app_data/dumps/Yohananof",
              "PromoFull7290803800003-095-202606280010.xml",
              "7290803800003",
              "001",
              "095",
              "3",
              "promo-safe",
              "חלב במבצע",
              "2026-06-28 00:10",
              "2026-06-28",
              "00:00:00",
              "2026-06-30",
              "23:59:00",
              "1",
              "0",
              "0",
              "",
              "1",
              "7.90",
              "",
              "1",
              '{"item":{"itemcode":"7290119373048","itemtype":"1","isgiftitem":"0"}}',
              '{"clubid":"0"}',
              "",
              "",
              "",
              "",
              "",
              "",
              "2026-06-28 00:10:00",
              "2026-06-28 00:00:00",
              "2026-06-30 23:59:00",
              "",
              "",
              "",
              "0",
              "0",
              "0",
              "",
            ],
          ],
        ),
        "store_file_yohananof.csv": buildCsv(
          [
            "found_folder",
            "file_name",
            "chainid",
            "chainname",
            "lastupdatedate",
            "lastupdatetime",
            "subchainid",
            "subchainname",
            "storeid",
            "bikoretno",
            "storetype",
            "storename",
            "address",
            "city",
            "zipcode",
          ],
          [
            [
              "app_data/dumps/Yohananof",
              "Stores7290803800003-000-20260628-010000.xml",
              "7290803800003",
              "מ. יוחננוף ובניו",
              "2026-06-28",
              "01:00:00.817",
              "001",
              "1",
              "095",
              "6",
              "1",
              "יוחננוף מפוח",
              "רחוב המפוח 11, אזור התעשיה",
              "0",
              "0000000",
            ],
          ],
        ),
        "yohananof_price_full_file.json": JSON.stringify({
          _metadata: { last_modified: "2026-06-29T11:51:44.182278+03:00" },
          events: [{ file_name: "PriceFull7290803800003-095-202606280010.xml", row_count: 2 }],
        }),
      }),
    );

    const result = runScript([
      "--zip",
      zipPath,
      "--chain",
      "yohananof",
      "--include-promos",
      "--include-stores",
      "--report-detail",
      "full",
    ]);

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    const report = JSON.parse(result.stdout);
    expect(report).toMatchObject({
      artifactKind: "kaggle_supermarket_snapshot_staging_report",
      chain: {
        chainCode: "7290803800003",
        chainKey: "yohananof",
        priceFullFile: "price_full_file_yohananof.csv",
      },
      counts: {
        metadata_files: 1,
        price_rows_seen: 2,
        promo_rows: 1,
        safe_promo_rows: 1,
        staging_rows: 2,
        store_rows_seen: 1,
        stores: 1,
      },
      inputRefs: {
        input_type: "kaggle_zip_snapshot",
      },
      mode: "read-only",
      status: "read_only_valid",
    });
    expect(report.stagingRows).toEqual([
      expect.objectContaining({
        chain_key: "yohananof",
        item_code: "7290119373048",
        item_name: "חלב תנובה",
        item_price: 8.9,
        snapshot_date: "2026-06-28",
        source_file: "price_full_file_yohananof.csv",
        source_row_ref: "price_full_file_yohananof.csv#row=2&ItemCode=7290119373048",
        store_code: "095",
        raw: expect.objectContaining({
          store_metadata: expect.objectContaining({
            address: "רחוב המפוח 11, אזור התעשיה",
            city: null,
            raw_city: "0",
            store_id: "095",
            store_name: "יוחננוף מפוח",
          }),
        }),
      }),
      expect.objectContaining({
        item_code: "1502",
        item_name: "מלפפון",
        source_row_ref: "price_full_file_yohananof.csv#row=3&ItemCode=1502",
        store_code: "095",
      }),
    ]);
    expect(report.promoRows).toEqual([
      expect.objectContaining({
        item_code: "7290119373048",
        promotion_id: "promo-safe",
        safe_promo_min_qty: 1,
        safe_promo_unit_price: 7.9,
        safety_status: "safe_effective_price",
        store_code: "095",
      }),
    ]);
    expect(report.metadataFiles[0]).toMatchObject({
      file_name: "yohananof_price_full_file.json",
      last_modified: "2026-06-29T11:51:44.182278+03:00",
    });
  });

  it("fails clearly when a configured chain file is missing from the zip", () => {
    const tempRoot = createTempRoot();
    const zipPath = path.join(tempRoot, "missing.zip");
    writeFileSync(zipPath, zipEntries({ "index.json": "{}" }));

    const result = runScript(["--zip", zipPath, "--chain", "victory"]);

    expect(result.status).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain("Missing required Kaggle zip entry price_full_file_victory_new_source.csv");
  });

  it("parses PriceFull CSVs that use itemnm instead of itemname", () => {
    const tempRoot = createTempRoot();
    const zipPath = path.join(tempRoot, "zol.zip");
    writeFileSync(
      zipPath,
      zipEntries({
        "price_full_file_zol_vebegadol.csv": buildCsv(
          [
            "found_folder",
            "file_name",
            "chainid",
            "subchainid",
            "storeid",
            "bikoretno",
            "priceupdatedate",
            "itemcode",
            "itemtype",
            "itemnm",
            "manufacturername",
            "manufacturecountry",
            "manufactureritemdescription",
            "unitqty",
            "quantity",
            "unitofmeasure",
            "bisweighted",
            "qtyinpackage",
            "itemprice",
            "unitofmeasureprice",
            "allowdiscount",
            "itemstatus",
          ],
          [
            [
              "app_data/dumps/ZolVeBegadol",
              "PriceFull7290058173198-028-202606280501.xml",
              "7290058173198",
              "1",
              "28",
              "6",
              "2026-06-26 18:23:00",
              "14",
              "",
              "חלה רגילה",
              "",
              "",
              "חלה רגילה",
              "גרם",
              "500",
              "100 גרם",
              "",
              "",
              "6.60",
              "6.6000",
              "",
              "",
            ],
          ],
        ),
      }),
    );

    const result = runScript([
      "--zip",
      zipPath,
      "--chain",
      "zol_vebegadol",
      "--skip-stores",
      "--report-detail",
      "full",
    ]);

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    const report = JSON.parse(result.stdout);
    expect(report.counts).toMatchObject({
      price_rows_seen: 1,
      staging_rows: 1,
    });
    expect(report.stagingRows[0]).toMatchObject({
      item_code: "14",
      item_name: "חלה רגילה",
      snapshot_date: "2026-06-28",
      store_code: "28",
    });
  });
});

function runScript(args: string[]) {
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
    env,
  });
}

function createTempRoot() {
  const tempRoot = mkdtempSync(path.join(tmpdir(), "meital-kaggle-staging-"));
  tempRoots.push(tempRoot);
  return tempRoot;
}

function buildCsv(headers: string[], rows: string[][]) {
  return [
    headers.map(csvCell).join(","),
    ...rows.map((row) => row.map(csvCell).join(",")),
  ].join("\n");
}

function csvCell(value: string) {
  if (!/[",\n\r]/u.test(value)) return value;
  return `"${value.replace(/"/gu, '""')}"`;
}

function zipEntries(entries: Record<string, string>) {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const [fileName, text] of Object.entries(entries)) {
    const name = Buffer.from(fileName);
    const data = Buffer.from(text, "utf8");
    const crc = crc32(data);
    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0, 6);
    localHeader.writeUInt16LE(0, 8);
    localHeader.writeUInt32LE(0, 10);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(data.length, 18);
    localHeader.writeUInt32LE(data.length, 22);
    localHeader.writeUInt16LE(name.length, 26);
    localHeader.writeUInt16LE(0, 28);
    localParts.push(localHeader, name, data);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0, 8);
    centralHeader.writeUInt16LE(0, 10);
    centralHeader.writeUInt32LE(0, 12);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(data.length, 20);
    centralHeader.writeUInt32LE(data.length, 24);
    centralHeader.writeUInt16LE(name.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);
    centralParts.push(centralHeader, name);
    offset += localHeader.length + name.length + data.length;
  }

  const central = Buffer.concat(centralParts);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(Object.keys(entries).length, 8);
  end.writeUInt16LE(Object.keys(entries).length, 10);
  end.writeUInt32LE(central.length, 12);
  end.writeUInt32LE(offset, 16);
  end.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, central, end]);
}

function crc32(buffer: Buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let index = 0; index < 8; index += 1) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}
