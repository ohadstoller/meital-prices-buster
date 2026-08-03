import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "../route";
import { loadScanSession } from "@/lib/server/mvp-catalog-repository";
import { resetRateLimitForTests } from "@/lib/server/rate-limit";
import type { ApiError, ChatStepResponse, ScanResponse } from "@/types/api";

vi.mock("@/lib/server/mvp-catalog-repository", () => ({
  loadScanSession: vi.fn(),
}));

const session: ScanResponse = {
  sessionId: "scan_session_1",
  snapshotDate: "2026-06-16",
  store: {
    name: "MVP proof receipt",
    chain: "manual-demo",
    city: "Ramat Gan",
  },
  summary: {
    paidTotal: 18,
    fairTotal: 18,
    frayerTax: 0,
    frayerTaxPct: 0,
    itemCount: 3,
    receiptLineCount: 3,
    unmatchedCount: 0,
    outlierCount: 0,
    topOutliers: [],
    annualProjection: 0,
  },
  products: [
    buildProduct("matched_1"),
    buildProduct("matched_2"),
    buildProduct("matched_3"),
  ],
};

describe("POST /api/chat-step", () => {
  beforeEach(() => {
    delete process.env.RATE_LIMIT_CHAT_BURST;
    delete process.env.RATE_LIMIT_CHAT_REFILL_PER_MINUTE;
    resetRateLimitForTests();
    vi.mocked(loadScanSession).mockReset();
  });

  it("rate limits chat pagination before loading another session", async () => {
    process.env.RATE_LIMIT_CHAT_BURST = "1";
    process.env.RATE_LIMIT_CHAT_REFILL_PER_MINUTE = "0";
    resetRateLimitForTests();
    vi.mocked(loadScanSession).mockResolvedValue(session);

    const firstResponse = await POST(buildRequest({ sessionId: "scan_session_1", page: 0 }));
    expect(firstResponse.status).toBe(200);

    vi.mocked(loadScanSession).mockClear();
    const response = await POST(buildRequest({ sessionId: "scan_session_1", page: 1 }));
    const body = (await response.json()) as ApiError;

    expect(response.status).toBe(429);
    expect(response.headers.get("retry-after")).toBe("60");
    expect(body.error.code).toBe("RATE_LIMITED");
    expect(loadScanSession).not.toHaveBeenCalled();
  });

  it("pages through products from a persisted session", async () => {
    vi.mocked(loadScanSession).mockResolvedValue(session);

    const response = await POST(buildRequest({ sessionId: "scan_session_1", page: 1 }));
    const body = (await response.json()) as ChatStepResponse;

    expect(loadScanSession).toHaveBeenCalledWith("scan_session_1");
    expect(response.status).toBe(200);
    expect(body.page).toBe(1);
    expect(body.totalPages).toBe(3);
    expect(body.products.map((product) => product.id)).toEqual(["matched_2"]);
    expect(body.isFinalPage).toBe(false);

    const finalResponse = await POST(buildRequest({ sessionId: "scan_session_1", page: 2 }));
    const finalBody = (await finalResponse.json()) as ChatStepResponse;

    expect(finalResponse.status).toBe(200);
    expect(finalBody.page).toBe(2);
    expect(finalBody.totalPages).toBe(3);
    expect(finalBody.products.map((product) => product.id)).toEqual(["matched_3"]);
    expect(finalBody.isFinalPage).toBe(true);
  });

  it("annotates unique insight display across the complete list before paging", async () => {
    const repeatedInsight = "אותו הסבר למספר מוצרים";
    const insightSession: ScanResponse = {
      ...session,
      products: [
        buildProduct("shared_first", repeatedInsight),
        buildProduct("shared_later", repeatedInsight),
        buildProduct("distinct", "הסבר אחר"),
      ],
    };
    const originalProducts = structuredClone(insightSession.products);
    vi.mocked(loadScanSession).mockResolvedValue(insightSession);

    const responses = await Promise.all(
      [0, 1, 2].map((page) =>
        POST(buildRequest({ sessionId: "scan_session_1", page })),
      ),
    );
    const pages = await Promise.all(
      responses.map((response) => response.json() as Promise<ChatStepResponse>),
    );

    expect(pages.map((page) => page.totalPages)).toEqual([3, 3, 3]);
    expect(pages.map((page) => page.products[0]?.showInsight)).toEqual([
      true,
      false,
      true,
    ]);
    expect(pages[1]?.products[0]).toMatchObject({
      id: "shared_later",
      hasInsight: true,
      insight: {
        category: "למה זה יקר",
        text: repeatedInsight,
        reasonCategory: "market_concentration",
      },
      showInsight: false,
    });
    expect(insightSession.products).toEqual(originalProducts);
  });

  it("returns SESSION_LOST when the persisted session is missing or expired", async () => {
    vi.mocked(loadScanSession).mockResolvedValue(null);

    const response = await POST(buildRequest({ sessionId: "expired_session", page: 0 }));
    const body = (await response.json()) as ApiError;

    expect(loadScanSession).toHaveBeenCalledWith("expired_session");
    expect(response.status).toBe(404);
    expect(body.error.code).toBe("SESSION_LOST");
  });

  it("does not load a session when the request does not include a session id", async () => {
    const response = await POST(buildRequest({ sessionId: "", page: 0 }));
    const body = (await response.json()) as ApiError;

    expect(response.status).toBe(404);
    expect(body.error.code).toBe("SESSION_LOST");
    expect(loadScanSession).not.toHaveBeenCalled();
  });

  it("logs unexpected chat failures before returning a safe 503 response", async () => {
    const dependencyError = new Error("database unavailable");
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.mocked(loadScanSession).mockRejectedValueOnce(dependencyError);

    try {
      const response = await POST(
        buildRequest({ sessionId: "scan_session_1", page: 0 }),
      );
      const body = (await response.json()) as ApiError;

      expect(response.status).toBe(503);
      expect(body.error.code).toBe("INTERNAL");
      expect(errorSpy).toHaveBeenCalledWith(
        "[api/chat-step] unhandled request failure",
        dependencyError,
      );
    } finally {
      errorSpy.mockRestore();
    }
  });
});

function buildProduct(
  id: string,
  insightText?: string,
): ScanResponse["products"][number] {
  const hasInsight = insightText !== undefined;

  return {
    id,
    name: "MVP matched product",
    barcode: "7290000000000",
    pricePaid: 6,
    priceFair: 6,
    diff: 0,
    cheapestChain: "MVP chain",
    cheapestStore: "MVP store",
    cheapestCity: "Ramat Gan",
    matchType: "source_code",
    hasInsight,
    ...(hasInsight
      ? {
          insight: {
            category: "למה זה יקר",
            text: insightText,
            reasonCategory: "market_concentration",
          },
        }
      : {}),
  };
}

function buildRequest(body: { sessionId: string; page: number }) {
  return new Request("http://localhost/api/chat-step", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}
