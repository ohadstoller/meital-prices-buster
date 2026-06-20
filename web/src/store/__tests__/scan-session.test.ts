import { describe, it, expect, beforeEach } from "vitest";
import { useScanSession } from "../scan-session";
import type { ScanResponse } from "@/types/api";

const fixture: ScanResponse = {
  sessionId: "sess_test",
  snapshotDate: "2026-05-01",
  store: { name: "שופרסל דיל", chain: "שופרסל", city: "רמת גן" },
  summary: {
    paidTotal: 100,
    fairTotal: 80,
    frayerTax: 20,
    frayerTaxPct: 25,
    itemCount: 5,
    matchedCount: 1,
    receiptLineCount: 3,
    unmatchedCount: 2,
    outlierCount: 2,
    topOutliers: [{ id: "p1", name: "X", diff: 10 }],
    annualProjection: 1040,
  },
  products: [
    {
      id: "p1",
      name: "X",
      barcode: null,
      pricePaid: 10,
      priceFair: 6,
      diff: 4,
      cheapestChain: "Y",
      cheapestStore: "Y",
      cheapestCity: "Z",
      matchType: "runtime_candidate",
      hasInsight: false,
    },
  ],
  unmatchedProducts: [
    {
      id: "u1",
      name: "לא מזוהה",
      barcode: "123",
      pricePaid: 10,
      reason: "no_seed_source_match",
    },
    {
      id: "u2",
      name: "עוד לא מזוהה",
      barcode: null,
      pricePaid: 20,
      reason: "missing_source_code",
    },
  ],
};

describe("useScanSession", () => {
  beforeEach(() => {
    useScanSession.getState().reset();
  });

  it("starts in an empty state", () => {
    const s = useScanSession.getState();
    expect(s.sessionId).toBeNull();
    expect(s.products).toEqual([]);
    expect(s.revealedProducts).toEqual([]);
    expect(s.uploadFile).toBeNull();
  });

  it("keeps the selected receipt file only in memory with the preview URL", () => {
    const file = new File(["receipt"], "receipt.jpg", { type: "image/jpeg" });
    useScanSession.getState().setUploadPreview("blob:test", file);

    const s = useScanSession.getState();
    expect(s.uploadPreviewUrl).toBe("blob:test");
    expect(s.uploadFile).toBe(file);
  });

  it("hydrates from a ScanResponse via setScanResult", () => {
    useScanSession.getState().setScanResult(fixture);
    const s = useScanSession.getState();
    expect(s.sessionId).toBe("sess_test");
    expect(s.snapshotDate).toBe("2026-05-01");
    expect(s.frayerTax).toBe(20);
    expect(s.matchedCount).toBe(1);
    expect(s.receiptLineCount).toBe(3);
    expect(s.unmatchedCount).toBe(2);
    expect(s.products).toHaveLength(1);
    expect(s.unmatchedProducts).toHaveLength(2);
    expect(s.revealedProducts).toEqual([]); // not revealed yet
  });

  it("appends revealed products and updates pagination", () => {
    useScanSession.getState().setScanResult(fixture);
    useScanSession.getState().appendRevealedProducts(fixture.products);
    useScanSession.getState().setPagination(1, 1);
    const s = useScanSession.getState();
    expect(s.revealedProducts).toHaveLength(1);
    expect(s.currentPage).toBe(1);
    expect(s.totalPages).toBe(1);
  });

  it("reset clears all state back to initial", () => {
    useScanSession.getState().setScanResult(fixture);
    useScanSession.getState().reset();
    const s = useScanSession.getState();
    expect(s.sessionId).toBeNull();
    expect(s.products).toEqual([]);
    expect(s.unmatchedProducts).toEqual([]);
    expect(s.uploadFile).toBeNull();
  });
});
