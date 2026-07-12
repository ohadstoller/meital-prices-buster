import type { ChatRevealProduct, MatchedProduct } from "@/types/api";
import { hasDisplayableInsight } from "@/lib/product-insight-displayability";

export function projectUniqueInsightDisplay(
  products: MatchedProduct[],
): ChatRevealProduct[] {
  const seenInsightBodies = new Set<string>();

  return products.map((product) => {
    if (!hasDisplayableInsight(product)) {
      return { ...product, showInsight: false };
    }

    const insightKey = normalizeInsightBody(product.insight.text);
    const showInsight = !seenInsightBodies.has(insightKey);
    seenInsightBodies.add(insightKey);

    return { ...product, showInsight };
  });
}

export function shouldShowInsight(product: ChatRevealProduct): boolean {
  return hasDisplayableInsight(product) && (product.showInsight ?? true);
}

function normalizeInsightBody(text: string): string {
  return text.normalize("NFKC").replace(/\s+/gu, " ").trim();
}
