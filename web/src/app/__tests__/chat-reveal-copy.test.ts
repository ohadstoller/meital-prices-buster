import { describe, expect, it } from "vitest";
import { revealOpenerFor } from "../chat/reveal-copy";
import type { ChatRevealProduct } from "@/types/api";

function product(overrides: Partial<ChatRevealProduct> = {}) {
  return {
    id: "p1",
    name: "קורנפלקס",
    hasInsight: false,
    ...overrides,
  } as ChatRevealProduct;
}

describe("chat reveal copy", () => {
  it("varies one-product reveal openers by page", () => {
    const products = [product()];

    expect(revealOpenerFor(products, 0)).toBe("הנה עוד משהו זול שמצאתי");
    expect(revealOpenerFor(products, 1)).toBe("מצאתי עוד משהו זול");
    expect(revealOpenerFor(products, 2)).toBe("יש פה עוד משהו זול יותר");
    expect(revealOpenerFor(products, 3)).toBe("גם כאן מצאתי מחיר זול יותר");
  });

  it("keeps the selected opener stable for the same reveal page", () => {
    const products = [product()];

    expect(revealOpenerFor(products, 5)).toBe(revealOpenerFor(products, 5));
  });

  it("varies multi-product reveal openers by page", () => {
    const products = [product({ id: "p1" }), product({ id: "p2" })];

    expect(revealOpenerFor(products, 0)).toBe("הנה 2 דברים זולים נוספים.");
    expect(revealOpenerFor(products, 1)).toBe("מצאתי עוד 2 דברים זולים.");
    expect(revealOpenerFor(products, 2)).toBe("יש פה עוד 2 דברים זולים.");
  });

  it("keeps the insight opener focused", () => {
    expect(
      revealOpenerFor(
        [
          product({
            hasInsight: true,
            insight: { category: "ריכוזיות", text: "הסבר חדש" },
          }),
        ],
        2,
      ),
    ).toBe(
      "הא, מצאתי משהו שכואב."
    );
  });

  it("uses a regular opener when a matched insight was already shown", () => {
    expect(
      revealOpenerFor(
        [
          product({
            hasInsight: true,
            insight: { category: "ריכוזיות", text: "אותו הסבר" },
            showInsight: false,
          }),
        ],
        2,
      ),
    ).toBe("יש פה עוד משהו זול יותר");
  });
});
