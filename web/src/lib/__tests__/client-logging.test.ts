import { afterEach, describe, expect, it, vi } from "vitest";
import {
  logClientError,
  logScanDebugTrace,
  resolveClientDebugMode,
} from "../client-logging";
import type { ScanResponse } from "@/types/api";

function params(query = "") {
  return new URLSearchParams(query);
}

function storage(seed: Record<string, string> = {}) {
  const state = new Map(Object.entries(seed));
  return {
    getItem: vi.fn((key: string) => state.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => {
      state.set(key, value);
    }),
  };
}

function scanResponseWithDebugTrace(): ScanResponse {
  return {
    sessionId: "scan_1",
    snapshotDate: "2026-08-03",
    store: { name: "Store", chain: "Chain", city: "City" },
    summary: {
      paidTotal: 10,
      fairTotal: 8,
      frayerTax: 2,
      frayerTaxPct: 20,
      itemCount: 1,
      outlierCount: 1,
      topOutliers: [],
      annualProjection: 104,
    },
    products: [],
    debugTrace: {
      enabled: true,
      generatedAt: "2026-08-03T00:00:00.000Z",
      scanId: "scan_1",
      summary: {
        parsedRows: 1,
        normalizedRows: 1,
        barcodeMatches: 0,
        barcodeMisses: 1,
        aliasMatches: 0,
        aliasAttempts: 0,
        runtimeCandidateMatches: 0,
        cheaperRows: 0,
        locatedButNotCheaperRows: 0,
        unmatchedRows: 1,
      },
      intakeRows: [
        {
          rowId: "row_1",
          rawName: "Sensitive receipt row",
          code: "123",
          lineTotal: 10,
        },
      ],
      normalizedRows: [
        {
          rowId: "row_1",
          cleanName: "Sensitive receipt row",
          normalizedCode: "123",
          lineTotal: 10,
        },
      ],
      barcodeMatches: [],
      barcodeMisses: [],
      aliasMatches: [],
      aliasCandidates: {
        successful: [],
        failedTopCandidates: [],
        note: "debug candidates",
      },
      finalRows: {
        cheaper: [],
        locatedButNotCheaper: [],
        unmatched: [],
      },
    },
  };
}

describe("resolveClientDebugMode", () => {
  it("keeps scan debug off by default outside production", () => {
    expect(resolveClientDebugMode(params(), storage(), "development")).toBe(false);
  });

  it("allows explicit development opt-in and stores the preference", () => {
    const mockStorage = storage();

    expect(resolveClientDebugMode(params("debug=1"), mockStorage, "development")).toBe(true);
    expect(mockStorage.setItem).toHaveBeenCalledWith("meital_debug", "1");
  });

  it("allows a stored development opt-in", () => {
    expect(
      resolveClientDebugMode(params(), storage({ meital_debug: "1" }), "development")
    ).toBe(true);
  });

  it("honors explicit development opt-out", () => {
    const mockStorage = storage({ meital_debug: "1" });

    expect(resolveClientDebugMode(params("debug=0"), mockStorage, "development")).toBe(false);
    expect(mockStorage.setItem).toHaveBeenCalledWith("meital_debug", "0");
  });

  it("disables scan debug in production even with query or stored opt-in", () => {
    expect(
      resolveClientDebugMode(
        params("debug=1"),
        storage({ meital_debug: "1" }),
        "production"
      )
    ).toBe(false);
  });
});

describe("client logging", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("does not emit scan debug tables in production", () => {
    const table = vi.spyOn(console, "table").mockImplementation(() => {});
    const group = vi.spyOn(console, "groupCollapsed").mockImplementation(() => {});

    logScanDebugTrace(scanResponseWithDebugTrace(), true, "production");

    expect(table).not.toHaveBeenCalled();
    expect(group).not.toHaveBeenCalled();
  });

  it("does not emit scan debug tables when debug is disabled", () => {
    const table = vi.spyOn(console, "table").mockImplementation(() => {});

    logScanDebugTrace(scanResponseWithDebugTrace(), false, "development");

    expect(table).not.toHaveBeenCalled();
  });

  it("emits scan debug tables only for explicit non-production debug mode", () => {
    const table = vi.spyOn(console, "table").mockImplementation(() => {});
    vi.spyOn(console, "groupCollapsed").mockImplementation(() => {});
    vi.spyOn(console, "groupEnd").mockImplementation(() => {});
    vi.spyOn(console, "info").mockImplementation(() => {});

    logScanDebugTrace(scanResponseWithDebugTrace(), true, "development");

    expect(table).toHaveBeenCalled();
  });

  it("suppresses client console errors in production", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});

    logClientError(new Error("client failure"), "production");

    expect(error).not.toHaveBeenCalled();
  });

  it("keeps client console errors visible outside production", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const err = new Error("client failure");

    logClientError(err, "development");

    expect(error).toHaveBeenCalledWith(err);
  });
});
