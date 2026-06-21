import { describe, expect, it } from "vitest";

import {
  compareProductNameSignals,
  extractProductNameSignals,
  inferProductFamilyCategory,
  normalizeProductQuantityUnit,
} from "..";

describe("product name signals", () => {
  it("shares Hebrew normalization, tokens, percent, and package extraction", () => {
    const signals = extractProductNameSignals('תנובה חלב 3 אחוז 1ליטר');

    expect(signals.normalizedName).toBe("תנובה חלב 3% 1 ליטר");
    expect(signals.tokens).toEqual(["תנובה", "חלב", "3%", "1", "ליטר"]);
    expect(signals.knownBrandTokens).toEqual(["תנובה"]);
    expect(signals.percents).toEqual([3]);
    expect(signals.package.quantity).toMatchObject({
      baseUnit: "מל",
      baseValue: 1000,
      unit: "ליטר",
      value: 1,
    });
  });

  it("normalizes compressed gram and pack-count signals", () => {
    const signals = extractProductNameSignals("עוגיות שוקולד ציפס 250גרם 6 יחידות");

    expect(signals.normalizedName).toBe("עוגיות שוקולד ציפס 250 גרם 6 יחידות");
    expect(signals.package.quantity).toMatchObject({
      baseUnit: "גרם",
      baseValue: 250,
      unit: "גרם",
      value: 250,
    });
    expect(signals.package.packCount).toBe(6);
  });

  it("extracts conservative known brand tokens from noisy OCR names", () => {
    expect(extractProductNameSignals("חטיפים מתוקים עלית 390 גרם").knownBrandTokens).toEqual([
      "עלית",
    ]);
    expect(extractProductNameSignals("נוזל כלים אקולר").knownBrandTokens).toEqual([
      "אקול",
    ]);
  });

  it("compares compatible kg/gram and liter/ml package evidence", () => {
    const left = extractProductNameSignals("שעועית לבנה 1 קג");
    const right = extractProductNameSignals("שעועית לבנה 1000 גרם");
    const milkLeft = extractProductNameSignals("חלב תנובה 1 ליטר");
    const milkRight = extractProductNameSignals("חלב תנובה 1000 מל");

    expect(compareProductNameSignals(left, right).blockers).not.toContain(
      "quantity_value_conflict",
    );
    expect(compareProductNameSignals(milkLeft, milkRight).blockers).not.toContain(
      "quantity_value_conflict",
    );
  });

  it("reports package and percent blockers for unsafe name matches", () => {
    const packageComparison = compareProductNameSignals(
      extractProductNameSignals("שוקולד ציפס 250 גרם"),
      extractProductNameSignals("שוקולד ציפס 500 גרם"),
    );
    const percentComparison = compareProductNameSignals(
      extractProductNameSignals("חלב תנובה 1% 1 ליטר"),
      extractProductNameSignals("חלב תנובה 3% 1 ליטר"),
    );

    expect(packageComparison.blockers).toContain("quantity_value_conflict");
    expect(percentComparison.blockers).toContain("percent_conflict");
  });

  it("reports catalog-only variant descriptors as unsafe name matches", () => {
    const comparison = compareProductNameSignals(
      extractProductNameSignals("גל כביסה פרסיל 2.5 ליטר"),
      extractProductNameSignals("גל כביסה פרסיל קולור 2.5 ליטר"),
    );

    expect(comparison.blockers).toContain("variant_token_conflict");
  });

  it("reports flour processing descriptors as unsafe catalog-only variants", () => {
    const wholeWheatComparison = compareProductNameSignals(
      extractProductNameSignals("קמח חיטה לבן סיבים 1 קג"),
      extractProductNameSignals("קמח חיטה מלאה 1 קג"),
    );
    const siftedComparison = compareProductNameSignals(
      extractProductNameSignals("קמח חיטה לבן סיבים 1 קג"),
      extractProductNameSignals("קמח חיטה לבן מנופה 1 קג"),
    );

    expect(wholeWheatComparison.blockers).toContain("variant_token_conflict");
    expect(siftedComparison.blockers).toContain("variant_token_conflict");
  });

  it("reports one-sided beverage flavor descriptors as unsafe variants", () => {
    const comparison = compareProductNameSignals(
      extractProductNameSignals("מיץ רימונים סחוט 2 ליטר"),
      extractProductNameSignals("מיץ תפוזים סחוט 2 ליטר"),
    );

    expect(comparison.blockers).toContain("variant_token_conflict");
  });

  it("reports receipt-only flour descriptors as unsafe missing candidate variants", () => {
    const comparison = compareProductNameSignals(
      extractProductNameSignals("קמח חיטה לבן סיבים 1 קג"),
      extractProductNameSignals("קמח חיטה לבן 1 קג"),
    );

    expect(comparison.blockers).toContain("variant_token_conflict");
  });

  it("keeps unit aliases stable for scorer consumers", () => {
    expect(normalizeProductQuantityUnit("גרמים")).toBe("גרם");
    expect(normalizeProductQuantityUnit("מיליליטר")).toBe("מל");
    expect(normalizeProductQuantityUnit("ל")).toBe("ליטר");
  });

  it("keeps receipt-overlap product families specific enough for safe candidate scoring", () => {
    expect(inferProductFamilyCategory("פתיתים אפויים אסם 500 גרם")).toBe("ptitim");
    expect(inferProductFamilyCategory("פסטה אסם תלתלים 500 גרם")).toBe("pasta");
    expect(inferProductFamilyCategory("חמאה שופרסל 200 גרם")).toBe("dairy_chilled");
    expect(inferProductFamilyCategory("חלת שופרסל אפוי")).toBe("bakery_bread");
    expect(inferProductFamilyCategory("שניצל דק טרי פרימיום קג")).toBe("meat");
    expect(inferProductFamilyCategory("שניצל דק מן הצומח")).toBe("plant_based");
  });
});
