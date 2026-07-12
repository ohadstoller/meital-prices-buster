import type { MatchedProduct } from "@/types/api";
import { hasDisplayableInsight } from "@/lib/product-insight-displayability";

export function prioritizeProductsWithInsights(
  products: MatchedProduct[],
): MatchedProduct[] {
  const withInsights = products.filter(hasDisplayableInsight);
  const withoutInsights = products.filter((product) => !hasDisplayableInsight(product));
  return [...withInsights, ...withoutInsights];
}
