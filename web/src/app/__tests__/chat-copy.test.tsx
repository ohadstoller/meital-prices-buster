import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ChatPage from "../chat/page";
import { useScanSession } from "@/store/scan-session";
import type { ChatRevealProduct, ScanResponse } from "@/types/api";
import scanHappy from "@/mocks/fixtures/scan-happy.json";

const navigationMocks = vi.hoisted(() => ({
  push: vi.fn(),
  replace: vi.fn(),
  search: "",
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: navigationMocks.push,
    replace: navigationMocks.replace,
  }),
  useSearchParams: () => new URLSearchParams(navigationMocks.search),
}));

const fixture = scanHappy as ScanResponse;

function mockElementScrollMetrics({
  clientHeight,
  scrollHeight,
}: {
  clientHeight: number;
  scrollHeight: number;
}) {
  const scrollHeightDescriptor = Object.getOwnPropertyDescriptor(
    HTMLElement.prototype,
    "scrollHeight",
  );
  const clientHeightDescriptor = Object.getOwnPropertyDescriptor(
    HTMLElement.prototype,
    "clientHeight",
  );

  Object.defineProperty(HTMLElement.prototype, "scrollHeight", {
    configurable: true,
    get: () => scrollHeight,
  });
  Object.defineProperty(HTMLElement.prototype, "clientHeight", {
    configurable: true,
    get: () => clientHeight,
  });

  return () => {
    if (scrollHeightDescriptor) {
      Object.defineProperty(HTMLElement.prototype, "scrollHeight", scrollHeightDescriptor);
    } else {
      delete (HTMLElement.prototype as { scrollHeight?: number }).scrollHeight;
    }
    if (clientHeightDescriptor) {
      Object.defineProperty(HTMLElement.prototype, "clientHeight", clientHeightDescriptor);
    } else {
      delete (HTMLElement.prototype as { clientHeight?: number }).clientHeight;
    }
  };
}

