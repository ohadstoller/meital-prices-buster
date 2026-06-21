import { describe, expect, it } from "vitest";
import { normalizeProductName } from "..";

describe("normalizeProductName", () => {
  it("normalizes Hebrew quote variants, percent spelling, and gram units", () => {
    expect(normalizeProductName("קוטג׳ תנובה 5 אחוז 250 גרם")).toBe(
      "קוטג תנובה 5% 250 גרם",
    );
    expect(normalizeProductName("קוטג'  תנובה 5% 250 ג'")).toBe(
      "קוטג תנובה 5% 250 גרם",
    );
  });

  it("normalizes dashes, underscores, punctuation, and repeated whitespace", () => {
    expect(normalizeProductName("  חלב-תנובה_3%   1 ליטר!!! ")).toBe(
      "חלב תנובה 3% 1 ליטר",
    );
    expect(normalizeProductName("מילקי-שוקולד")).toBe("מילקי שוקולד");
  });

  it("normalizes common unit variants", () => {
    expect(normalizeProductName('שמפו לבנדר 700 מ"ל')).toBe(
      "שמפו לבנדר 700 מל",
    );
    expect(normalizeProductName("שמפו לבנדר 700 ml")).toBe(
      "שמפו לבנדר 700 מל",
    );
    expect(normalizeProductName("אורז 1 קילו")).toBe("אורז 1 קג");
    expect(normalizeProductName('אורז 1 ק"ג')).toBe("אורז 1 קג");
    expect(normalizeProductName("מים 1L")).toBe("מים 1 ליטר");
  });

  it("normalizes adjacent unit variants without changing decimals", () => {
    expect(normalizeProductName("חלב 1.5 ליטר")).toBe("חלב 1.5 ליטר");
    expect(normalizeProductName("קוטג 250גרם")).toBe("קוטג 250 גרם");
    expect(normalizeProductName("חמאה שופרסל 200 גר")).toBe(
      "חמאה שופרסל 200 גרם",
    );
    expect(normalizeProductName("קוטג 250g")).toBe("קוטג 250 גרם");
    expect(normalizeProductName("קוטג 250 g")).toBe("קוטג 250 גרם");
    expect(normalizeProductName("קוטג 250 ג'")).toBe("קוטג 250 גרם");
  });

  it("drops leading receipt deal and personal-coupon noise", () => {
    expect(
      normalizeProductName("מבצע: קופ. אישי הנחה קמח חיטה לבן +ם"),
    ).toBe("קמח חיטה לבן");
    expect(normalizeProductName("קופ אישי קפה שחור 200 גר")).toBe(
      "קפה שחור 200 גרם",
    );
    expect(
      normalizeProductName("מוע2ב22 שוקולד חלב אצבעות קינדר 0"),
    ).toBe("שוקולד חלב אצבעות קינדר 0");
    expect(normalizeProductName("קופ אישי 2ב טורטיה זרעי ציה")).toBe(
      "טורטיה זרעי ציה",
    );
    expect(normalizeProductName("קופ אישי2ב טורטיה זרעי ציה")).toBe(
      "טורטיה זרעי ציה",
    );
    expect(normalizeProductName("קופ. אישיהנחה קמח חיטה לבן")).toBe(
      "קמח חיטה לבן",
    );
  });

  it("normalizes narrow catalog abbreviations without dropping package facts", () => {
    expect(normalizeProductName("גל כב.פרסיל קולור 2.5 ל")).toBe(
      "גל כביסה פרסיל קולור 2.5 ליטר",
    );
  });

  it("separates OCR-compressed Hebrew and numeric tokens before unit normalization", () => {
    expect(normalizeProductName("פסק זמן108ג")).toBe("פסק זמן 108 גרם");
    expect(normalizeProductName("פ.זמן108ג")).toBe("פ זמן 108 גרם");
  });

  it("removes trailing receipt multipliers while preserving product package evidence", () => {
    expect(normalizeProductName("ליפטון ילו לייבל100ש1.5*")).toBe(
      "ליפטון ילו לייבל 100 שקיות",
    );
  });

  it("lowercases Latin text without dropping numeric or unit facts", () => {
    expect(normalizeProductName("Shufersal MILK 3% 1L")).toBe(
      "shufersal milk 3% 1 ליטר",
    );
  });

  it("preserves product-distinguishing tokens", () => {
    expect(normalizeProductName('שמפו לבנדר 700 מ"ל')).toContain("לבנדר");
    expect(normalizeProductName("מצות לפסח 500 גרם")).toBe(
      "מצות לפסח 500 גרם",
    );
    expect(normalizeProductName("מועדון גבינה 250 גר")).toBe(
      "מועדון גבינה 250 גרם",
    );
    expect(normalizeProductName("קופסת טונה 160 גר")).toBe(
      "קופסת טונה 160 גרם",
    );
    expect(normalizeProductName("חלב תנובה 3%")).not.toBe(
      normalizeProductName("חלב תנובה 5%"),
    );
    expect(normalizeProductName("יוגורט וניל 500 גרם")).not.toBe(
      normalizeProductName("יוגורט שוקולד 500 גרם"),
    );
    expect(normalizeProductName("אורז 500 גרם")).not.toBe(
      normalizeProductName("אורז 1 קג"),
    );
  });

  it("is deterministic and idempotent", () => {
    const normalized = normalizeProductName("  קוטג׳-תנובה 5 אחוז 250 ג' ");
    expect(normalizeProductName(normalized)).toBe(normalized);
  });
});
