import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  loadScanSession,
  purgeExpiredScanSessions,
} from "../mvp-catalog-repository";
import { queryDatabase } from "../db";

vi.mock("../db", () => ({
  queryDatabase: vi.fn(),
}));

const mockedQueryDatabase = vi.mocked(queryDatabase);

describe("scan session repository expiration behavior", () => {
  beforeEach(() => {
    mockedQueryDatabase.mockReset();
  });

  it("loads only active scan sessions", async () => {
    mockedQueryDatabase.mockResolvedValueOnce({
      rows: [
        {
          id: "scan_session_1",
          chain_name: "manual-demo",
          store_name: "MVP proof store",
          snapshot_date: "2026-06-16",
          receipt_paid_total: "10.00",
          matched_paid_total: "6.00",
          fair_total: "6.00",
          frayer_tax: "0.00",
          matched_products: [
            {
              id: "matched_1",
              name: "MVP matched product",
              barcode: "7290000000000",
              pricePaid: 6,
              priceFair: 6,
              diff: 0,
              cheapestChain: "MVP chain",
              cheapestStore: "MVP store",
              cheapestCity: "Ramat Gan",
              matchType: "source_code",
              hasInsight: false,
            },
          ],
          unmatched_summary: {
            unmatchedProducts: [
              {
                id: "unmatched_1",
                name: "Unmatched line",
                barcode: null,
                pricePaid: 4,
                reason: "missing_code",
              },
            ],
          },
        },
      ],
      rowCount: 1,
    });

    const session = await loadScanSession("scan_session_1");

    expect(String(mockedQueryDatabase.mock.calls[0][0])).toContain("expires_at > now()");
    expect(session?.sessionId).toBe("scan_session_1");
    expect(session?.summary.paidTotal).toBe(6);
    expect(session?.summary.receiptLineCount).toBe(2);
    expect(mockedQueryDatabase).toHaveBeenCalledTimes(1);
  });

  it("loads persisted sessions with insight products first", async () => {
    mockedQueryDatabase.mockResolvedValueOnce({
      rows: [
        {
          id: "scan_session_1",
          chain_name: "manual-demo",
          store_name: "MVP proof store",
          snapshot_date: "2026-06-16",
          receipt_paid_total: "20.00",
          matched_paid_total: "20.00",
          fair_total: "14.00",
          frayer_tax: "6.00",
          matched_products: [
            persistedProduct("without_insight", false),
            persistedProduct("with_insight", true),
            persistedProduct("without_insight_2", false),
          ],
          unmatched_summary: {
            unmatchedProducts: [],
          },
        },
      ],
      rowCount: 1,
    });

    const session = await loadScanSession("scan_session_1");

    expect(session?.products.map((product) => product.id)).toEqual([
      "with_insight",
      "without_insight",
      "without_insight_2",
    ]);
  });

  it("purges the requested expired scan session when active loading misses", async () => {
    mockedQueryDatabase
      .mockResolvedValueOnce({ rows: [], rowCount: 0 })
      .mockResolvedValueOnce({ rows: [], rowCount: 1 });

    const session = await loadScanSession("expired_session");

    expect(session).toBeNull();
    expect(mockedQueryDatabase).toHaveBeenCalledTimes(2);
    expect(String(mockedQueryDatabase.mock.calls[0][0])).toContain("expires_at > now()");
    expect(String(mockedQueryDatabase.mock.calls[1][0])).toContain("DELETE FROM scan_sessions");
    expect(String(mockedQueryDatabase.mock.calls[1][0])).toContain("expires_at <= now()");
    expect(mockedQueryDatabase.mock.calls[1][1]).toEqual(["expired_session"]);
  });

  it("still returns null when best-effort expired-session cleanup fails", async () => {
    mockedQueryDatabase
      .mockResolvedValueOnce({ rows: [], rowCount: 0 })
      .mockRejectedValueOnce(new Error("cleanup unavailable"));

    const session = await loadScanSession("expired_session");

    expect(session).toBeNull();
    expect(mockedQueryDatabase).toHaveBeenCalledTimes(2);
  });

  it("can purge all expired scan sessions for maintenance cleanup", async () => {
    mockedQueryDatabase.mockResolvedValueOnce({ rows: [], rowCount: 3 });

    const purgedCount = await purgeExpiredScanSessions();

    expect(purgedCount).toBe(3);
    expect(String(mockedQueryDatabase.mock.calls[0][0])).toContain("DELETE FROM scan_sessions");
    expect(String(mockedQueryDatabase.mock.calls[0][0])).toContain("expires_at <= now()");
  });
});

function persistedProduct(id: string, withInsight: boolean) {
  return {
    id,
    name: id,
    barcode: null,
    pricePaid: 10,
    priceFair: 8,
    diff: 2,
    cheapestChain: "MVP chain",
    cheapestStore: "MVP store",
    cheapestCity: "Ramat Gan",
    matchType: "source_code",
    hasInsight: withInsight,
    ...(withInsight
      ? {
          insight: {
            category: "market_concentration",
            text: "תובנה",
            reasonCategory: "market_concentration",
          },
        }
      : {}),
  };
}
