import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "../route";
import { loadScanSession } from "@/lib/server/mvp-catalog-repository";
import type { ApiError, ScanResponse } from "@/types/api";

vi.mock("@/lib/server/mvp-catalog-repository", () => ({
  loadScanSession: vi.fn(),
}));

const session: ScanResponse = {
  sessionId: "scan_session_1",
  snapshotDate: "2026-07-08",
  store: {
    name: "Pointer proof",
    chain: "manual-demo",
    city: "Ramat Gan",
  },
  summary: {
    paidTotal: 29.9,
    fairTotal: 14.4,
    frayerTax: 15.5,
    frayerTaxPct: 51.84,
    itemCount: 1,
    matchedCount: 1,
    receiptLineCount: 1,
    unmatchedCount: 0,
    outlierCount: 1,
    topOutliers: [{ id: "matched_1", name: "אבקת וניש לכביסה לבנה480", diff: 15.5 }],
    annualProjection: 806,
  },
  products: [
    {
      id: "matched_1",
      name: "אבקת וניש לכביסה לבנה480",
      barcode: "7290112005045",
      pricePaid: 29.9,
      priceFair: 14.4,
      diff: 15.5,
      cheapestChain: "MVP chain",
      cheapestStore: "MVP store",
      cheapestCity: "Ramat Gan",
      matchType: "source_code",
      hasInsight: true,
      insight: {
        category: "market_concentration",
        text: "אבקת כביסה זה סבון לבגדים.",
        reasonCategory: "market_concentration",
      },
    },
  ],
  unmatchedProducts: [],
};

describe("POST /api/scan-session", () => {
  beforeEach(() => {
    vi.mocked(loadScanSession).mockReset();
  });

  it("returns a persisted scan session by id", async () => {
    vi.mocked(loadScanSession).mockResolvedValue(session);

    const response = await POST(buildRequest("a3a08e95-4e4f-4992-aa6a-da51ca3b2fc5"));
    const body = (await response.json()) as ScanResponse;

    expect(loadScanSession).toHaveBeenCalledWith(
      "a3a08e95-4e4f-4992-aa6a-da51ca3b2fc5",
    );
    expect(response.status).toBe(200);
    expect(body.sessionId).toBe("scan_session_1");
    expect(body.products[0]?.insight?.text).toContain("אבקת כביסה");
  });

  it("returns SESSION_LOST when the session is missing or expired", async () => {
    vi.mocked(loadScanSession).mockResolvedValue(null);

    const response = await POST(buildRequest("b4b18ef8-2b5f-4c5a-8571-9da7b4e58949"));
    const body = (await response.json()) as ApiError;

    expect(loadScanSession).toHaveBeenCalledWith(
      "b4b18ef8-2b5f-4c5a-8571-9da7b4e58949",
    );
    expect(response.status).toBe(404);
    expect(body.error.code).toBe("SESSION_LOST");
  });

  it("does not load a session when the request does not include a session id", async () => {
    const response = await POST(buildRequest(""));
    const body = (await response.json()) as ApiError;

    expect(loadScanSession).not.toHaveBeenCalled();
    expect(response.status).toBe(404);
    expect(body.error.code).toBe("SESSION_LOST");
  });

  it("does not load a session when the request id is not a UUID", async () => {
    const response = await POST(buildRequest("scan_session_1"));
    const body = (await response.json()) as ApiError;

    expect(loadScanSession).not.toHaveBeenCalled();
    expect(response.status).toBe(404);
    expect(body.error.code).toBe("SESSION_LOST");
  });
});

function buildRequest(sessionId: string) {
  return new Request("http://localhost/api/scan-session", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ sessionId }),
  });
}
