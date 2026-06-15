import { describe, expect, it } from "vitest";
import { parseHebrewReceiptTextToLines } from "../parse-hebrew-receipt";

describe("parseHebrewReceiptTextToLines", () => {
  it("extracts only conservative item-code and price rows", () => {
    const lines = parseHebrewReceiptTextToLines(`
      שופרסל שלי
      חלב תנובה 3% 1 ליטר 7290004131074 7.35
      לתשלום: 18.36
      קוטג טרה 5% 250 גרם 7290002868996 7,50
      גבינה לבנה בלי קוד 5.80
    `);

    expect(lines).toEqual([
      expect.objectContaining({
        id: "ocr_line_1",
        itemCode: "7290004131074",
        lineTotal: 7.35,
        rawName: "חלב תנובה 3% 1 ליטר",
      }),
      expect.objectContaining({
        id: "ocr_line_2",
        itemCode: "7290002868996",
        lineTotal: 7.5,
        rawName: "קוטג טרה 5% 250 גרם",
      }),
    ]);
  });

  it("ignores payment, receipt metadata, and name-only rows", () => {
    const lines = parseHebrewReceiptTextToLines(`
      חשבונית / קבלה 02343002588226
      כרטיס אשראי 18.36
      מע"מ 3.25
      במבה אסם 80 גרם
    `);

    expect(lines).toEqual([]);
  });
});
