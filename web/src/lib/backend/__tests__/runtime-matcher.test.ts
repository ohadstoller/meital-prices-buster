import { describe, expect, it } from "vitest";
import {
  buildManualSeedDemoReceiptLines,
  buildRuntimeScanResponse,
  type RuntimeCatalogRow,
} from "../runtime-matcher";

const baseRow: RuntimeCatalogRow = {
  sourceProductId: "sp_1",
  sourceItemCode: "7290004131074",
  sourceItemName: "חלב טרי 3% בקרטון",
  normalizedSourceName: "חלב טרי 3% בקרטון",
  barcodeKind: "global_ean13",
  canonicalProductId: "cp_1",
  canonicalName: "חלב תנובה 3% 1 ליטר",
  normalizedCanonicalName: "חלב תנובה 3% 1 ליטר",
  chainCode: "7290027600007",
  chainName: "shufersal",
  chainHebrewName: "שופרסל",
  storeName: "שופרסל אקספרס רמת גן",
  storeCity: "רמת גן",
  snapshotDate: "2026-06-10",
  price: null,
  unitPrice: null,
  priceUpdateDate: null,
};

describe("buildRuntimeScanResponse", () => {
  it("matches an exact seeded source code without activating aliases or fuzzy matching", () => {
    const report = buildRuntimeScanResponse({
      receiptLines: [
        {
          id: "line_1",
          rawName: "3% milk",
          itemCode: "7290004131074",
          lineTotal: 6.9,
        },
      ],
      catalogRows: [baseRow],
      receiptStore: { name: "demo", chain: "manual", city: "Ramat Gan" },
      snapshotDate: "2026-06-10",
    });

    expect(report.scanResponse.products).toHaveLength(1);
    expect(report.scanResponse.products[0]).toMatchObject({
      name: "חלב תנובה 3% 1 ליטר",
      barcode: "7290004131074",
      pricePaid: 6.9,
      priceFair: 6.9,
      diff: 0,
      matchType: "barcode",
    });
    expect(report.capabilityFlags).toMatchObject({
      dbSeedRead: true,
      sourceCodeExactMatchingEnabled: true,
      activeAliasMatchingEnabled: false,
      fuzzyMatchingEnabled: false,
      ocrProviderConfigured: false,
      ocrProviderExecutionAllowed: false,
      storePricesAvailable: false,
      livePriceComparisonReady: false,
    });
    expect(report.blockerCodes).toContain("store_prices_missing_price_comparison_blocked");
  });

  it("fails closed when the same source code maps to multiple canonical products", () => {
    const report = buildRuntimeScanResponse({
      receiptLines: [
        {
          id: "line_ambiguous",
          rawName: "ambiguous",
          itemCode: "7290004131074",
          lineTotal: 10,
        },
      ],
      catalogRows: [
        baseRow,
        {
          ...baseRow,
          sourceProductId: "sp_2",
          canonicalProductId: "cp_2",
          canonicalName: "מוצר אחר",
        },
      ],
      receiptStore: { name: "demo", chain: "manual", city: "Ramat Gan" },
      snapshotDate: "2026-06-10",
    });

    expect(report.scanResponse.products).toEqual([]);
    expect(report.unmatchedLines).toEqual([
      {
        lineId: "line_ambiguous",
        rawName: "ambiguous",
        itemCode: "7290004131074",
        lineTotal: 10,
        reason: "ambiguous_source_code",
      },
    ]);
  });

  it("detects store prices without enabling live price comparison before evaluator gates", () => {
    const report = buildRuntimeScanResponse({
      receiptLines: [
        {
          id: "line_1",
          rawName: "חלב",
          itemCode: "7290004131074",
          lineTotal: 7.5,
        },
      ],
      catalogRows: [
        { ...baseRow, price: 6.2, storeName: "שופרסל" },
        { ...baseRow, sourceProductId: "sp_2", price: 5.9, storeName: "רמי לוי" },
      ],
      receiptStore: { name: "demo", chain: "manual", city: "Ramat Gan" },
      snapshotDate: "2026-06-10",
    });

    expect(report.scanResponse.products[0]).toMatchObject({
      pricePaid: 7.5,
      priceFair: 7.5,
      diff: 0,
    });
    expect(report.scanResponse.summary).toMatchObject({
      paidTotal: 7.5,
      fairTotal: 7.5,
      frayerTax: 0,
      outlierCount: 0,
    });
    expect(report.capabilityFlags.storePricesAvailable).toBe(true);
    expect(report.capabilityFlags.livePriceComparisonReady).toBe(false);
    expect(report.blockerCodes).toContain("price_comparison_evaluator_gate_blocked");
  });

  it("keeps the seed-demo receipt small and source-code driven", () => {
    expect(buildManualSeedDemoReceiptLines()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          rawName: "חלב תנובה 3% 1 ליטר",
          itemCode: "7290004131074",
        }),
      ]),
    );
  });
});
