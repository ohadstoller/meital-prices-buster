import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import {
  scoreOfflineProductCandidatePair,
  scoreOfflineProductCandidatePairs,
  type OfflineMatchComponentKey,
  type OfflineMatchHardGateKey,
  type OfflineMatchProductIdentity,
  type OfflineProductCandidatePair,
  type OfflineProductCandidatePairScore,
  type StaticCanonicalProduct,
  type StaticSourceProductRow,
} from "..";

const globalBarcodeA = "4006381333931";
const globalBarcodeB = ean13("729000413107");
const weightedBarcode = ean13("209999900000");

function ean13(firstTwelveDigits: string): string {
  let sum = 0;
  for (let i = 0; i < firstTwelveDigits.length; i++) {
    sum += Number(firstTwelveDigits[i]) * (i % 2 === 0 ? 1 : 3);
  }
  return `${firstTwelveDigits}${(10 - (sum % 10)) % 10}`;
}

function source(
  overrides: Partial<OfflineMatchProductIdentity> = {},
): OfflineMatchProductIdentity {
  return {
    ref: "source-milk",
    entityKind: "source_product",
    displayName: "תנובה חלב 3 אחוז 1 ליטר",
    brand: "תנובה",
    manufacturerName: "תנובה",
    category: "dairy_chilled",
    quantityValue: 1,
    quantityUnit: "ליטר",
    packCount: null,
    ...overrides,
  };
}

function canonical(
  overrides: Partial<OfflineMatchProductIdentity> = {},
): OfflineMatchProductIdentity {
  return {
    ref: "canonical-milk",
    entityKind: "canonical_product",
    displayName: "חלב תנובה 3% 1 ליטר",
    brand: "תנובה",
    manufacturerName: "תנובה",
    category: "dairy_chilled",
    quantityValue: 1,
    quantityUnit: "ליטר",
    packCount: null,
    ...overrides,
  };
}

function pair(
  overrides: Partial<OfflineProductCandidatePair> = {},
): OfflineProductCandidatePair {
  return {
    pairId: "milk->canonical",
    pairKind: "source_to_canonical",
    left: source(),
    right: canonical(),
    ...overrides,
  };
}

function score(
  overrides: Partial<OfflineProductCandidatePair> = {},
): OfflineProductCandidatePairScore {
  return scoreOfflineProductCandidatePair(pair(overrides));
}

function componentScore(
  result: OfflineProductCandidatePairScore,
  key: OfflineMatchComponentKey,
): number {
  return result.components.find((component) => component.key === key)?.score ?? -1;
}

function gateKeys(
  result: OfflineProductCandidatePairScore,
): OfflineMatchHardGateKey[] {
  return result.hardGates.map((gate) => gate.key);
}

function collectObjectKeys(value: unknown, keys = new Set<string>()): Set<string> {
  if (!value || typeof value !== "object") {
    return keys;
  }

  for (const [key, child] of Object.entries(value)) {
    keys.add(key);
    collectObjectKeys(child, keys);
  }

  return keys;
}

