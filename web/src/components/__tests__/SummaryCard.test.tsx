import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { SummaryCard } from "../SummaryCard";

describe("SummaryCard", () => {
  it("renders the three totals and the meta line", () => {
    render(
      <SummaryCard
        paidTotal={247.8}
        fairTotal={194.2}
        frayerTax={53.6}
        frayerTaxPct={21.6}
        itemCount={14}
        outlierCount={5}
      />
    );

    expect(screen.getByText("שילמת בפועל")).toBeInTheDocument();
    expect(screen.getByText(/₪247\.80/)).toBeInTheDocument();

    expect(screen.getByText("הזול ביותר")).toBeInTheDocument();
    expect(screen.getByText(/₪194\.20/)).toBeInTheDocument();

    expect(screen.getByText("הפסדת")).toBeInTheDocument();
    expect(screen.getByText(/₪53\.60/)).toBeInTheDocument();

    expect(
      screen.getByText(/14\s*מוצרים\s*·\s*5\s*חורגים בולטים/)
    ).toBeInTheDocument();
    expect(screen.getByText("סיכום הקבלה · קבלה זו")).toBeInTheDocument();
    expect(screen.queryByText(/מס הפראייר/)).not.toBeInTheDocument();
    expect(screen.queryByText("שוד יום")).not.toBeInTheDocument();
  });

  it("marks totals as matched-only when receipt rows remain unmatched", () => {
    render(
      <SummaryCard
        paidTotal={59.9}
        fairTotal={50.1}
        frayerTax={9.8}
        frayerTaxPct={16.4}
        itemCount={2}
        receiptLineCount={9}
        unmatchedCount={7}
        outlierCount={1}
      />
    );

    expect(screen.getByText("סיכום הקבלה · שורות שהתאמתי")).toBeInTheDocument();
    expect(screen.getByText("שילמת בשורות שהתאמתי")).toBeInTheDocument();
    expect(
      screen.getByText("7 שורות בלי התאמה בטוחה לא נכנסו לחישוב.")
    ).toBeInTheDocument();
  });

  it("derives the unmatched count from receipt line count when needed", () => {
    render(
      <SummaryCard
        paidTotal={59.9}
        fairTotal={50.1}
        frayerTax={9.8}
        frayerTaxPct={16.4}
        itemCount={2}
        receiptLineCount={5}
        outlierCount={1}
      />
    );

    expect(
      screen.getByText("3 שורות בלי התאמה בטוחה לא נכנסו לחישוב.")
    ).toBeInTheDocument();
  });
});