describe("Chat copy", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    navigationMocks.push.mockClear();
    navigationMocks.replace.mockClear();
    navigationMocks.search = "";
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

  it("hydrates a persisted scan session from the URL before redirecting", async () => {
    useScanSession.getState().reset();
    navigationMocks.search = "sessionId=sess_happy_2026-05-06_001";
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(fixture), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    render(<ChatPage />);

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/scan-session",
      expect.objectContaining({
        body: JSON.stringify({ sessionId: "sess_happy_2026-05-06_001" }),
        method: "POST",
      }),
    );
    expect(useScanSession.getState().sessionId).toBe(fixture.sessionId);
    expect(navigationMocks.replace).not.toHaveBeenCalledWith("/");
  });

  it("shows a subtle scroll hint on the chat surface", async () => {
    const restoreMetrics = mockElementScrollMetrics({
      clientHeight: 320,
      scrollHeight: 1_200,
    });

    try {
      render(<ChatPage />);

      expect(screen.getByTestId("chat-scroll-hint-thumb")).toBeInTheDocument();
      expect(screen.queryByText(/עמוד\s+\d+\s*\/\s*\d+/u)).not.toBeInTheDocument();
    } finally {
      restoreMetrics();
    }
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
      screen.queryByText(
        "דבר אחד נמצא, אבל לא היה זול יותר. דבר אחד בקבלה לא היה מספיק ברור."
      )
    ).not.toBeInTheDocument();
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
    expect(screen.queryByText(/עמוד\s+\d+\s*\/\s*\d+/u)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "עוד משהו" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "עוד 2 ראיות" })).not.toBeInTheDocument();
  });

  it("shows identical insight copy once across pages while keeping all matched verdict cards", async () => {
    const { session, reveals } = duplicateInsightScenario();
    useScanSession.getState().setScanResult(session);
    vi.stubGlobal("fetch", chatStepFetch(reveals));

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
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "עוד משהו" }));
    });
    act(() => {
      vi.advanceTimersByTime(25_000);
    });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "עוד משהו" }));
    });
    act(() => {
      vi.advanceTimersByTime(25_000);
    });

    expect(screen.getByText(reveals[0]!.name)).toBeInTheDocument();
    expect(screen.getByText(reveals[1]!.name)).toBeInTheDocument();
    expect(screen.getByText(reveals[2]!.name)).toBeInTheDocument();
    expect(screen.getAllByText(DUPLICATE_INSIGHT_TEXT)).toHaveLength(1);
    expect(screen.getAllByText(DISTINCT_INSIGHT_TEXT)).toHaveLength(1);
    expect(screen.getAllByText("הא, מצאתי משהו שכואב.")).toHaveLength(2);
    expect(screen.getByText("מצאתי עוד משהו זול")).toBeInTheDocument();
    expect(screen.getAllByText("מונופול")).toHaveLength(2);
    expect(
      screen.getAllByText(/^שורה תחתונה - שילמת \d+% יותר$/u),
    ).toHaveLength(3);
    expect(
      useScanSession
        .getState()
        .revealedProducts.map((product) => product.showInsight),
    ).toEqual([true, false, true]);
  });

  it("keeps duplicate insight suppression after hydrating a persisted session", async () => {
    const { session, reveals } = duplicateInsightScenario();
    useScanSession.getState().reset();
    navigationMocks.search = `sessionId=${session.sessionId}`;
    const fetchMock = vi.fn(
      async (input: unknown, init?: RequestInit): Promise<Response> => {
        if (input === "/api/scan-session") return jsonResponse(session);
        return chatStepResponse(reveals, init);
      },
    );
    vi.stubGlobal("fetch", fetchMock);

    render(<ChatPage />);

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    act(() => {
      vi.advanceTimersByTime(25_000);
    });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "ספרי לי עוד" }));
    });
    act(() => {
      vi.advanceTimersByTime(25_000);
    });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "עוד משהו" }));
    });
    act(() => {
      vi.advanceTimersByTime(25_000);
    });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "עוד משהו" }));
    });
    act(() => {
      vi.advanceTimersByTime(25_000);
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/scan-session",
      expect.objectContaining({
        body: JSON.stringify({ sessionId: session.sessionId }),
        method: "POST",
      }),
    );
    expect(screen.getByText(reveals[0]!.name)).toBeInTheDocument();
    expect(screen.getByText(reveals[1]!.name)).toBeInTheDocument();
    expect(screen.getByText(reveals[2]!.name)).toBeInTheDocument();
    expect(screen.getAllByText(DUPLICATE_INSIGHT_TEXT)).toHaveLength(1);
    expect(screen.getAllByText(DISTINCT_INSIGHT_TEXT)).toHaveLength(1);
    expect(screen.getAllByText("מונופול")).toHaveLength(2);
  });

  it("keeps positive final summary focused on this receipt and public sharing", async () => {
    const firstProduct = {
      ...fixture.products[0]!,
      hasInsight: false,
      insight: undefined,
    };
    useScanSession.getState().setScanResult({
      ...fixture,
      summary: {
        ...fixture.summary,
        itemCount: 1,
        matchedCount: 1,
        receiptLineCount: 1,
        unmatchedCount: 0,
        outlierCount: 1,
        topOutliers: fixture.summary.topOutliers.slice(0, 1),
      },
      products: [firstProduct],
      unmatchedProducts: [],
    });
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            page: 0,
            totalPages: 1,
            products: [firstProduct],
            isFinalPage: true,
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
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "לסיכום" }));
    });
    act(() => {
      vi.advanceTimersByTime(25_000);
    });

    expect(screen.getByText("סיימתי לעבור על הכל.")).toBeInTheDocument();
    expect(screen.getByText("זה קרה בקבלה אחת.")).toBeInTheDocument();
    expect(screen.getByText("עוד אנשים צריכים לדעת.")).toBeInTheDocument();
    expect(screen.getByText("איפה שילמת יותר")).toBeInTheDocument();
    expect(screen.queryByText(/חופשה ביוון/)).not.toBeInTheDocument();
    expect(screen.queryByText(/תחזית שנתית/)).not.toBeInTheDocument();
    expect(screen.queryByText("5 השערוריות")).not.toBeInTheDocument();
    expect(
      screen.queryByText("נשתף את זה? אולי עוד אנשים צריכים לדעת 💛")
    ).not.toBeInTheDocument();
  });

  it("restores the completed summary when returning from the share screen", async () => {
    const firstProduct = {
      ...fixture.products[0]!,
      hasInsight: false,
      insight: undefined,
    };
    useScanSession.getState().setScanResult({
      ...fixture,
      summary: {
        ...fixture.summary,
        itemCount: 1,
        matchedCount: 1,
        receiptLineCount: 1,
        unmatchedCount: 0,
        outlierCount: 1,
        topOutliers: fixture.summary.topOutliers.slice(0, 1),
      },
      products: [firstProduct],
      unmatchedProducts: [],
    });
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            page: 0,
            totalPages: 1,
            products: [firstProduct],
            isFinalPage: true,
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        )
      )
    );

    const { unmount } = render(<ChatPage />);

    act(() => {
      vi.advanceTimersByTime(25_000);
    });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "ספרי לי עוד" }));
    });
    act(() => {
      vi.advanceTimersByTime(25_000);
    });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "לסיכום" }));
    });
    act(() => {
      vi.advanceTimersByTime(25_000);
    });

    expect(screen.getByText("סיימתי לעבור על הכל.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "שיתוף" })).toBeInTheDocument();

    unmount();
    render(<ChatPage />);

    expect(screen.getByText("סיימתי לעבור על הכל.")).toBeInTheDocument();
    expect(screen.getByText("עוד אנשים צריכים לדעת.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "שיתוף" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "ספרי לי עוד" })).not.toBeInTheDocument();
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
    expect(screen.getByText("לא מצאתי משהו זול יותר")).toBeInTheDocument();
    expect(
      screen.queryByText(
        "דבר אחד נמצא, אבל לא היה זול יותר. דבר אחד בקבלה לא היה מספיק ברור."
      )
    ).not.toBeInTheDocument();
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
    expect(screen.getByText("לא מצאתי משהו זול יותר.")).toBeInTheDocument();
    expect(screen.getByText("דבר אחד נמצא, אבל לא היה זול יותר.")).toBeInTheDocument();
    expect(screen.getByText("דבר אחד בקבלה לא היה מספיק ברור.")).toBeInTheDocument();
    expect(screen.getByText("אני לא מנחשת חיסכון.")).toBeInTheDocument();
    expect(screen.queryByText("כדאי לשבת רגע.")).not.toBeInTheDocument();
    expect(screen.queryByText(/חופשה ביוון/)).not.toBeInTheDocument();
    expect(screen.queryByText(/תחזית שנתית/)).not.toBeInTheDocument();
  });
});

