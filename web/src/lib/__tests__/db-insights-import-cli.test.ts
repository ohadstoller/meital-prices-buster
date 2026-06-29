import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const scriptPath = path.join(process.cwd(), "scripts/db/import-insights.mjs");
const tempRoots: string[] = [];

afterEach(() => {
  for (const tempRoot of tempRoots.splice(0)) {
    rmSync(tempRoot, { force: true, recursive: true });
  }
});

describe("insight import CLI", () => {
  it("dry-runs a Google Sheet CSV export with exact, broad-only, and ambiguous insight rows", () => {
    const tempRoot = mkdtempSync(path.join(tmpdir(), "meital-insights-"));
    tempRoots.push(tempRoot);
    const csvPath = path.join(tempRoot, "insights.csv");
    writeFileSync(csvPath, buildCsvFixture(), "utf8");

    const result = spawnSync(process.execPath, [
      scriptPath,
      "--source-csv",
      csvPath,
      "--report-detail",
      "full",
    ], {
      cwd: process.cwd(),
      encoding: "utf8",
      env: {
        ...process.env,
        DATABASE_URL: undefined,
        TEST_DATABASE_URL: undefined,
      },
    });

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    const report = JSON.parse(result.stdout);
    expect(report).toMatchObject({
      artifactKind: "insight_import_report",
      mode: "dry-run",
      source: {
        spreadsheetId: "1yhM3kNsH3lff49xxgHwI9SoDwLhyMTv32aBhNkOF0Gs",
        sheetName: "Sheet1",
        range: "A:L",
      },
      counts: {
        acceptedRows: 3,
        blockedAmbiguousRows: 1,
        broadMatchOnlyRows: 2,
        exactBarcodeRows: 1,
        sourceRows: 4,
      },
      capabilityFlags: {
        customerFacingPriceClaimsWritten: false,
        fuzzyPriceMatchingEnabled: false,
        storePricesWritten: false,
      },
    });
    expect(report.acceptedRows).toEqual([
      expect.objectContaining({
        product_barcode: "7290005287206",
        product_name: "שימורי טונה סטארקיסט",
        source_key: "sheet1:barcode:7290005287206",
      }),
      expect.objectContaining({
        product_barcode: null,
        product_name: "קפה נמס עלית",
        source_key: "sheet1:broad:קפה-נמס-עלית",
      }),
      expect.objectContaining({
        product_barcode: null,
        product_name: "פסטה אסם",
        source_key: "sheet1:broad:פסטה-אסם",
      }),
    ]);
    expect(report.blockedRows).toEqual([
      expect.objectContaining({
        product_name: "פסטה אסם",
        reason: "duplicate_broad_match_key",
      }),
    ]);
  });

  it("does not resolve canonical insight imports from review-only aliases", () => {
    const source = readFileSync(scriptPath, "utf8");

    expect(source).not.toContain("product_aliases");
    expect(source).toContain("source_products.barcode_kind IN ('global_ean13', 'global_upca')");
    expect(source).toContain("JOIN store_prices");
  });

  it("requires an explicit database URL before write or verify modes", () => {
    const tempRoot = mkdtempSync(path.join(tmpdir(), "meital-insights-"));
    tempRoots.push(tempRoot);
    const csvPath = path.join(tempRoot, "insights.csv");
    writeFileSync(csvPath, buildCsvFixture(), "utf8");

    const result = spawnSync(process.execPath, [
      scriptPath,
      "--source-csv",
      csvPath,
      "--write",
    ], {
      cwd: process.cwd(),
      encoding: "utf8",
      env: {
        ...process.env,
        DATABASE_URL: "postgresql://prod.example.com/meital_production",
        TEST_DATABASE_URL: undefined,
      },
    });

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("Pass --database-url explicitly");
  });

  it("rejects non-local write targets before connecting", () => {
    const tempRoot = mkdtempSync(path.join(tmpdir(), "meital-insights-"));
    tempRoots.push(tempRoot);
    const csvPath = path.join(tempRoot, "insights.csv");
    writeFileSync(csvPath, buildCsvFixture(), "utf8");

    const result = spawnSync(process.execPath, [
      scriptPath,
      "--source-csv",
      csvPath,
      "--write",
      "--database-url",
      "postgresql://prod.example.com/meital_local_shadow",
    ], {
      cwd: process.cwd(),
      encoding: "utf8",
    });

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("Refusing to import insights into a non-local database");
  });

  it("refuses to deactivate all Sheet1 insights from an empty import by default", () => {
    const tempRoot = mkdtempSync(path.join(tmpdir(), "meital-insights-"));
    tempRoots.push(tempRoot);
    const csvPath = path.join(tempRoot, "insights.csv");
    writeFileSync(csvPath, buildHeaderOnlyCsvFixture(), "utf8");

    const result = spawnSync(process.execPath, [
      scriptPath,
      "--source-csv",
      csvPath,
      "--write",
      "--database-url",
      "postgresql:///meital_insight_import_local_test",
    ], {
      cwd: process.cwd(),
      encoding: "utf8",
    });

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("Refusing to deactivate Sheet1 insights from an empty import");
  });
});

function buildCsvFixture() {
  const rows = [
    [
      "מוצר",
      "טקסט",
      "המחיר הזול",
      "ברקוד גלובלי",
      "סטטוס התאמה",
      "מקור / מוצר שנמצא",
      "סטטוס DB לפי ברקוד",
      "רשתות DB",
      "שם מוצר ב-DB",
      "מחיר אפקטיבי מינ'",
      "סנאפשוט אחרון",
      "הערת בדיקה",
    ],
    [
      "שימורי טונה סטארקיסט",
      "מס היבוא על טונה מייקר את המדף.",
      "אושר עד 22.00",
      "7290005287206",
      "מועמד - בגיליון חסרים מים/שמן וגודל מארז",
      "יוחננוף: טונה בשמן 160 גרם רביעיות סטארקיסט",
      "נמצא ב-runtime עם מחיר",
      "shufersal",
      "טונה סטארקיסט בשמן4*160ג",
      "22.10",
      "2026-06-23",
      "candidate בגלל מים/שמן וגודל מארז חסרים",
    ],
    [
      "קפה נמס עלית",
      "קפה יקר בגלל חסמי יבוא.",
      "",
      "",
      "מועמד - התאמת משפחת מוצר",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
    ],
    [
      "פסטה אסם",
      "פסטה יקרה בגלל ריכוזיות.",
      "",
      "",
      "מועמד - התאמת משפחת מוצר",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
    ],
    [
      "פסטה אסם",
      "סיבה נוספת שתיצור אמביגואיות.",
      "",
      "",
      "מועמד - התאמת משפחת מוצר",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
    ],
  ];

  return rows.map((row) => row.map(csvCell).join(",")).join("\n");
}

function buildHeaderOnlyCsvFixture() {
  return [
    [
      "מוצר",
      "טקסט",
      "המחיר הזול",
      "ברקוד גלובלי",
      "סטטוס התאמה",
      "מקור / מוצר שנמצא",
      "סטטוס DB לפי ברקוד",
      "רשתות DB",
      "שם מוצר ב-DB",
      "מחיר אפקטיבי מינ'",
      "סנאפשוט אחרון",
      "הערת בדיקה",
    ],
  ].map((row) => row.map(csvCell).join(",")).join("\n");
}

function csvCell(value: string) {
  return `"${value.replace(/"/gu, '""')}"`;
}
