import { describe, expect, it } from "vitest";

import {
  summarizeVlmValidation,
  validateVlmReceiptRows,
  vlmRowsToRuntimeReceiptLines,
  type VlmReceiptRow,
} from "../../../experiments/vlm-receipt-intake/lib/validate-vlm-rows";

describe("VLM receipt intake experiment validation", () => {
  it("keeps product rows with reconciled price evidence and drops obvious receipt noise", () => {
    const rows: VlmReceiptRow[] = [
      {
        rowIndex: 1,
        name: "מלח ים דק 500 גרם",
        code: "523224",
        quantity: 1,
        unitPrice: 7.9,
        lineTotal: 7.9,
        confidence: 0.94,
      },
      {
        rowIndex: 2,
        name: "מספר הזמנה 3613874",
        code: null,
        quantity: null,
        unitPrice: null,
        lineTotal: null,
        confidence: 0.9,
      },
      {
        rowIndex: 3,
        name: "סה\"כ לתשלום",
        code: null,
        quantity: null,
        unitPrice: null,
        lineTotal: 184.6,
        confidence: 0.98,
      },
      {
        rowIndex: 4,
        name: "חלב תנובה 3% 1 ליטר",
        code: "7290004131074",
        quantity: 2,
        unitPrice: 6.9,
        lineTotal: 13.8,
        confidence: 0.91,
      },
      {
        rowIndex: 5,
        name: "כרטיס אשראי",
        code: null,
        quantity: null,
        unitPrice: null,
        lineTotal: 184.6,
        confidence: 0.99,
      },
    ];

    const result = validateVlmReceiptRows(rows);

    expect(result.acceptedRows).toHaveLength(2);
    expect(result.acceptedRows.map((row) => row.name)).toEqual([
      "מלח ים דק 500 גרם",
      "חלב תנובה 3% 1 ליטר",
    ]);
    expect(result.rejectedRows.map((row) => row.reason)).toEqual([
      "non_product_noise",
      "non_product_noise",
      "non_product_noise",
    ]);
    expect(summarizeVlmValidation(result)).toMatchObject({
      extractedRows: 5,
      acceptedRows: 2,
      rejectedRows: 3,
      rowsWithComparablePriceEvidence: 2,
      rowsWithCodes: 2,
    });
  });

  it("blocks rows when quantity math does not reconcile", () => {
    const result = validateVlmReceiptRows([
      {
        rowIndex: 1,
        name: "קוטג טרה 5% 250 גרם",
        code: "7290002868996",
        quantity: 2,
        unitPrice: 7.5,
        lineTotal: 9.9,
        confidence: 0.88,
      },
    ]);

    expect(result.acceptedRows).toHaveLength(0);
    expect(result.rejectedRows).toEqual([
      expect.objectContaining({
        reason: "quantity_price_mismatch",
      }),
    ]);
  });

  it("maps accepted rows into runtime matcher receipt lines", () => {
    const result = validateVlmReceiptRows([
      {
        rowIndex: 3,
        name: "חלב תנובה 3% 1 ליטר",
        code: "7290004131074",
        quantity: 2,
        unitPrice: 6.9,
        lineTotal: 13.8,
        confidence: 0.91,
      },
    ]);

    expect(vlmRowsToRuntimeReceiptLines(result.acceptedRows)).toEqual([
      {
        id: "vlm_row_003",
        rawName: "חלב תנובה 3% 1 ליטר",
        rawNameSource: "manual",
        itemCode: "7290004131074",
        lineTotal: 13.8,
        quantity: 2,
        unit: null,
        unitPrice: 6.9,
        priceComparisonBasis: "unit_price",
      },
    ]);
  });
});