const DUPLICATE_INSIGHT_TEXT =
  "כולה קמח, אבל עדיין אין סיבה להציג את אותו הסבר פעמיים.";
const DISTINCT_INSIGHT_TEXT =
  "זה הסבר אחר, ולכן הוא צריך להופיע גם אחרי שכפול שהוסתר.";

function duplicateInsightScenario(): {
  session: ScanResponse;
  reveals: ChatRevealProduct[];
} {
  const insight = {
    category: "ריכוזיות בשוק הקמח",
    text: DUPLICATE_INSIGHT_TEXT,
    reasonCategory: "market_concentration",
  };
  const products: ScanResponse["products"] = [
    {
      ...fixture.products[0]!,
      id: "flour_first",
      name: "קמח רב תכליתי 500 גרם",
      hasInsight: true,
      insight,
    },
    {
      ...fixture.products[1]!,
      id: "flour_duplicate",
      name: "קמח חיטה מלא 1 קילו",
      hasInsight: true,
      insight,
    },
    {
      ...fixture.products[2]!,
      id: "distinct_product",
      name: "אבקת כביסה אריאל קולור",
      hasInsight: true,
      insight: {
        category: "ריכוזיות בשוק חומרי הכביסה",
        text: DISTINCT_INSIGHT_TEXT,
        reasonCategory: "market_concentration",
      },
    },
  ];

  return {
    session: {
      ...fixture,
      summary: {
        ...fixture.summary,
        itemCount: products.length,
        matchedCount: products.length,
        receiptLineCount: products.length,
        unmatchedCount: 0,
        outlierCount: products.length,
        topOutliers: products.map(({ id, name, diff }) => ({ id, name, diff })),
      },
      products,
      unmatchedProducts: [],
    },
    reveals: [
      { ...products[0]!, showInsight: true },
      { ...products[1]!, showInsight: false },
      { ...products[2]!, showInsight: true },
    ],
  };
}

function chatStepFetch(reveals: ChatRevealProduct[]) {
  return vi.fn(async (_input: unknown, init?: RequestInit): Promise<Response> =>
    chatStepResponse(reveals, init),
  );
}

function chatStepResponse(
  reveals: ChatRevealProduct[],
  init?: RequestInit,
): Response {
  const request = JSON.parse(String(init?.body)) as { page: number };
  const product = reveals[request.page];
  return jsonResponse({
    page: request.page,
    totalPages: reveals.length,
    products: product ? [product] : [],
    isFinalPage: request.page >= reveals.length - 1,
  });
}

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}