describe("scoreOfflineProductCandidatePair", () => {
  it("scores Hebrew word-order variants as review evidence without hard gates", () => {
    const result = score();

    expect(gateKeys(result)).toEqual([]);
    expect(result.score).toBeCloseTo(0.75, 4);
    expect(result.scoreBand).toBe("review_candidate");
    expect(componentScore(result, "token_jaccard")).toBe(1);
    expect(componentScore(result, "token_containment")).toBe(1);
    expect(result.mayAutoAccept).toBe(false);
    expect(result.mayActivateAlias).toBe(false);
    expect(result.mayMatchRuntime).toBe(false);
    expect(result.mayPromoteGoldSet).toBe(false);
  });

  it("normalizes percent spelling variants into high percent evidence", () => {
    const result = score({
      pairId: "cottage-percent",
      left: source({
        displayName: "קוטג׳ תנובה 5 אחוז 250 גרם",
        quantityValue: 250,
        quantityUnit: "גרם",
      }),
      right: canonical({
        displayName: "קוטג תנובה 5% 250 גרם",
        quantityValue: 250,
        quantityUnit: "גרם",
      }),
    });

    expect(gateKeys(result)).toEqual([]);
    expect(componentScore(result, "normalized_name_exact")).toBe(1);
    expect(componentScore(result, "numeric_percent_agreement")).toBe(1);
    expect(result.scoreBand).toBe("strong_review_candidate");
  });

  it("blocks known percent conflicts", () => {
    const result = score({
      left: source({ displayName: "חלב תנובה 3% 1 ליטר" }),
      right: canonical({ displayName: "חלב תנובה 1% 1 ליטר" }),
    });

    expect(gateKeys(result)).toContain("percent_conflict");
    expect(result.scoreBand).toBe("blocked");
    expect(result.blockers).toContain("percent_conflict");
  });

  it("blocks quantity value conflicts", () => {
    const result = score({
      left: source({
        displayName: "קוטג תנובה 250 גרם",
        quantityValue: 250,
        quantityUnit: "גרם",
      }),
      right: canonical({
        displayName: "קוטג תנובה 500 גרם",
        quantityValue: 500,
        quantityUnit: "גרם",
      }),
    });

    expect(gateKeys(result)).toContain("quantity_value_conflict");
    expect(result.scoreBand).toBe("blocked");
  });

  it("blocks quantity unit conflicts", () => {
    const result = score({
      left: source({
        displayName: "מוצר בדיקה 1 ליטר",
        quantityValue: 1,
        quantityUnit: "ליטר",
      }),
      right: canonical({
        displayName: "מוצר בדיקה 1 קג",
        quantityValue: 1,
        quantityUnit: "קג",
      }),
    });

    expect(gateKeys(result)).toContain("quantity_unit_conflict");
    expect(result.scoreBand).toBe("blocked");
  });

  it("normalizes kilogram and gram quantities before comparing packages", () => {
    const result = score({
      left: source({
        displayName: "שעועית לבנה 1 קג",
        quantityValue: null,
        quantityUnit: null,
      }),
      right: canonical({
        displayName: "שעועית לבנה 1000 גרם סוגת",
        quantityValue: 1000,
        quantityUnit: "גרם",
      }),
    });

    expect(gateKeys(result)).not.toContain("quantity_unit_conflict");
    expect(gateKeys(result)).not.toContain("quantity_value_conflict");
    expect(componentScore(result, "quantity_unit_pack_agreement")).toBe(1);
  });

  it("normalizes official Hebrew kilogram units before comparing receipt shorthand", () => {
    const result = score({
      left: source({
        displayName: "שעועית לבנה 1ק'ג",
        quantityValue: null,
        quantityUnit: null,
      }),
      right: canonical({
        displayName: 'שעועית לבנה 1 ק"ג סוגת',
        quantityValue: 1,
        quantityUnit: "קילוגרם",
      }),
    });

    expect(gateKeys(result)).not.toContain("quantity_unit_conflict");
    expect(gateKeys(result)).not.toContain("quantity_value_conflict");
    expect(componentScore(result, "quantity_unit_pack_agreement")).toBe(1);
  });

  it("compares Hebrew full plural and construct plural tokens as candidate evidence", () => {
    const result = score({
      left: source({
        displayName: "חטיפים מתוקים עלית",
        sourceItemCode: "3806851",
        chainKey: "shufersal",
        storeRef: null,
        brand: null,
        manufacturerName: null,
        category: null,
        quantityValue: null,
        quantityUnit: null,
      }),
      right: canonical({
        displayName: "מיקס מיני חטיפי עלית",
        sourceItemCode: "7290010116348",
        chainKey: "shufersal",
        storeRef: "shufersal-a",
        brand: null,
        manufacturerName: null,
        category: null,
        quantityValue: null,
        quantityUnit: null,
      }),
    });

    expect(componentScore(result, "token_jaccard")).toBeGreaterThanOrEqual(0.45);
    expect(gateKeys(result)).not.toContain("token_overlap_too_low");
    expect(result.blockers).toContain("private_code_chain_only_review_only");
    expect(result.scoreBand).toBe("weak_candidate");
    expect(result.mayMatchRuntime).toBe(false);
  });

  it("elevates source-backed inferred-brand package variants to review evidence only", () => {
    const result = score({
      left: source({
        displayName: "חטיפים מתוקים עלית 390 גרם",
        sourceItemCode: "3806851",
        chainKey: "shufersal",
        storeRef: null,
        brand: null,
        manufacturerName: null,
        category: null,
        quantityValue: null,
        quantityUnit: null,
      }),
      right: canonical({
        displayName: "מיקס מיני חטיפי עלית390ג",
        sourceItemCode: "7290010116348",
        chainKey: "shufersal",
        storeRef: "shufersal-a",
        brand: null,
        manufacturerName: null,
        category: null,
        quantityValue: null,
        quantityUnit: null,
      }),
    });

    expect(gateKeys(result)).toEqual([]);
    expect(componentScore(result, "brand_manufacturer_agreement")).toBe(1);
    expect(componentScore(result, "quantity_unit_pack_agreement")).toBe(1);
    expect(result.scoreBand).toBe("review_candidate");
    expect(result.blockers).toContain("private_code_chain_only_review_only");
    expect(result.mayAutoAccept).toBe(false);
    expect(result.mayMatchRuntime).toBe(false);
  });

  it("blocks inferred-brand package variants when known brand tokens disagree", () => {
    const result = score({
      left: source({
        displayName: "חטיפים מתוקים עלית 390 גרם",
        sourceItemCode: "3806851",
        chainKey: "shufersal",
        storeRef: "shufersal-a",
        brand: null,
        manufacturerName: null,
        category: null,
        quantityValue: null,
        quantityUnit: null,
      }),
      right: canonical({
        displayName: "מיקס מיני חטיפי אסם390ג",
        sourceItemCode: "7290010116348",
        chainKey: "shufersal",
        storeRef: "shufersal-a",
        brand: null,
        manufacturerName: null,
        category: null,
        quantityValue: null,
        quantityUnit: null,
      }),
    });

    expect(gateKeys(result)).toContain("brand_manufacturer_conflict");
    expect(result.scoreBand).toBe("blocked");
    expect(result.mayMatchRuntime).toBe(false);
  });

  it("blocks inferred-brand package variants when the catalog has a missing variant descriptor", () => {
    const result = score({
      left: source({
        displayName: "גל כביסה פרסיל 2.5 ליטר",
        sourceItemCode: "3834413",
        chainKey: "shufersal",
        storeRef: "shufersal-a",
        brand: null,
        manufacturerName: null,
        category: null,
        quantityValue: null,
        quantityUnit: null,
      }),
      right: canonical({
        displayName: "גל כב.פרסיל קולור 2.5 ל",
        sourceItemCode: "7290016509809",
        chainKey: "shufersal",
        storeRef: "shufersal-a",
        brand: null,
        manufacturerName: null,
        category: null,
        quantityValue: null,
        quantityUnit: null,
      }),
    });

    expect(gateKeys(result)).toContain("variant_token_conflict");
    expect(result.scoreBand).toBe("blocked");
    expect(result.mayMatchRuntime).toBe(false);
  });

  it("uses inferred product-family evidence when explicit categories are missing", () => {
    const result = score({
      left: source({
        displayName: "גל כביסה פרסיל 2.5 ליטר",
        sourceItemCode: "3834413",
        chainKey: "shufersal",
        storeRef: "shufersal-a",
        brand: null,
        manufacturerName: null,
        category: null,
        quantityValue: null,
        quantityUnit: null,
      }),
      right: canonical({
        displayName: "גל כביסה פרסיל 2.5 ליטר",
        sourceItemCode: "7290016509786",
        chainKey: "shufersal",
        storeRef: "shufersal-a",
        brand: null,
        manufacturerName: null,
        category: null,
        quantityValue: null,
        quantityUnit: null,
      }),
    });

    expect(gateKeys(result)).toEqual([]);
    expect(componentScore(result, "category_agreement")).toBe(1);
    expect(result.blockers).not.toContain("missing_category_evidence");
    expect(result.scoreBand).toBe("review_candidate");
    expect(result.mayMatchRuntime).toBe(false);
  });

  it("blocks product-family conflicts for ingredient-like near misses", () => {
    const result = score({
      left: source({
        displayName: "טורטיה זרעי ציה 320 גרם",
        sourceItemCode: "3603257",
        chainKey: "shufersal",
        storeRef: "shufersal-a",
        brand: null,
        manufacturerName: null,
        category: null,
        quantityValue: null,
        quantityUnit: null,
      }),
      right: canonical({
        displayName: "זרעי ציה 320 גרם",
        sourceItemCode: "7296073263845",
        chainKey: "shufersal",
        storeRef: "shufersal-a",
        brand: null,
        manufacturerName: null,
        category: null,
        quantityValue: null,
        quantityUnit: null,
      }),
    });

    expect(gateKeys(result)).toContain("category_conflict");
    expect(result.scoreBand).toBe("blocked");
    expect(result.mayMatchRuntime).toBe(false);
  });

  it("blocks receipt-overlap category near misses before they can become fuzzy candidates", () => {
    const ptitimVsPasta = score({
      left: source({
        displayName: "פתיתים אפויים אסם 500 גרם",
        sourceItemCode: "3695518",
        chainKey: "shufersal",
        storeRef: null,
        brand: null,
        manufacturerName: null,
        category: null,
        quantityValue: null,
        quantityUnit: null,
      }),
      right: canonical({
        displayName: "פסטה אסם תלתלים 500 גרם",
        sourceItemCode: "7290000060248",
        chainKey: "shufersal",
        storeRef: "shufersal-a",
        brand: null,
        manufacturerName: null,
        category: null,
        quantityValue: null,
        quantityUnit: null,
      }),
    });
    const butterVsChallah = score({
      left: source({
        displayName: "חמאה שופרסל 200 גרם",
        sourceItemCode: "3580313",
        chainKey: "shufersal",
        storeRef: null,
        brand: null,
        manufacturerName: null,
        category: null,
        quantityValue: null,
        quantityUnit: null,
      }),
      right: canonical({
        displayName: "חלת שופרסל אפוי",
        sourceItemCode: "7290002020455",
        chainKey: "shufersal",
        storeRef: "shufersal-a",
        brand: null,
        manufacturerName: null,
        category: null,
        quantityValue: null,
        quantityUnit: null,
      }),
    });
    const freshVsPlantBasedSchnitzel = score({
      left: source({
        displayName: "שניצל דק טרי פרימיום קג",
        sourceItemCode: null,
        chainKey: "shufersal",
        storeRef: null,
        brand: null,
        manufacturerName: null,
        category: null,
        quantityValue: null,
        quantityUnit: null,
      }),
      right: canonical({
        displayName: "שניצל דק מן הצומח",
        sourceItemCode: "7290109580821",
        chainKey: "shufersal",
        storeRef: "shufersal-a",
        brand: null,
        manufacturerName: null,
        category: null,
        quantityValue: null,
        quantityUnit: null,
      }),
    });

    expect(gateKeys(ptitimVsPasta)).toContain("category_conflict");
    expect(gateKeys(butterVsChallah)).toContain("category_conflict");
    expect(gateKeys(freshVsPlantBasedSchnitzel)).toContain("category_conflict");
    expect(ptitimVsPasta.scoreBand).toBe("blocked");
    expect(butterVsChallah.scoreBand).toBe("blocked");
    expect(freshVsPlantBasedSchnitzel.scoreBand).toBe("blocked");
  });

  it("blocks flour processing variants from weak candidate promotion", () => {
    const result = score({
      left: source({
        displayName: "קמח חיטה לבן סיבים 1 קג",
        sourceItemCode: "3636350",
        chainKey: "shufersal",
        storeRef: null,
        brand: null,
        manufacturerName: null,
        category: null,
        quantityValue: null,
        quantityUnit: null,
      }),
      right: canonical({
        displayName: "קמח חיטה מלאה 1 קג",
        sourceItemCode: "7296073108443",
        chainKey: "shufersal",
        storeRef: "shufersal-a",
        brand: null,
        manufacturerName: null,
        category: null,
        quantityValue: null,
        quantityUnit: null,
      }),
    });

    expect(gateKeys(result)).toContain("variant_token_conflict");
    expect(result.scoreBand).toBe("blocked");
    expect(result.mayMatchRuntime).toBe(false);
  });

  it("normalizes OCR suffix noise and premium abbreviations before token-overlap gating", () => {
    const result = score({
      left: source({
        displayName: "שניצל דק טרי פרימיום קג ימ",
        sourceItemCode: null,
        chainKey: "shufersal",
        storeRef: null,
        brand: null,
        manufacturerName: null,
        category: null,
        quantityValue: null,
        quantityUnit: null,
      }),
      right: canonical({
        displayName: "שניצל פרימ טרי אר עטרה",
        sourceItemCode: "7290002285816",
        chainKey: "shufersal",
        storeRef: "shufersal-a",
        brand: null,
        manufacturerName: null,
        category: "meat",
        quantityValue: 1,
        quantityUnit: "קילוגרם",
      }),
    });

    expect(gateKeys(result)).not.toContain("token_overlap_too_low");
    expect(result.mayMatchRuntime).toBe(false);
  });

  it("blocks plain flour candidates when the receipt names a fiber variant", () => {
    const result = score({
      left: source({
        displayName: "קמח חיטה לבן סיבים 1 קג",
        sourceItemCode: "3636350",
        chainKey: "shufersal",
        storeRef: null,
        brand: null,
        manufacturerName: null,
        category: null,
        quantityValue: null,
        quantityUnit: null,
      }),
      right: canonical({
        displayName: "קמח חיטה לבן 1 קג",
        sourceItemCode: "7290003107216",
        chainKey: "shufersal",
        storeRef: "shufersal-a",
        brand: null,
        manufacturerName: null,
        category: null,
        quantityValue: null,
        quantityUnit: null,
      }),
    });

    expect(gateKeys(result)).toContain("variant_token_conflict");
    expect(result.scoreBand).toBe("blocked");
    expect(result.mayMatchRuntime).toBe(false);
  });

  it("keeps shared Hebrew plural variants below review when package evidence is missing", () => {
    const result = score({
      left: source({
        displayName: "חטיפים עלית",
        sourceItemCode: "3806851",
        chainKey: "shufersal",
        storeRef: null,
        brand: null,
        manufacturerName: null,
        category: null,
        quantityValue: null,
        quantityUnit: null,
      }),
      right: canonical({
        displayName: "חטיפי עלית",
        sourceItemCode: "7290010116348",
        chainKey: "shufersal",
        storeRef: "shufersal-a",
        brand: null,
        manufacturerName: null,
        category: null,
        quantityValue: null,
        quantityUnit: null,
      }),
    });

    expect(gateKeys(result)).toEqual([]);
    expect(result.blockers).toEqual(
      expect.arrayContaining([
        "missing_quantity_evidence",
        "private_code_chain_only_review_only",
      ]),
    );
    expect(componentScore(result, "brand_manufacturer_agreement")).toBe(1);
    expect(componentScore(result, "category_agreement")).toBe(1);
    expect(result.scoreBand).toBe("weak_candidate");
    expect(result.mayMatchRuntime).toBe(false);
  });

  it("normalizes liter and milliliter quantities before comparing packages", () => {
    const result = score({
      left: source({
        displayName: "משקה סויה 1 ליטר",
        quantityValue: 1,
        quantityUnit: "ליטר",
      }),
      right: canonical({
        displayName: "משקה סויה 1000 מל",
        quantityValue: 1000,
        quantityUnit: "מל",
      }),
    });

    expect(gateKeys(result)).not.toContain("quantity_unit_conflict");
    expect(gateKeys(result)).not.toContain("quantity_value_conflict");
    expect(componentScore(result, "quantity_unit_pack_agreement")).toBe(1);
  });

  it("blocks pack-count conflicts", () => {
    const result = score({
      left: source({
        displayName: "ביצים חופש 6 יח",
        quantityValue: null,
        quantityUnit: null,
        packCount: 6,
      }),
      right: canonical({
        displayName: "ביצים חופש 12 יח",
        quantityValue: null,
        quantityUnit: null,
        packCount: 12,
      }),
    });

    expect(gateKeys(result)).toContain("pack_count_conflict");
    expect(result.scoreBand).toBe("blocked");
  });

  it("does not let exact normalized names override unsafe metadata", () => {
    const result = score({
      left: source({
        displayName: "ביצים חופש",
        quantityValue: null,
        quantityUnit: null,
        packCount: 6,
      }),
      right: canonical({
        displayName: "ביצים חופש",
        quantityValue: null,
        quantityUnit: null,
        packCount: 12,
      }),
    });

    expect(gateKeys(result)).toEqual(
      expect.arrayContaining([
        "pack_count_conflict",
        "same_normalized_name_unsafe_metadata",
      ]),
    );
    expect(result.scoreBand).toBe("blocked");
  });

  it("blocks known brand or manufacturer conflicts", () => {
    const result = score({
      left: source({ displayName: "חלב תנובה 3% 1 ליטר", brand: "תנובה" }),
      right: canonical({
        displayName: "חלב טרה 3% 1 ליטר",
        brand: "טרה",
        manufacturerName: "טרה",
      }),
    });

    expect(gateKeys(result)).toContain("brand_manufacturer_conflict");
    expect(result.scoreBand).toBe("blocked");
  });

  it("does not let shared manufacturer hide a direct brand conflict", () => {
    const result = score({
      left: source({
        displayName: "יוגורט מותג א 3% 150 גרם",
        brand: "מותג א",
        manufacturerName: "יצרן משותף",
        quantityValue: 150,
        quantityUnit: "גרם",
      }),
      right: canonical({
        displayName: "יוגורט מותג ב 3% 150 גרם",
        brand: "מותג ב",
        manufacturerName: "יצרן משותף",
        quantityValue: 150,
        quantityUnit: "גרם",
      }),
    });

    expect(gateKeys(result)).toContain("brand_manufacturer_conflict");
    expect(result.scoreBand).toBe("blocked");
  });

  it("blocks known category conflicts", () => {
    const result = score({
      left: source({ displayName: "סבון ידיים 500 מל", category: "personal_care" }),
      right: canonical({ displayName: "סבון ידיים 500 מל", category: "cleaning" }),
    });

    expect(gateKeys(result)).toEqual(
      expect.arrayContaining([
        "category_conflict",
        "same_normalized_name_unsafe_metadata",
      ]),
    );
    expect(result.scoreBand).toBe("blocked");
  });

  it("uses identical valid global EANs only as scoring support", () => {
    const result = score({
      left: source({
        displayName: "חלב תנובה 3% 1 ליטר",
        sourceItemCode: globalBarcodeA,
      }),
      right: canonical({ sourceItemCode: globalBarcodeA }),
    });

    expect(gateKeys(result)).toEqual([]);
    expect(componentScore(result, "barcode_support")).toBe(1);
    expect(result.scoreBand).toBe("strong_review_candidate");
    expect(result.mayAutoAccept).toBe(false);
  });

  it("does not let a global barcode kind hint manufacture EAN support", () => {
    const missingCode = score({
      left: source({ barcodeKind: "global_ean13" }),
      right: canonical({ barcodeKind: "global_ean13" }),
    });
    const privateCode = score({
      left: source({
        sourceItemCode: "12345",
        barcodeKind: "global_ean13",
        chainKey: "shufersal",
        storeRef: "s-1",
      }),
      right: canonical({
        sourceItemCode: "12345",
        barcodeKind: "global_ean13",
        chainKey: "shufersal",
        storeRef: "s-1",
      }),
    });

    expect(componentScore(missingCode, "barcode_support")).toBe(0);
    expect(componentScore(privateCode, "barcode_support")).toBe(0);
    expect(missingCode.hardGates).toEqual([]);
    expect(privateCode.hardGates).toEqual([]);
  });

  it("blocks mismatched valid global EANs", () => {
    const result = score({
      left: source({ sourceItemCode: globalBarcodeA }),
      right: canonical({ sourceItemCode: globalBarcodeB }),
    });

    expect(gateKeys(result)).toContain("global_barcode_mismatch");
    expect(result.scoreBand).toBe("blocked");
  });

  it("blocks invalid EAN-shaped codes", () => {
    const result = score({
      left: source({ sourceItemCode: "4006381333932" }),
      right: canonical(),
    });

    expect(gateKeys(result)).toContain("invalid_barcode");
    expect(result.scoreBand).toBe("blocked");
  });

  it("blocks weighted or internal barcodes", () => {
    const result = score({
      left: source({ sourceItemCode: weightedBarcode }),
      right: canonical(),
    });

    expect(gateKeys(result)).toContain("weighted_or_internal_barcode");
    expect(result.scoreBand).toBe("blocked");
  });

  it("blocks chain-private codes without matching chain and store context", () => {
    const result = score({
      left: source({ sourceItemCode: "12345", chainKey: "shufersal", storeRef: "s-1" }),
      right: canonical({ chainKey: "rami_levy", storeRef: "r-1" }),
    });

    expect(gateKeys(result)).toContain("private_code_without_chain_context");
    expect(result.scoreBand).toBe("blocked");
  });

  it("keeps chain-private codes with chain-only context as review-only name evidence", () => {
    const result = score({
      left: source({
        displayName: "גל כביסה פרסיל 2.5 ליטר",
        sourceItemCode: "12345",
        chainKey: "shufersal",
        storeRef: null,
        brand: "פרסיל",
        manufacturerName: "פרסיל",
        category: "cleaning",
        quantityValue: 2.5,
        quantityUnit: "ליטר",
      }),
      right: canonical({
        displayName: "גל כביסה פרסיל 2.5 ליטר",
        chainKey: "shufersal",
        storeRef: "s-1",
        brand: "פרסיל",
        manufacturerName: "פרסיל",
        category: "cleaning",
        quantityValue: 2.5,
        quantityUnit: "ליטר",
      }),
    });

    expect(gateKeys(result)).toEqual([]);
    expect(result.blockers).toContain("private_code_chain_only_review_only");
    expect(componentScore(result, "barcode_support")).toBe(0);
    expect(result.scoreBand).toBe("review_candidate");
    expect(result.mayAutoAccept).toBe(false);
    expect(result.mayMatchRuntime).toBe(false);
  });

  it("allows chain-private code context only as non-global scoring evidence", () => {
    const result = score({
      left: source({ sourceItemCode: "12345", chainKey: "shufersal", storeRef: "s-1" }),
      right: canonical({ chainKey: "shufersal", storeRef: "s-1" }),
    });

    expect(gateKeys(result)).toEqual([]);
    expect(componentScore(result, "barcode_support")).toBe(0);
    expect(result.mayAutoAccept).toBe(false);
  });

  it("does not treat a private receipt code as conflicting with a global catalog barcode when source context matches", () => {
    const result = score({
      left: source({
        displayName: "גל כביסה פרסיל 2.5 ליטר",
        sourceItemCode: "3834413",
        chainKey: "shufersal",
        storeRef: "s-1",
        brand: "פרסיל",
        manufacturerName: "פרסיל",
        category: "cleaning",
        quantityValue: 2.5,
        quantityUnit: "ליטר",
      }),
      right: canonical({
        displayName: "גל כביסה פרסיל 2.5 ליטר",
        sourceItemCode: globalBarcodeA,
        chainKey: "shufersal",
        storeRef: "s-1",
        brand: "פרסיל",
        manufacturerName: "פרסיל",
        category: "cleaning",
        quantityValue: 2.5,
        quantityUnit: "ליטר",
      }),
    });

    expect(gateKeys(result)).toEqual([]);
    expect(componentScore(result, "barcode_support")).toBe(0);
    expect(result.scoreBand).toBe("review_candidate");
    expect(result.mayActivateAlias).toBe(false);
    expect(result.mayMatchRuntime).toBe(false);
  });

  it("keeps better-normalized private-code name candidates blocked without source context", () => {
    const result = score({
      pairId: "receipt-private-code->laundry-gel",
      left: source({
        displayName: "גל כביסה פרסיל 2.5 ליטר",
        sourceItemCode: "3834413",
        brand: "פרסיל",
        manufacturerName: "פרסיל",
        category: "cleaning",
        quantityValue: 2.5,
        quantityUnit: "ליטר",
      }),
      right: canonical({
        displayName: "גל כב.פרסיל קולור 2.5 ל",
        brand: "פרסיל",
        manufacturerName: "פרסיל",
        category: "cleaning",
        quantityValue: 2.5,
        quantityUnit: "ליטר",
      }),
    });

    expect(componentScore(result, "token_jaccard")).toBeGreaterThanOrEqual(0.6);
    expect(gateKeys(result)).toContain("private_code_without_chain_context");
    expect(result.scoreBand).toBe("blocked");
    expect(result.mayActivateAlias).toBe(false);
    expect(result.mayMatchRuntime).toBe(false);
  });

  it("blocks different chain-private codes in matching chain and store context", () => {
    const result = score({
      pairKind: "source_to_source",
      left: source({
        sourceItemCode: "12345",
        chainKey: "shufersal",
        storeRef: "s-1",
      }),
      right: source({
        sourceItemCode: "67890",
        chainKey: "shufersal",
        storeRef: "s-1",
      }),
    });

    expect(gateKeys(result)).toContain("private_code_conflict");
    expect(result.scoreBand).toBe("blocked");
  });

  it("blocks different chain-private codes even when only chain context matches", () => {
    const result = score({
      pairKind: "source_to_source",
      left: source({
        sourceItemCode: "12345",
        chainKey: "shufersal",
        storeRef: null,
      }),
      right: source({
        sourceItemCode: "67890",
        chainKey: "shufersal",
        storeRef: "s-1",
      }),
    });

    expect(gateKeys(result)).toContain("private_code_conflict");
    expect(result.scoreBand).toBe("blocked");
  });

  it("blocks near misses with low token overlap", () => {
    const result = score({
      left: source({
        displayName: "חלב תנובה 3% 1 ליטר",
        category: "dairy_chilled",
      }),
      right: canonical({
        displayName: "שמפו לבנדר 700 מל",
        brand: "מותג אחר",
        manufacturerName: "מותג אחר",
        category: "personal_care",
        quantityValue: 700,
        quantityUnit: "מל",
      }),
    });

    expect(gateKeys(result)).toContain("token_overlap_too_low");
    expect(result.scoreBand).toBe("blocked");
  });

  it("blocks missing normalized or display names", () => {
    const result = score({
      left: source({ displayName: "", normalizedName: "" }),
      right: canonical(),
    });

    expect(gateKeys(result)).toContain("missing_normalized_name");
    expect(result.scoreBand).toBe("blocked");
  });

  it("keeps missing supporting facts as soft blockers only", () => {
    const result = score({
      left: source({
        displayName: "מוצר כללי",
        brand: null,
        manufacturerName: null,
        category: null,
        quantityValue: null,
        quantityUnit: null,
        packCount: null,
      }),
      right: canonical({
        displayName: "מוצר כללי",
        brand: null,
        manufacturerName: null,
        category: null,
        quantityValue: null,
        quantityUnit: null,
        packCount: null,
      }),
    });

    expect(gateKeys(result)).toEqual([]);
    expect(result.blockers).toEqual(
      expect.arrayContaining([
        "missing_quantity_evidence",
        "missing_brand_evidence",
        "missing_category_evidence",
      ]),
    );
    expect(result.scoreBand).toBe("weak_candidate");
    expect(result.mayAutoAccept).toBe(false);
  });

  it("supports source-to-source pair scoring without persistence semantics", () => {
    const result = score({
      pairKind: "source_to_source",
      left: source({ entityKind: "source_product", ref: "shufersal-row" }),
      right: source({
        entityKind: "source_product",
        ref: "rami-row",
        displayName: "חלב תנובה 3% 1 ליטר",
      }),
    });

    expect(result.pairKind).toBe("source_to_source");
    expect(result.mayPromoteGoldSet).toBe(false);
    expect(gateKeys(result)).toEqual([]);
  });

  it("accepts static artifact-shaped rows after explicit in-memory mapping", () => {
    const sourceRow = {
      source_row_ref: "static-source-row",
      source_item_code: globalBarcodeA,
      source_item_name: "חלב תנובה 3% 1 ליטר",
      normalized_source_item_name: "חלב תנובה 3% 1 ליטר",
      brand: "תנובה",
      manufacturer_name: "תנובה",
      quantity_value: 1,
      quantity_unit: "ליטר",
      pack_count: null,
      chain_key: "shufersal",
      store_ref: "shufersal-a",
    } satisfies Partial<StaticSourceProductRow>;
    const staticCanonical = {
      canonical_key: "milk-tara-3-1l",
      canonical_name: "חלב תנובה 3% 1 ליטר",
      normalized_name: "חלב תנובה 3% 1 ליטר",
      brand: "תנובה",
      manufacturer_name: "תנובה",
      category: "dairy_chilled",
      quantity_value: 1,
      quantity_unit: "ליטר",
      pack_count: null,
      shared_global_barcode: globalBarcodeA,
    } satisfies Partial<StaticCanonicalProduct>;

    const result = scoreOfflineProductCandidatePair({
      pairId: "static-row->canonical",
      pairKind: "source_to_canonical",
      left: {
        ref: sourceRow.source_row_ref,
        entityKind: "static_source_row",
        displayName: sourceRow.source_item_name,
        normalizedName: sourceRow.normalized_source_item_name,
        sourceItemCode: sourceRow.source_item_code,
        chainKey: sourceRow.chain_key,
        storeRef: sourceRow.store_ref,
        brand: sourceRow.brand,
        manufacturerName: sourceRow.manufacturer_name,
        category: "dairy_chilled",
        quantityValue: sourceRow.quantity_value,
        quantityUnit: sourceRow.quantity_unit,
        packCount: sourceRow.pack_count,
      },
      right: {
        ref: staticCanonical.canonical_key,
        entityKind: "static_canonical_product",
        displayName: staticCanonical.canonical_name,
        normalizedName: staticCanonical.normalized_name,
        sourceItemCode: staticCanonical.shared_global_barcode,
        brand: staticCanonical.brand,
        manufacturerName: staticCanonical.manufacturer_name,
        category: staticCanonical.category,
        quantityValue: staticCanonical.quantity_value,
        quantityUnit: staticCanonical.quantity_unit,
        packCount: staticCanonical.pack_count,
      },
    });

    expect(gateKeys(result)).toEqual([]);
    expect(componentScore(result, "barcode_support")).toBe(1);
    expect(result.scoreBand).toBe("strong_review_candidate");
  });

  it("does not mutate the input pair", () => {
    const input = pair();
    const before = JSON.stringify(input);

    scoreOfflineProductCandidatePair(input);

    expect(JSON.stringify(input)).toBe(before);
  });

  it("does not expose final matching fields in result objects", () => {
    const result = score();
    const keys = collectObjectKeys(result);
    const forbiddenFields = [
      "deci" + "sion",
      "selec" + "ted",
      "win" + "ner",
      "match" + "Type",
      "runtime" + "Match" + "Method",
      "canonical" + "Product" + "Id",
      "accept" + "ed",
    ];

    for (const field of forbiddenFields) {
      expect(keys.has(field)).toBe(false);
    }
  });
});

