import { beforeEach, describe, expect, it, vi } from "vitest";
import { loadRuntimeInsights } from "../mvp-catalog-repository";
import { queryDatabase } from "../db";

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
});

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
