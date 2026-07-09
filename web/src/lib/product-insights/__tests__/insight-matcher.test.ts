import { describe, expect, it } from "vitest";

import {
  matchInsightForProduct,
  type InsightMatchProduct,
  type RuntimeInsightRow,
} from "../insight-matcher";

const tunaProduct: InsightMatchProduct = {
  barcode: "7290005287992",
  brand: "סטארקיסט",
  canonicalProductId: "cp_starkist_tuna_water_12_pack",
  category: "pantry",
  manufacturerName: null,
  normalizedProductName: "טונה סטארקיסט במים 12 160 גרם",
  productName: "טונה סטארקיסט במים 12*160 גרם",
};

const tunaInsight: RuntimeInsightRow = {
  id: "insight_tuna_tax",
  canonicalProductId: null,
  productBarcode: "7290005287206",
  productName: "שימורי טונה סטארקיסט",
  normalizedProductName: "שימורי טונה סטארקיסט",
  category: "מכס יבוא",
  insightText: "מס היבוא על טונה מייקר את המדף.",
  reasonCategory: "import_tax",
};

describe("matchInsightForProduct", () => {
  it("prefers exact canonical insight matches over broader product-family candidates", () => {
    const exactInsight: RuntimeInsightRow = {
      ...tunaInsight,
      id: "insight_exact_canonical",
      canonicalProductId: "cp_starkist_tuna_water_12_pack",
      insightText: "התאמה קנונית מדויקת.",
    };

    const match = matchInsightForProduct(tunaProduct, [
      tunaInsight,
      exactInsight,
    ]);

    expect(match).toMatchObject({
      method: "canonical",
      insight: {
        id: "insight_exact_canonical",
        insightText: "התאמה קנונית מדויקת.",
      },
    });
  });

  it("matches the same brand and product family across pack, quantity, and flavor variants", () => {
    const match = matchInsightForProduct(tunaProduct, [tunaInsight]);

    expect(match).toMatchObject({
      method: "broad_product_family",
      insight: {
        id: "insight_tuna_tax",
        category: "מכס יבוא",
        insightText: "מס היבוא על טונה מייקר את המדף.",
      },
    });
  });

  it("uses exact global barcode matches before broader family scoring", () => {
    const exactBarcodeInsight: RuntimeInsightRow = {
      ...tunaInsight,
      id: "insight_exact_barcode",
      productBarcode: "7290005287992",
      productName: "קפה נמס עלית",
      normalizedProductName: "קפה נמס עלית",
    };

    const match = matchInsightForProduct(tunaProduct, [exactBarcodeInsight]);

    expect(match).toMatchObject({
      method: "barcode",
      insight: {
        id: "insight_exact_barcode",
      },
    });
  });

  it("uses barcode-specific copy before generated canonical family copy for the same product", () => {
    const generatedCanonicalInsight: RuntimeInsightRow = {
      ...tunaInsight,
      id: "generated:v1:exact_product:cp_starkist_tuna_water_12_pack:pointer_approved_copy_v1",
      canonicalProductId: "cp_starkist_tuna_water_12_pack",
      productBarcode: null,
      productName: "טונה סטארקיסט במים 12*160 גרם",
      normalizedProductName: "טונה סטארקיסט במים 12 160 גרם",
      insightText: "תובנת משפחת מוצר רחבה.",
      matchScope: "exact_only",
    };
    const barcodeSpecificInsight: RuntimeInsightRow = {
      ...tunaInsight,
      id: "sheet1:barcode:7290005287992",
      canonicalProductId: "cp_starkist_tuna_water_12_pack",
      productBarcode: "7290005287992",
      insightText: "תובנה ספציפית לברקוד.",
    };

    const match = matchInsightForProduct(tunaProduct, [
      generatedCanonicalInsight,
      barcodeSpecificInsight,
    ]);

    expect(match).toMatchObject({
      method: "barcode",
      insight: {
        id: "sheet1:barcode:7290005287992",
        insightText: "תובנה ספציפית לברקוד.",
      },
    });
  });

  it("blocks broad insight matches when the candidate brand conflicts", () => {
    const villigerProduct: InsightMatchProduct = {
      ...tunaProduct,
      brand: "ויליגר",
      canonicalProductId: "cp_villiger_tuna",
      productName: "טונה ויליגר בשמן רביעייה 160 גרם",
      normalizedProductName: "טונה ויליגר בשמן רביעייה 160 גרם",
    };

    expect(matchInsightForProduct(villigerProduct, [tunaInsight])).toBeNull();
  });

  it("blocks broad matches when unrecognized brand-like tokens conflict", () => {
    const villigerProductWithoutBrandMetadata: InsightMatchProduct = {
      ...tunaProduct,
      brand: null,
      canonicalProductId: "cp_villiger_tuna",
      manufacturerName: null,
      productName: "שימורי טונה ויליגר במים 160 גרם",
      normalizedProductName: "שימורי טונה ויליגר במים 160 גרם",
    };

    expect(
      matchInsightForProduct(villigerProductWithoutBrandMetadata, [tunaInsight]),
    ).toBeNull();
  });

  it("returns no broad match when two insight rows remain equally plausible", () => {
    const duplicateInsight: RuntimeInsightRow = {
      ...tunaInsight,
      id: "insight_tuna_tax_duplicate",
      insightText: "סיבה אחרת לאותה משפחת מוצר.",
    };

    expect(
      matchInsightForProduct(tunaProduct, [tunaInsight, duplicateInsight]),
    ).toBeNull();
  });

  it("does not cross product-family boundaries for broad insight matching", () => {
    const coffeeInsight: RuntimeInsightRow = {
      ...tunaInsight,
      id: "insight_coffee",
      productBarcode: null,
      productName: "קפה נמס עלית",
      normalizedProductName: "קפה נמס עלית",
      category: "יבואן רשמי",
      insightText: "קפה הוא משפחת מוצר אחרת.",
    };

    expect(matchInsightForProduct(tunaProduct, [coffeeInsight])).toBeNull();
  });
});
