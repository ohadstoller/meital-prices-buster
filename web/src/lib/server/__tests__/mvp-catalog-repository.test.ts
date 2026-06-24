import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { ScanResponse } from "@/types/api";
import { calculateScanSessionTotals } from "../mvp-catalog-repository";

describe("calculateScanSessionTotals", () => {
  it("separates matched, unmatched, and receipt totals before persistence", () => {
    const response: ScanResponse = {
      sessionId: "pending",
      snapshotDate: "2026-06-16",
      store: { name: "MVP proof receipt", chain: "manual-demo", city: "Ramat Gan" },
      summary: {
        paidTotal: 10,
        fairTotal: 10,
        frayerTax: 0,
        frayerTaxPct: 0,
        itemCount: 1,
        receiptLineCount: 2,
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
          pricePaid: 10,
          priceFair: 10,
          diff: 0,
          cheapestChain: "שופרסל",
          cheapestStore: "שופרסל",
          cheapestCity: "רמת גן",
          matchType: "barcode",
          hasInsight: false,
        },
      ],
      unmatchedProducts: [
        {
          id: "unmatched_1",
          name: "לא ידוע",
          barcode: null,
          pricePaid: 4.5,
          reason: "no_seed_source_match",
        },
      ],
    };

    expect(calculateScanSessionTotals(response)).toEqual({
      matchedPaidTotal: 10,
      unmatchedPaidTotal: 4.5,
      receiptPaidTotal: 14.5,
    });
  });

  it("keeps the manual seed catalog bridged through inactive seed aliases only", () => {
    const source = readFileSync(
      path.join(process.cwd(), "src/lib/server/mvp-catalog-repository.ts"),
      "utf8",
    );
    const manualSeedLoader = source.slice(
      source.indexOf("export async function loadManualSeedDemoCatalog"),
      source.indexOf("export async function loadActiveAliasCatalog"),
    );

    expect(source).toContain("inactive_candidate_only_until_evaluator_promotion");
    expect(source).toContain("const LATEST_PORTAL_STAGING_SNAPSHOT_DATE_SQL");
    expect(source).toContain("import_snapshots.source = 'portal'");
    expect(source).toContain("row_counts->>'staging_rows'");
    expect(source).toContain("const REGULAR_PRICE_LATERAL_JOIN_SQL");
    expect(source).toContain("const EFFECTIVE_PRICE_LATERAL_JOIN_SQL");
    expect(source).toContain("to_regclass('public.effective_store_prices')");
    expect(source).toContain("LEFT JOIN effective_store_prices");
    expect(source).toContain("COALESCE(effective_store_prices.effective_price, store_prices.price)");
    expect(manualSeedLoader).toContain("pa.active = false");
    expect(manualSeedLoader).toContain("loadLatestPriceLateralJoinSql");
    expect(manualSeedLoader).toContain("${latestPriceJoinSql}");
    expect(manualSeedLoader).not.toContain("pa.active = true");
  });

  it("loads runtime active aliases only from source-backed approved rows", () => {
    const source = readFileSync(
      path.join(process.cwd(), "src/lib/server/mvp-catalog-repository.ts"),
      "utf8",
    );
    const activeAliasLoader = source.slice(
      source.indexOf("export async function loadActiveAliasCatalog"),
      source.indexOf("export async function saveScanSession"),
    );

    expect(activeAliasLoader).toContain("pa.active = true");
    expect(activeAliasLoader).toContain("pa.source_product_id IS NOT NULL");
    expect(activeAliasLoader).toContain("JOIN source_products sp");
    expect(activeAliasLoader).toContain("loadLatestPriceLateralJoinSql");
    expect(activeAliasLoader).toContain("${latestPriceJoinSql}");
    expect(activeAliasLoader).not.toContain("INSERT INTO product_aliases");
  });
});
