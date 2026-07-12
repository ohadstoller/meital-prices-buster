import { shouldShowInsight } from "@/lib/product-insight-presentation";
import type { ChatRevealProduct } from "@/types/api";

const singleProductOpeners = [
  "הנה עוד משהו זול שמצאתי",
  "מצאתי עוד משהו זול",
  "יש פה עוד משהו זול יותר",
  "גם כאן מצאתי מחיר זול יותר",
];

const multiProductOpeners = [
  (count: number) => `הנה ${count} דברים זולים נוספים.`,
  (count: number) => `מצאתי עוד ${count} דברים זולים.`,
  (count: number) => `יש פה עוד ${count} דברים זולים.`,
];

export function revealOpenerFor(products: ChatRevealProduct[], page: number) {
  if (products.length === 0) return "אין עוד משהו זול יותר להציג.";
  if (products.some(shouldShowInsight)) return "הא, מצאתי משהו שכואב.";

  if (products.length === 1) {
    return singleProductOpeners[variantIndex(page, singleProductOpeners.length)];
  }

  return multiProductOpeners[variantIndex(page, multiProductOpeners.length)](
    products.length
  );
}

function variantIndex(page: number, length: number) {
  if (!Number.isFinite(page) || length <= 0) return 0;
  return Math.abs(Math.trunc(page)) % length;
}
