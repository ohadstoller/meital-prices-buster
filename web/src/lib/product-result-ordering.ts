import type { MatchedProduct } from "@/types/api";

export function prioritizeProductsWithInsights(
  products: MatchedProduct[],
): MatchedProduct[] {
  const withInsights = products.filter(hasDisplayableInsight);
  const withoutInsights = products.filter((product) => !hasDisplayableInsight(product));
  return [...withInsights, ...withoutInsights];
}

function hasDisplayableInsight(product: MatchedProduct): boolean {
  return product.hasInsight === true && Boolean(product.insight?.text?.trim());
}
