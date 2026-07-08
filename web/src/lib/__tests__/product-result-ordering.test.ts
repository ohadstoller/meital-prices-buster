import { describe, expect, it } from "vitest";
import { prioritizeProductsWithInsights } from "@/lib/product-result-ordering";
import type { MatchedProduct } from "@/types/api";

describe("prioritizeProductsWithInsights", () => {
  it("puts products with real insight text first without changing relative order inside each group", () => {
    const products = [
      product("no_insight_1"),
      product("insight_1", "טקסט תובנה ראשון"),
      product("no_insight_2", ""),
      product("insight_2", "טקסט תובנה שני"),
      product("no_insight_3"),
    ];

    const ordered = prioritizeProductsWithInsights(products);

    expect(ordered.map((row) => row.id)).toEqual([
      "insight_1",
      "insight_2",
      "no_insight_1",
      "no_insight_2",
      "no_insight_3",
    ]);
    expect(products.map((row) => row.id)).toEqual([
      "no_insight_1",
      "insight_1",
      "no_insight_2",
      "insight_2",
      "no_insight_3",
    ]);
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
            category: "market",
            text: insightText,
            reasonCategory: "market",
          },
        }
      : {}),
  };
}
