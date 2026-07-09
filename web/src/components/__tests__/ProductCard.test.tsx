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
    expect(screen.getByText("מחיר זול שמצאתי")).toBeInTheDocument();
    expect(screen.getByText(/רמי לוי/)).toBeInTheDocument();
    expect(screen.getByText(/גבעת שמואל/)).toBeInTheDocument();
    expect(screen.queryByText("מחיר הוגן")).not.toBeInTheDocument();
  });

  it("shows compact match evidence when the API provides it", () => {
    render(
      <ProductCard
        product={{
          ...baseProduct,
          matchEvidence: {
            kind: "runtime_candidate",
            label: "התאמת שם מבוקרת",
            matchedValue: "קוטג תנובה",
            sourceName: "קוטג׳ תנובה 250ג׳",
            sourceBacked: true,
            runtimeOnly: true,
            evaluatorGuarded: true,
          },
        }}
        evidenceNum={3}
      />
    );

    expect(screen.getByText("התאמת שם מבוקרת")).toBeInTheDocument();
  });

  it("keeps the header focused on the product number", () => {
    render(<ProductCard product={baseProduct} evidenceNum={3} />);

    expect(screen.getByText(/מוצר 3/)).toBeInTheDocument();
    expect(screen.queryByText(/ראיה 0?3/)).not.toBeInTheDocument();
    expect(screen.queryByText(/\+₪2\.40/)).not.toBeInTheDocument();
  });

  it("puts paid and cheaper-found prices above the red verdict sentence", () => {
    render(
      <ProductCard
        product={{ ...baseProduct, hasInsight: true }}
        evidenceNum={5}
      />
    );

    const pricePair = screen.getByTestId("verdict-price-pair");
    expect(pricePair).toHaveTextContent("שילמת");
    expect(pricePair).toHaveTextContent("₪7.90");
    expect(pricePair).toHaveTextContent("מחיר זול שמצאתי");
    expect(pricePair).toHaveTextContent("₪5.50");
    expect(pricePair).toHaveTextContent("רמי לוי גבעת שמואל");

    const verdictPct = screen.getByText("שורה תחתונה - שילמת 44% יותר");
    expect(screen.queryByText("+44%")).not.toBeInTheDocument();
    expect(screen.queryByText("מעל המחיר הזול שמצאתי")).not.toBeInTheDocument();
    expect(screen.queryByText("מחיר הוגן")).not.toBeInTheDocument();
    expect(screen.queryByText("מעל המחיר ההוגן")).not.toBeInTheDocument();
    expect(verdictPct).toHaveStyle({ color: "var(--color-red)" });
    expect(
      pricePair.compareDocumentPosition(verdictPct) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });

  it("shows unit prices and quantity for multi-unit receipt rows", () => {
    render(
      <ProductCard
        product={{
          ...baseProduct,
          name: "עוגיות שוקולד ציפס ל",
          pricePaid: 37.2,
          priceFair: 35.7,
          diff: 1.5,
          receiptQuantity: 3,
          receiptUnitPrice: 12.4,
          fairUnitPrice: 11.9,
        }}
        evidenceNum={1}
      />
    );

    expect(screen.getByText("₪12.40")).toBeInTheDocument();
    expect(screen.getByText("₪11.90")).toBeInTheDocument();
    expect(screen.getByText(/3 יחידות/)).toBeInTheDocument();
    expect(screen.getByText(/חיסכון כולל ₪1\.50/)).toBeInTheDocument();
    expect(screen.queryByText(/₪37\.20/)).not.toBeInTheDocument();
  });
});
