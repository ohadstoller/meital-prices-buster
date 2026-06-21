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

    expect(screen.getByText("מחיר זול שמצאתי")).toBeInTheDocument();
    expect(screen.getByText(/₪194\.20/)).toBeInTheDocument();

    expect(screen.getByText("מצאתי חיסכון")).toBeInTheDocument();
    expect(screen.getByText(/₪53\.60/)).toBeInTheDocument();

    expect(
      screen.getByText(
        /14\s*ראיות זולות מתוך 14 שורות שנקראו\s*·\s*5\s*חיסכונות בולטים/,
      )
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

    expect(screen.getByText("סיכום הקבלה · ראיות זולות בלבד")).toBeInTheDocument();
    expect(screen.getByText("שילמת בשורות עם ראיה")).toBeInTheDocument();
    expect(
      screen.getByText("7 שורות שלא נמצאה להן ראיה זולה בטוחה לא נכנסו לחישוב.")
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
      screen.getByText("3 שורות שלא נמצאה להן ראיה זולה בטוחה לא נכנסו לחישוב.")
    ).toBeInTheDocument();
  });

  it("renders a zero-cheaper-evidence state without savings claims", () => {
    render(
      <SummaryCard
        paidTotal={0}
        fairTotal={0}
        frayerTax={0}
        frayerTaxPct={0}
        itemCount={0}
        receiptLineCount={2}
        unmatchedCount={2}
        outlierCount={0}
      />
    );

    expect(screen.getByText("סיכום הקבלה · אין ראיה זולה בטוחה")).toBeInTheDocument();
    expect(screen.getByText("לא מצאתי חיסכון בטוח")).toBeInTheDocument();
    expect(screen.getByText("2 שורות נקראו, אבל אף שורה לא הוכיחה מחיר זול יותר.")).toBeInTheDocument();
    expect(screen.queryByText("מצאתי חיסכון")).not.toBeInTheDocument();
    expect(screen.queryByText("מחיר זול שמצאתי")).not.toBeInTheDocument();
  });
});
