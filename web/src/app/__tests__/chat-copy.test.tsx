import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ChatPage from "../chat/page";
import { useScanSession } from "@/store/scan-session";
import type { ScanResponse } from "@/types/api";
import scanHappy from "@/mocks/fixtures/scan-happy.json";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
  }),
}));

const fixture = scanHappy as ScanResponse;

describe("Chat copy", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    HTMLElement.prototype.scrollTo = vi.fn();
    useScanSession.getState().reset();
    useScanSession.getState().setScanResult(fixture);
  });

  afterEach(() => {
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
    useScanSession.getState().reset();
  });

  it("frames upload results as safe cheaper evidence and keeps the first CTA", () => {
    render(<ChatPage />);

    act(() => {
      vi.advanceTimersByTime(25_000);
    });

    expect(
      screen.getByText(
        "טוב, עברתי על הקבלה שהעלאת. אני מציגה רק שורות שבהן מצאתי ראיה בטוחה למחיר זול יותר."
      )
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "ספרי לי עוד" })).toBeInTheDocument();
    expect(screen.queryByText(/שלום, בדקתי/)).not.toBeInTheDocument();
    expect(screen.queryByText("לגלות הכל")).not.toBeInTheDocument();
  });

  it("frames zero-product OCR results as no safe cheaper evidence", () => {
    useScanSession.getState().setScanResult({
      ...fixture,
      summary: {
        ...fixture.summary,
        paidTotal: 0,
        fairTotal: 0,
        frayerTax: 0,
        frayerTaxPct: 0,
        itemCount: 0,
        matchedCount: 0,
        receiptLineCount: 2,
        unmatchedCount: 2,
        outlierCount: 0,
        topOutliers: [],
        annualProjection: 0,
      },
      products: [],
      unmatchedProducts: [
        {
          id: "u_1",
          name: "גל כביסה פרסיל 2.5 ליטר",
          barcode: "3834413",
          pricePaid: 29.9,
          reason: "matched_runtime_candidate_not_cheaper",
        },
        {
          id: "u_2",
          name: "שניצל דק טרי פרימיום קג ימ",
          barcode: null,
          pricePaid: 4,
          reason: "missing_code",
        },
      ],
    });

    render(<ChatPage />);

    act(() => {
      vi.advanceTimersByTime(25_000);
    });

    expect(
      screen.getByText(
        "טוב, עברתי על הקבלה שהעלאת. לא מצאתי ראיה בטוחה למחיר זול יותר, אז אני לא מציגה חיסכון."
      )
    ).toBeInTheDocument();
    expect(screen.getByText("לא מצאתי חיסכון בטוח")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "לסיכום" })).toBeInTheDocument();
    expect(screen.queryByText("ספרי לי עוד")).not.toBeInTheDocument();
  });

  it("keeps zero-product summary copy free of annual savings claims", () => {
    useScanSession.getState().setScanResult({
      ...fixture,
      summary: {
        ...fixture.summary,
        paidTotal: 0,
        fairTotal: 0,
        frayerTax: 0,
        frayerTaxPct: 0,
        itemCount: 0,
        matchedCount: 0,
        receiptLineCount: 2,
        unmatchedCount: 2,
        outlierCount: 0,
        topOutliers: [],
        annualProjection: 0,
      },
      products: [],
      unmatchedProducts: [
        {
          id: "u_1",
          name: "גל כביסה פרסיל 2.5 ליטר",
          barcode: "3834413",
          pricePaid: 29.9,
          reason: "matched_runtime_candidate_not_cheaper",
        },
        {
          id: "u_2",
          name: "שניצל דק טרי פרימיום קג ימ",
          barcode: null,
          pricePaid: 4,
          reason: "missing_code",
        },
      ],
    });

    render(<ChatPage />);

    act(() => {
      vi.advanceTimersByTime(25_000);
    });
    fireEvent.click(screen.getByRole("button", { name: "לסיכום" }));
    act(() => {
      vi.advanceTimersByTime(25_000);
    });

    expect(screen.getByText("סיימתי לעבור על הקבלה.")).toBeInTheDocument();
    expect(screen.getByText("לא מצאתי ראיה בטוחה למחיר זול יותר.")).toBeInTheDocument();
    expect(
      screen.getByText("אני מעדיפה לפספס חיסכון מאשר להציג השוואה לא בטוחה.")
    ).toBeInTheDocument();
    expect(screen.queryByText("כדאי לשבת רגע.")).not.toBeInTheDocument();
    expect(screen.queryByText(/חופשה ביוון/)).not.toBeInTheDocument();
    expect(screen.queryByText(/תחזית שנתית/)).not.toBeInTheDocument();
  });
});