describe("scoreOfflineProductCandidatePairs", () => {
  it("marks tied candidates for the same left identity as ambiguous", () => {
    const left = source({ ref: "receipt-line-milk" });
    const report = scoreOfflineProductCandidatePairs(
      [
        pair({
          pairId: "milk-a",
          left,
          right: canonical({ ref: "canonical-a", displayName: "חלב תנובה 3% 1 ליטר" }),
        }),
        pair({
          pairId: "milk-b",
          left,
          right: canonical({ ref: "canonical-b", displayName: "חלב תנובה 3% 1 ליטר" }),
        }),
      ],
      { tieMargin: 0.03 },
    );

    expect(report.status).toBe("blocked_offline_scoring_report");
    expect(report.ambiguousPairIds).toEqual(["milk-a", "milk-b"]);
    expect(report.scores.map(gateKeys)).toEqual([
      expect.arrayContaining(["ambiguous_score_tie"]),
      expect.arrayContaining(["ambiguous_score_tie"]),
    ]);
    expect(report.scores.every((result) => result.scoreBand === "blocked")).toBe(true);
    expect(report.mayAutoAccept).toBe(false);
    expect(report.mayActivateAlias).toBe(false);
    expect(report.mayMatchRuntime).toBe(false);
    expect(report.mayPromoteGoldSet).toBe(false);
  });

  it("sorts deterministically and returns stable JSON", () => {
    const pairs = [
      pair({
        pairId: "weak",
        right: canonical({
          displayName: "חלב תנובה",
          brand: null,
          manufacturerName: null,
          category: null,
          quantityValue: null,
          quantityUnit: null,
        }),
      }),
      pair({ pairId: "strong", left: source({ sourceItemCode: globalBarcodeA }), right: canonical({ sourceItemCode: globalBarcodeA }) }),
    ];

    const first = scoreOfflineProductCandidatePairs(pairs);
    const second = scoreOfflineProductCandidatePairs(pairs);

    expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    expect(first.scores.map((result) => result.pairId)).toEqual(["strong", "weak"]);
  });
});

