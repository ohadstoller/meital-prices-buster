import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  loadRuntimeInsights,
  loadRuntimeInsightsForScanEpoch,
  saveScanSession,
} from "../mvp-catalog-repository";
import { queryDatabase } from "../db";
import type { DatabaseQueryExecutor } from "../db";
import type { ScanResponse } from "@/types/api";

vi.mock("../db", () => ({
  queryDatabase: vi.fn(),
}));

const mockedQueryDatabase = vi.mocked(queryDatabase);
const fetchMock = vi.fn();

describe("loadRuntimeInsights", () => {
  beforeEach(() => {
    mockedQueryDatabase.mockReset();
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });

  it("reads the original insight schema without requiring metadata columns", async () => {
    mockedQueryDatabase
      .mockResolvedValueOnce({
        rows: [
          { column_name: "id" },
          { column_name: "canonical_product_id" },
          { column_name: "product_barcode" },
          { column_name: "product_name" },
          { column_name: "category" },
          { column_name: "insight_text" },
          { column_name: "reason_category" },
        ],
        rowCount: 7,
      })
      .mockResolvedValueOnce({
        rows: [
          {
            id: "1",
            canonical_product_id: null,
            product_barcode: "7290005287251",
            product_name: "טונה סטארקיסט",
            normalized_product_name: null,
            category: "למה זה יקר",
            insight_text: "מכס יבוא משפיע על טונה.",
            reason_category: "government_or_regulation",
            active: true,
            match_scope: "exact_or_broad",
          },
        ],
        rowCount: 1,
      });

    const rows = await loadRuntimeInsights();

    expect(rows).toEqual([
      expect.objectContaining({
        id: "1",
        productBarcode: "7290005287251",
        productName: "טונה סטארקיסט",
        normalizedProductName: null,
        active: true,
        matchScope: "exact_or_broad",
      }),
    ]);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(String(mockedQueryDatabase.mock.calls[1][0])).toContain(
      "NULL::text AS normalized_product_name",
    );
    expect(String(mockedQueryDatabase.mock.calls[1][0])).not.toContain(
      "WHERE active = true",
    );
  });

  it("falls back to the public insight sheet when the DB has no insight rows", async () => {
    mockedQueryDatabase
      .mockResolvedValueOnce({
        rows: [
          { column_name: "id" },
          { column_name: "canonical_product_id" },
          { column_name: "product_barcode" },
          { column_name: "product_name" },
          { column_name: "normalized_product_name" },
          { column_name: "category" },
          { column_name: "insight_text" },
          { column_name: "reason_category" },
          { column_name: "active" },
          { column_name: "match_scope" },
        ],
        rowCount: 10,
      })
      .mockResolvedValueOnce({ rows: [], rowCount: 0 });
    fetchMock.mockResolvedValueOnce({
      ok: true,
      text: async () => insightSheetCsv(),
    });

    const rows = await loadRuntimeInsights();

    expect(rows).toEqual([
      expect.objectContaining({
        id: "sheet1:barcode:7290005287251",
        productBarcode: "7290005287251",
        productName: "טונה סטארקיסט במים",
        normalizedProductName: "טונה סטארקיסט במים",
        category: "למה זה יקר",
        insightText: "מכס יבוא משפיע על טונה.",
        reasonCategory: "government_or_regulation",
        active: true,
        matchScope: "exact_or_broad",
      }),
    ]);
    expect(fetchMock).toHaveBeenCalledWith(
      "https://docs.google.com/spreadsheets/d/1yhM3kNsH3lff49xxgHwI9SoDwLhyMTv32aBhNkOF0Gs/export?format=csv&gid=0",
    );
  });

  it("fails a scan epoch closed on DB error and still persists its insight-free session", async () => {
    const statements: string[] = [];
    const executor = {
      query: vi.fn(async (sql: string) => {
        statements.push(sql.trim());
        if (sql.includes("information_schema.columns")) {
          throw new Error("insights schema unavailable");
        }
        if (sql.includes("INSERT INTO scan_sessions")) {
          return { rows: [{ id: "scan_session_db_error" }], rowCount: 1 };
        }
        return { rows: [], rowCount: null };
      }),
    } as unknown as DatabaseQueryExecutor;
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => undefined);

    try {
      const rows = await loadRuntimeInsightsForScanEpoch(executor);
      const sessionId = await saveScanSession(emptyScanResponse(), executor);

      expect(rows).toEqual([]);
      expect(sessionId).toBe("scan_session_db_error");
      expect(statements.slice(0, 4)).toEqual([
        "SAVEPOINT runtime_insight_load",
        expect.stringContaining("information_schema.columns"),
        "ROLLBACK TO SAVEPOINT runtime_insight_load",
        "RELEASE SAVEPOINT runtime_insight_load",
      ]);
      expect(statements[4]).toContain("INSERT INTO scan_sessions");
      expect(fetchMock).not.toHaveBeenCalled();
    } finally {
      warnSpy.mockRestore();
    }
  });

  it("fails a scan epoch closed on an empty DB insight set and still persists its session", async () => {
    const statements: string[] = [];
    const executor = {
      query: vi.fn(async (sql: string) => {
        statements.push(sql.trim());
        if (sql.includes("information_schema.columns")) {
          return {
            rows: [
              { column_name: "id" },
              { column_name: "canonical_product_id" },
              { column_name: "product_barcode" },
              { column_name: "product_name" },
              { column_name: "category" },
              { column_name: "insight_text" },
              { column_name: "reason_category" },
              { column_name: "active" },
            ],
            rowCount: 8,
          };
        }
        if (sql.includes("FROM insights")) {
          return { rows: [], rowCount: 0 };
        }
        if (sql.includes("INSERT INTO scan_sessions")) {
          return { rows: [{ id: "scan_session_empty_db" }], rowCount: 1 };
        }
        return { rows: [], rowCount: null };
      }),
    } as unknown as DatabaseQueryExecutor;

    const rows = await loadRuntimeInsightsForScanEpoch(executor);
    const sessionId = await saveScanSession(emptyScanResponse(), executor);

    expect(rows).toEqual([]);
    expect(sessionId).toBe("scan_session_empty_db");
    expect(statements[0]).toBe("SAVEPOINT runtime_insight_load");
    expect(statements[3]).toBe("RELEASE SAVEPOINT runtime_insight_load");
    expect(statements[4]).toContain("INSERT INTO scan_sessions");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

function emptyScanResponse(): ScanResponse {
  return {
    sessionId: "",
    snapshotDate: "2026-07-12",
    store: {
      chain: "test-chain",
      city: "תל אביב",
      name: "Test store",
    },
    summary: {
      annualProjection: 0,
      fairTotal: 0,
      frayerTax: 0,
      frayerTaxPct: 0,
      itemCount: 0,
      outlierCount: 0,
      paidTotal: 0,
      topOutliers: [],
    },
    products: [],
    unmatchedProducts: [],
  };
}

function insightSheetCsv() {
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
    ].join(","),
    [
      "טונה סטארקיסט במים",
      "מכס יבוא משפיע על טונה.",
      "",
      "7290005287251",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
    ].join(","),
  ].join("\n");
}
