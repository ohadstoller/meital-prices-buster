import type { MatchedProduct } from "@/types/api";

export type DisplayableInsightProduct = MatchedProduct & {
  hasInsight: true;
  insight: NonNullable<MatchedProduct["insight"]>;
};

export function hasDisplayableInsight<T extends MatchedProduct>(
  product: T,
): product is T & DisplayableInsightProduct {
  return product.hasInsight === true && Boolean(product.insight?.text?.trim());
}
