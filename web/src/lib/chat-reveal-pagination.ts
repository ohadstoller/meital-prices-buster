import type { ChatStepResponse, MatchedProduct } from "@/types/api";
import { projectUniqueInsightDisplay } from "@/lib/product-insight-presentation";

export const CHAT_REVEAL_PAGE_SIZE = 1;

export function paginateChatRevealProducts(
  products: MatchedProduct[],
  requestedPage: number
): ChatStepResponse {
  const page = Math.max(0, requestedPage);
  const start = page * CHAT_REVEAL_PAGE_SIZE;
  const projectedProducts = projectUniqueInsightDisplay(products);
  const pageProducts = projectedProducts.slice(
    start,
    start + CHAT_REVEAL_PAGE_SIZE,
  );
  return {
    page,
    totalPages: Math.max(
      1,
      Math.ceil(projectedProducts.length / CHAT_REVEAL_PAGE_SIZE),
    ),
    products: pageProducts,
    isFinalPage: start + CHAT_REVEAL_PAGE_SIZE >= projectedProducts.length,
  };
}