describe("offline scorer surface", () => {
  it("keeps the implementation disconnected from excluded surfaces", () => {
    const sourceRoot = join(__dirname, "..");
    const scorerSource = readFileSync(
      join(sourceRoot, "offline-match-scorer.ts"),
      "utf8",
    );
    const indexSource = readFileSync(join(sourceRoot, "index.ts"), "utf8");
    const indexOfflineLines = indexSource
      .split("\n")
      .filter(
        (line) =>
          line.includes("offline-match-scorer") || line.includes("OfflineMatch"),
      )
      .join("\n");
    const guardedSource = `${scorerSource}\n${indexOfflineLines}`;
    const forbiddenFragments = [
      "Product" + "Match" + "Candidate" + "Identity",
      "Product" + "Match" + "Decision",
      "deci" + "sion",
      "selec" + "ted",
      "win" + "ner",
      "match" + "Type",
      "runtime" + "Match" + "Method",
      "canonical" + "Product" + "Id",
      "accept" + "ed",
      "Hung" + "arian",
      "munk" + "res",
      "process.env",
      "readFile",
      "writeFile",
      "fetch(",
      "/api/",
      "/db/",
      "/ocr/",
      "Rail" + "way",
    ];

    for (const fragment of forbiddenFragments) {
      expect(guardedSource).not.toContain(fragment);
    }
  });
});
