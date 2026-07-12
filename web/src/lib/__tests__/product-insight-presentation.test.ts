import { describe, expect, it } from "vitest";
import {
  projectUniqueInsightDisplay,
  shouldShowInsight,
} from "@/lib/product-insight-presentation";
import type { ChatRevealProduct, MatchedProduct } from "@/types/api";

describe("projectUniqueInsightDisplay", () => {
  it("shows the first copy once while preserving order and distinct insights", () => {
    const products = [
      product("shared_first", "אותו הסבר"),
      product("distinct", "הסבר אחר"),
      product("shared_later", "אותו הסבר"),
    ];

    const projected = projectUniqueInsightDisplay(products);

    expect(projected.map(({ id, showInsight }) => ({ id, showInsight }))).toEqual([
      { id: "shared_first", showInsight: true },
      { id: "distinct", showInsight: true },
      { id: "shared_later", showInsight: false },
    ]);
  });

  it("normalizes Unicode compatibility characters and whitespace before deduping", () => {
    const projected = projectUniqueInsightDisplay([
      product("normalized_first", "  ABC\n הסבר   משותף "),
      product("normalized_later", "ＡＢＣ הסבר משותף"),
    ]);

    expect(projected.map((row) => row.showInsight)).toEqual([true, false]);
  });

  it("does not let ineligible or blank products consume ownership", () => {
    const ineligibleWithPayload = product("ineligible", "אותו הסבר");
    ineligibleWithPayload.hasInsight = false;

    const projected = projectUniqueInsightDisplay([
      ineligibleWithPayload,
      product("blank", "   "),
      product("eligible", "אותו הסבר"),
    ]);

    expect(projected.map((row) => row.showInsight)).toEqual([false, false, true]);
  });

  it("returns cloned products without changing raw match facts or payloads", () => {
    const products = [
      product("first", "אותו הסבר"),
      product("second", "אותו הסבר"),
    ];
    const before = structuredClone(products);

    const projected = projectUniqueInsightDisplay(products);

    expect(products).toEqual(before);
    expect(projected[0]).not.toBe(products[0]);
    expect(projected[1]).not.toBe(products[1]);
    expect(projected[1]).toMatchObject({
      hasInsight: true,
      insight: before[1]?.insight,
      showInsight: false,
    });
  });
});

describe("shouldShowInsight", () => {
  it("honors explicit suppression and falls back for older responses", () => {
    const legacy = product("legacy", "טקסט") as ChatRevealProduct;
    const suppressed = { ...legacy, showInsight: false };
    const malformed = {
      ...legacy,
      insight: { ...legacy.insight!, text: " " },
      showInsight: true,
    };

    expect(shouldShowInsight(legacy)).toBe(true);
    expect(shouldShowInsight(suppressed)).toBe(false);
    expect(shouldShowInsight(malformed)).toBe(false);
  });
});

function product(id: string, insightText?: string): MatchedProduct {
  const hasInsight = insightText !== undefined;

  return {
    id,
    name: id,
    barcode: null,
    pricePaid: 10,
    priceFair: 8,
    diff: 2,
    cheapestChain: "רשת",
    cheapestStore: "סניף",
    cheapestCity: "עיר",
    matchType: "source_code",
    hasInsight,
    ...(hasInsight
      ? {
          insight: {
            category: "למה זה יקר",
            text: insightText,
            reasonCategory: "market_concentration",
          },
        }
      : {}),
  };
}
