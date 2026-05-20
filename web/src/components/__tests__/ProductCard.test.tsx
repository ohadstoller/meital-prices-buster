import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { ProductCard } from "../ProductCard";
import type { MatchedProduct } from "@/types/api";

const baseProduct: MatchedProduct = {
  id: "p_test",
  name: "קוטג׳ תנובה 250ג׳",
  barcode: "7290000000001",
  pricePaid: 7.9,
  priceFair: 5.5,
  diff: 2.4,
  cheapestChain: "רמי לוי",
  cheapestStore: "רמי לוי",
  cheapestCity: "גבעת שמואל",
  matchType: "barcode",
  hasInsight: false,
};

describe("ProductCard", () => {
  it("renders the product name", () => {
    render(<ProductCard product={baseProduct} evidenceNum={3} />);
    expect(screen.getByText("קוטג׳ תנובה 250ג׳")).toBeInTheDocument();
  });

  it("formats prices in ILS with the shekel sign", () => {
    render(<ProductCard product={baseProduct} evidenceNum={3} />);
    expect(screen.getByText(/₪7\.90/)).toBeInTheDocument();
    expect(screen.getByText(/₪5\.50/)).toBeInTheDocument();
  });

  it("shows the cheapest chain and city when no verdict is forced", () => {
    render(<ProductCard product={baseProduct} evidenceNum={3} />);
    expect(screen.getByText(/רמי לוי/)).toBeInTheDocument();
    expect(screen.getByText(/גבעת שמואל/)).toBeInTheDocument();
  });

  it("renders the +₪ overcharge in the evidence header", () => {
    render(<ProductCard product={baseProduct} evidenceNum={3} />);
    expect(screen.getByText(/\+₪2\.40/)).toBeInTheDocument();
  });

  it("renders the evidence number padded to two digits", () => {
    render(<ProductCard product={baseProduct} evidenceNum={3} />);
    expect(screen.getByText(/ראיה 03/)).toBeInTheDocument();
  });

  it("renders a heavy verdict % when product has an insight", () => {
    render(
      <ProductCard
        product={{ ...baseProduct, hasInsight: true }}
        evidenceNum={5}
      />
    );
    // 2.4 / 5.5 ≈ 44% — formatted as +44%
    expect(screen.getByText(/\+\d+%/)).toBeInTheDocument();
  });
});
