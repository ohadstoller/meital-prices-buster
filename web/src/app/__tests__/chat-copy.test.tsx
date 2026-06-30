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
    vi.unstubAllGlobals();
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
        "טוב, עברתי על הקבלה שלך. יש לנו על מה לדבר…"
      )
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "ספרי לי עוד" })).toBeInTheDocument();
    expect(screen.queryByText(/שלום, בדקתי/)).not.toBeInTheDocument();
    expect(screen.queryByText("לגלות הכל")).not.toBeInTheDocument();
  });

  it("separates cheaper evidence from located-but-not-cheaper rows", () => {
    useScanSession.getState().setScanResult({
      ...fixture,
      summary: {
        ...fixture.summary,
        paidTotal: 12,
        fairTotal: 9,
        frayerTax: 3,
        frayerTaxPct: 25,
        itemCount: 1,
        matchedCount: 1,
        receiptLineCount: 3,
        unmatchedCount: 2,
        outlierCount: 1,
      },
      products: fixture.products.slice(0, 1),
      unmatchedProducts: [
        {
          id: "u_1",
          name: "שמן זית כתית",
          barcode: "3427154",
          pricePaid: 32.9,
          reason: "matched_runtime_candidate_not_cheaper",
        },
        {
          id: "u_2",
          name: "חלב 3% בנר",
          barcode: "42244",
          pricePaid: 9.9,
          reason: "no_seed_source_match",
        },
      ],
    });

    render(<ChatPage />);

    act(() => {
      vi.advanceTimersByTime(25_000);
    });

    expect(
      screen.getByText(
        "טוב, עברתי על הקבלה שלך. יש לנו על מה לדבר…"
      )
    ).toBeInTheDocument();
    expect(
      screen.getByText("שורה אחת זוהתה, אבל לא היתה זולה יותר. שורה אחת נשארה בלי התאמה בטוחה.")
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "ספרי לי עוד" })).toBeInTheDocument();
  });

  it("reveals one cheaper evidence product per follow-up click", async () => {
    const firstProduct = {
      ...fixture.products[0]!,
      hasInsight: false,
      insight: undefined,
    };
    const secondProduct = fixture.products[1]!;
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            page: 0,
            totalPages: fixture.products.length,
            products: [firstProduct],
            isFinalPage: false,
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        )
      )
    );

    render(<ChatPage />);

    act(() => {
      vi.advanceTimersByTime(25_000);
    });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "ספרי לי עוד" }));
    });
    act(() => {
      vi.advanceTimersByTime(25_000);
    });

    expect(screen.getByText("הנה עוד משהו זול שמצאתי")).toBeInTheDocument();
    expect(screen.getByText(firstProduct.name)).toBeInTheDocument();
    expect(screen.queryByText(secondProduct.name)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "ראיה אחת" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "עוד 2 ראיות" })).not.toBeInTheDocument();
  });

  it("frames zero-product OCR results with located-but-not-cheaper rows", () => {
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
        "טוב, עברתי על הקבלה שלך. יש לנו על מה לדבר…"
      )
    ).toBeInTheDocument();
    expect(screen.getByText("לא מצאתי חיסכון בטוח")).toBeInTheDocument();
    expect(
      screen.getByText("שורה אחת זוהתה, אבל לא היתה זולה יותר. שורה אחת נשארה בלי התאמה בטוחה.")
    ).toBeInTheDocument();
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
    expect(screen.getByText("שורה אחת זוהתה, אבל לא היתה זולה יותר.")).toBeInTheDocument();
    expect(screen.getByText("שורה אחת נשארה בלי התאמה בטוחה.")).toBeInTheDocument();
    expect(
      screen.getByText("אני מעדיפה לפספס חיסכון מאשר להציג השוואה לא בטוחה.")
    ).toBeInTheDocument();
    expect(screen.queryByText("כדאי לשבת רגע.")).not.toBeInTheDocument();
    expect(screen.queryByText(/חופשה ביוון/)).not.toBeInTheDocument();
    expect(screen.queryByText(/תחזית שנתית/)).not.toBeInTheDocument();
  });
});
