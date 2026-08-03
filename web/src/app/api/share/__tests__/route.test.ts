import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "../route";
import { loadScanSession } from "@/lib/server/mvp-catalog-repository";
import { resetRateLimitForTests } from "@/lib/server/rate-limit";
import type { ApiError, ScanResponse } from "@/types/api";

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
    paidTotal: 17.9,
    fairTotal: 17.9,
    frayerTax: 0,
    frayerTaxPct: 0,
    itemCount: 2,
    receiptLineCount: 3,
    unmatchedCount: 1,
    outlierCount: 0,
    topOutliers: [],
    annualProjection: 0,
  },
  products: [
    {
      id: "matched_1",
      name: "חלב תנובה 3% 1 ליטר",
      barcode: "7290004131074",
      pricePaid: 6.9,
      priceFair: 6.9,
      diff: 0,
      cheapestChain: "שופרסל",
      cheapestStore: "שופרסל אבן גבירול",
      cheapestCity: "תל אביב",
      matchType: "barcode",
      hasInsight: false,
    },
    {
      id: "matched_2",
      name: "במבה אסם 80 גרם",
      barcode: "7290000066318",
      pricePaid: 11,
      priceFair: 11,
      diff: 0,
      cheapestChain: "רמי לוי",
      cheapestStore: "רמי לוי רמת החייל",
      cheapestCity: "תל אביב",
      matchType: "barcode",
      hasInsight: false,
    },
  ],
  unmatchedProducts: [
    {
      id: "unmatched_1",
      name: "שורה לא מזוהה",
      barcode: null,
      pricePaid: 4.5,
      reason: "missing_code",
    },
  ],
  capabilityFlags: {
    dbSeedRead: true,
    sourceCodeExactMatchingEnabled: true,
    activeAliasMatchingEnabled: false,
    fuzzyMatchingEnabled: false,
    ocrProviderConfigured: true,
    ocrProviderExecutionAllowed: true,
    storePricesAvailable: false,
    livePriceComparisonReady: false,
  },
};

describe("POST /api/share", () => {
  beforeEach(() => {
    delete process.env.RATE_LIMIT_SHARE_BURST;
    delete process.env.RATE_LIMIT_SHARE_REFILL_PER_MINUTE;
    resetRateLimitForTests();
    vi.mocked(loadScanSession).mockReset();
  });

  it("rate limits share rendering before loading another session", async () => {
    process.env.RATE_LIMIT_SHARE_BURST = "1";
    process.env.RATE_LIMIT_SHARE_REFILL_PER_MINUTE = "0";
    resetRateLimitForTests();
    vi.mocked(loadScanSession).mockResolvedValue(session);

    const firstResponse = await POST(buildRequest("scan_session_1"));
    expect(firstResponse.status).toBe(200);

    vi.mocked(loadScanSession).mockClear();
    const response = await POST(buildRequest("scan_session_1"));
    const body = (await response.json()) as ApiError;

    expect(response.status).toBe(429);
    expect(response.headers.get("retry-after")).toBe("60");
    expect(body.error.code).toBe("RATE_LIMITED");
    expect(loadScanSession).not.toHaveBeenCalled();
  });

  it("renders a PNG from the persisted scan-session facts", async () => {
    vi.mocked(loadScanSession).mockResolvedValue(session);

    const response = await POST(buildRequest("scan_session_1"));
    const bytes = new Uint8Array(await response.arrayBuffer());

    expect(loadScanSession).toHaveBeenCalledWith("scan_session_1");
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/png");
    expect(response.headers.get("content-disposition")).toBe(
      "inline; filename=meital-receipt-check.png",
    );
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(Array.from(bytes.slice(0, 8))).toEqual([
      0x89,
      0x50,
      0x4e,
      0x47,
      0x0d,
      0x0a,
      0x1a,
      0x0a,
    ]);
    expect(bytes.length).toBeGreaterThan(1000);
  });

  it("returns SESSION_LOST when the persisted session is missing or expired", async () => {
    vi.mocked(loadScanSession).mockResolvedValue(null);

    const response = await POST(buildRequest("expired_session"));
    const body = (await response.json()) as ApiError;

    expect(response.status).toBe(404);
    expect(body.error.code).toBe("SESSION_LOST");
  });

  it("does not load a session when the request does not include a session id", async () => {
    const response = await POST(buildRequest(""));
    const body = (await response.json()) as ApiError;

    expect(response.status).toBe(404);
    expect(body.error.code).toBe("SESSION_LOST");
    expect(loadScanSession).not.toHaveBeenCalled();
  });

  it("logs unexpected share failures before returning a safe 503 response", async () => {
    const dependencyError = new Error("database unavailable");
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.mocked(loadScanSession).mockRejectedValueOnce(dependencyError);

    try {
      const response = await POST(buildRequest("scan_session_1"));
      const body = (await response.json()) as ApiError;

      expect(response.status).toBe(503);
      expect(body.error.code).toBe("PNG_RENDER");
      expect(errorSpy).toHaveBeenCalledWith(
        "[api/share] unhandled request failure",
        dependencyError,
      );
    } finally {
      errorSpy.mockRestore();
    }
  });
});

function buildRequest(sessionId: string) {
  return new Request("http://localhost/api/share", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ sessionId }),
  });
}
