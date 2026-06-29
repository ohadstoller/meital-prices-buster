import { describe, expect, it } from "vitest";
import {
  buildManualSeedDemoReceiptLines,
  buildRuntimeScanResponse,
  type RuntimeActiveAliasRow,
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
  storeRef: "store_shufersal_selected_179",
  storeCity: "רמת גן",
  snapshotDate: "2026-06-10",
  price: null,
  unitPrice: null,
  priceUpdateDate: null,
};

const activeAliasRow: RuntimeActiveAliasRow = {
  ...baseRow,
  aliasId: "alias_1",
  aliasName: "חלב תנובה שלוש אחוז",
  normalizedAlias: "חלב תנובה שלוש אחוז",
  aliasType: "receipt_name",
  aliasCreationMethod: "manual_review",
  aliasConfidence: 1,
  price: 5.9,
  storeName: "רמי לוי",
  chainName: "rami_levy",
  chainHebrewName: "רמי לוי",
};

describe("buildRuntimeScanResponse", () => {
  it("does not advertise exact source-code matching without a usable catalog code", () => {
    const report = buildRuntimeScanResponse({
      receiptLines: [
        {
          id: "line_1",
          rawName: "חלב",
          itemCode: "7290004131074",
          lineTotal: 6.9,
        },
      ],
      catalogRows: [],
      receiptStore: { name: "demo", chain: "manual", city: "Ramat Gan" },
      snapshotDate: "2026-06-10",
    });

    expect(report.scanResponse.products).toEqual([]);
    expect(report.capabilityFlags).toMatchObject({
      dbSeedRead: false,
      sourceCodeExactMatchingEnabled: false,
    });
    expect(report.blockerCodes).toContain("source_code_exact_matching_unavailable");
  });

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
      matchEvidence: {
        kind: "global_barcode",
        label: "ברקוד רשמי",
        matchedValue: "7290004131074",
        sourceName: "חלב טרי 3% בקרטון",
        sourceBacked: true,
        runtimeOnly: false,
        evaluatorGuarded: false,
      },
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

  it("matches UPC-A receipt codes to official leading-zero EAN-13 source rows", () => {
    const report = buildRuntimeScanResponse({
      receiptLines: [
        {
          id: "line_upca",
          rawName: "דגני בוקר",
          itemCode: "884912129512",
          lineTotal: 39.9,
        },
      ],
      catalogRows: [
        {
          ...baseRow,
          sourceProductId: "sp_cereal_ean",
          sourceItemCode: "0884912129512",
          sourceItemName: "דגני בוקר",
          normalizedSourceName: "דגני בוקר",
          barcodeKind: "global_ean13",
          canonicalProductId: "cp_cereal",
          canonicalName: "דגני בוקר",
          normalizedCanonicalName: "דגני בוקר",
          price: 35.9,
          unitPrice: 35.9,
        },
      ],
      enableLivePriceComparison: true,
      receiptStore: { name: "demo", chain: "manual", city: "Ramat Gan" },
      snapshotDate: "2026-06-10",
    });

    expect(report.scanResponse.products).toHaveLength(1);
    expect(report.scanResponse.products[0]).toMatchObject({
      name: "דגני בוקר",
      barcode: "884912129512",
      pricePaid: 39.9,
      priceFair: 35.9,
      diff: 4,
      matchType: "barcode",
      matchEvidence: {
        kind: "global_barcode",
        matchedValue: "884912129512",
        sourceName: "דגני בוקר",
      },
    });
    expect(report.unmatchedLines).toEqual([]);
  });

  it("prefixes branch-only cheapest store labels with the chain name", () => {
    const report = buildRuntimeScanResponse({
      receiptLines: [
        {
          id: "line_yohananof_branch",
          rawName: "חלב יטבתה",
          itemCode: "7290004131074",
          lineTotal: 12,
        },
      ],
      catalogRows: [
        {
          ...baseRow,
          sourceProductId: "sp_yohananof_milk",
          chainCode: "7290803800003",
          chainName: "yohananof",
          chainHebrewName: "יוחננוף",
          storeName: "חולון המרכבה",
          storeCity: "",
          storeRef: "store_yohananof_073",
          price: 9.9,
          unitPrice: 9.9,
        },
      ],
      enableLivePriceComparison: true,
      receiptStore: { name: "קרפור", chain: "קרפור", city: "תל אביב" },
      snapshotDate: "2026-06-10",
    });

    expect(report.scanResponse.products).toHaveLength(1);
    expect(report.scanResponse.products[0]).toMatchObject({
      cheapestChain: "יוחננוף",
      cheapestStore: "יוחננוף חולון המרכבה",
      cheapestCity: "",
      priceFair: 9.9,
      diff: 2.1,
    });
  });

  it("keeps cheapest store labels that already include the chain name", () => {
    const report = buildRuntimeScanResponse({
      receiptLines: [
        {
          id: "line_rami_store",
          rawName: "חלב תנובה",
          itemCode: "7290004131074",
          lineTotal: 12,
        },
      ],
      catalogRows: [
        {
          ...baseRow,
          sourceProductId: "sp_rami_milk",
          chainCode: "7290058140886",
          chainName: "rami_levy",
          chainHebrewName: "רמי לוי",
          storeName: "רמי לוי רמת החייל",
          storeCity: "תל אביב",
          storeRef: "store_rami_001",
          price: 9.9,
          unitPrice: 9.9,
        },
      ],
      enableLivePriceComparison: true,
      receiptStore: { name: "קרפור", chain: "קרפור", city: "תל אביב" },
      snapshotDate: "2026-06-10",
    });

    expect(report.scanResponse.products).toHaveLength(1);
    expect(report.scanResponse.products[0]).toMatchObject({
      cheapestChain: "רמי לוי",
      cheapestStore: "רמי לוי רמת החייל",
      cheapestCity: "תל אביב",
    });
  });

  it("decorates accepted matched products with broad insight copy without changing price evidence", () => {
    const report = buildRuntimeScanResponse({
      receiptLines: [
        {
          id: "line_tuna",
          rawName: "טונה סטארקיסט במים 12*160 גרם",
          itemCode: "7290005287992",
          lineTotal: 28.9,
        },
      ],
      catalogRows: [
        {
          ...baseRow,
          sourceProductId: "sp_tuna_variant",
          sourceItemCode: "7290005287992",
          sourceItemName: "טונה סטארקיסט במים 12*160 גרם",
          normalizedSourceName: "טונה סטארקיסט במים 12 160 גרם",
          barcodeKind: "global_ean13",
          canonicalProductId: "cp_starkist_tuna_water_12_pack",
          canonicalName: "טונה סטארקיסט במים 12*160 גרם",
          normalizedCanonicalName: "טונה סטארקיסט במים 12 160 גרם",
          brand: "סטארקיסט",
          category: "pantry",
          price: 22.1,
          unitPrice: 22.1,
        },
      ],
      insightRows: [
        {
          id: "insight_tuna_tax",
          canonicalProductId: null,
          productBarcode: "7290005287206",
          productName: "שימורי טונה סטארקיסט",
          normalizedProductName: "שימורי טונה סטארקיסט",
          category: "מכס יבוא",
          insightText: "מס היבוא על טונה מייקר את המדף.",
          reasonCategory: "import_tax",
        },
      ],
      enableLivePriceComparison: true,
      receiptStore: { name: "demo", chain: "manual", city: "Ramat Gan" },
      snapshotDate: "2026-06-10",
    });

    expect(report.scanResponse.products).toHaveLength(1);
    expect(report.scanResponse.products[0]).toMatchObject({
      name: "טונה סטארקיסט במים 12*160 גרם",
      barcode: "7290005287992",
      pricePaid: 28.9,
      priceFair: 22.1,
      diff: 6.8,
      matchType: "barcode",
      hasInsight: true,
      insight: {
        category: "מכס יבוא",
        text: "מס היבוא על טונה מייקר את המדף.",
        reasonCategory: "import_tax",
      },
    });
    expect(report.scanResponse.summary).toMatchObject({
      paidTotal: 28.9,
      fairTotal: 22.1,
      frayerTax: 6.8,
      matchedCount: 1,
      unmatchedCount: 0,
    });
    expect(report.scanResponse.capabilityFlags).toMatchObject({
      broadFuzzyMatchingEnabled: false,
      fuzzyMatchingEnabled: false,
      sourceCodeExactMatchingEnabled: true,
    });
    expect(report.unmatchedLines).toEqual([]);
  });

  it("fails closed when UPC-A and leading-zero EAN-13 variants point to different canonicals", () => {
    const report = buildRuntimeScanResponse({
      receiptLines: [
        {
          id: "line_upca_conflict",
          rawName: "דגני בוקר",
          itemCode: "884912129512",
          lineTotal: 39.9,
        },
      ],
      catalogRows: [
        {
          ...baseRow,
          sourceProductId: "sp_cereal_ean",
          sourceItemCode: "0884912129512",
          sourceItemName: "דגני בוקר",
          normalizedSourceName: "דגני בוקר",
          barcodeKind: "global_ean13",
          canonicalProductId: "cp_cereal_ean",
          canonicalName: "דגני בוקר",
          normalizedCanonicalName: "דגני בוקר",
          price: 35.9,
        },
        {
          ...baseRow,
          sourceProductId: "sp_cereal_upca_conflict",
          sourceItemCode: "884912129512",
          sourceItemName: "דגני בוקר אחר",
          normalizedSourceName: "דגני בוקר אחר",
          barcodeKind: "global_upca",
          canonicalProductId: "cp_cereal_upca_conflict",
          canonicalName: "דגני בוקר אחר",
          normalizedCanonicalName: "דגני בוקר אחר",
          price: 34.9,
        },
      ],
      enableLivePriceComparison: true,
      receiptStore: { name: "demo", chain: "manual", city: "Ramat Gan" },
      snapshotDate: "2026-06-10",
    });

    expect(report.scanResponse.products).toEqual([]);
    expect(report.unmatchedLines).toEqual([
      expect.objectContaining({
        lineId: "line_upca_conflict",
        itemCode: "884912129512",
        reason: "ambiguous_source_code",
      }),
    ]);
  });

  it("keeps located-only exact source rows out of customer-facing cheaper cards", () => {
    const locatedOnlyRow = {
      ...baseRow,
      customerFacingCheaperEligible: false,
      price: 3.5,
      unitPrice: 3.5,
    };

    const report = buildRuntimeScanResponse({
      receiptLines: [
        {
          id: "line_1",
          rawName: "3% milk",
          itemCode: "7290004131074",
          lineTotal: 9.9,
        },
      ],
      catalogRows: [locatedOnlyRow],
      enableLivePriceComparison: true,
      receiptStore: { name: "demo", chain: "manual", city: "Ramat Gan" },
      snapshotDate: "2026-06-10",
    });

    expect(report.scanResponse.products).toEqual([]);
    expect(report.unmatchedLines).toEqual([
      expect.objectContaining({
        itemCode: "7290004131074",
        reason: "matched_source_not_cheaper",
      }),
    ]);
    expect(report.scanResponse.matchDiagnostics).toEqual([
      expect.objectContaining({
        reason: "matched_source_not_cheaper",
        selectedPrice: 3.5,
        status: "found_not_cheaper",
      }),
    ]);
  });

  it("matches an approved active alias by exact normalized receipt-line name", () => {
    const report = buildRuntimeScanResponse({
      receiptLines: [
        {
          id: "line_alias",
          rawName: "חלב תנובה שלוש אחוז",
          itemCode: null,
          lineTotal: 7.5,
        },
      ],
      catalogRows: [],
      activeAliasRows: [activeAliasRow],
      enableLivePriceComparison: true,
      receiptStore: { name: "demo", chain: "manual", city: "Ramat Gan" },
      snapshotDate: "2026-06-10",
    });

    expect(report.scanResponse.products).toHaveLength(1);
    expect(report.scanResponse.products[0]).toMatchObject({
      name: "חלב תנובה 3% 1 ליטר",
      barcode: null,
      pricePaid: 7.5,
      priceFair: 5.9,
      diff: 1.6,
      matchType: "active_alias",
      matchEvidence: {
        kind: "active_alias",
        label: "שם מאושר",
        matchedValue: "חלב תנובה שלוש אחוז",
        sourceBacked: true,
        runtimeOnly: false,
        evaluatorGuarded: true,
      },
      cheapestChain: "רמי לוי",
      cheapestStore: "רמי לוי",
    });
    expect(report.unmatchedLines).toEqual([]);
    expect(report.capabilityFlags).toMatchObject({
      dbSeedRead: true,
      sourceCodeExactMatchingEnabled: false,
      activeAliasMatchingEnabled: true,
      fuzzyMatchingEnabled: false,
      storePricesAvailable: true,
      livePriceComparisonReady: true,
    });
    expect(report.blockerCodes).not.toContain(
      "active_alias_matching_unavailable_no_unambiguous_active_aliases",
    );
    expect(report.blockerCodes).toContain(
      "fuzzy_matching_blocked_until_false_positive_evaluator",
    );
  });

  it("does not active-alias match Tiv Taam private aliases without Tiv receipt context", () => {
    const report = buildRuntimeScanResponse({
      receiptLines: [
        {
          id: "line_tiv_private_alias_no_context",
          rawName: "מוצר פרטי טיב",
          itemCode: null,
          lineTotal: 8,
        },
      ],
      catalogRows: [],
      activeAliasRows: [
        {
          ...activeAliasRow,
          aliasName: "מוצר פרטי טיב",
          normalizedAlias: "מוצר פרטי טיב",
          sourceItemCode: "12345678",
          sourceItemName: "מוצר פרטי טיב",
          normalizedSourceName: "מוצר פרטי טיב",
          barcodeKind: "chain_private",
          canonicalProductId: "cp_tiv_private",
          canonicalName: "מוצר פרטי טיב",
          normalizedCanonicalName: "מוצר פרטי טיב",
          chainCode: "7290873255550",
          chainName: "tiv_taam",
          chainHebrewName: "טיב טעם",
        },
      ],
      enableLivePriceComparison: true,
      receiptStore: { name: "demo", chain: "manual", city: "Ramat Gan" },
      snapshotDate: "2026-06-10",
    });

    expect(report.scanResponse.products).toEqual([]);
    expect(report.unmatchedLines).toEqual([
      expect.objectContaining({
        lineId: "line_tiv_private_alias_no_context",
        reason: "missing_code",
      }),
    ]);
  });

  it("active-alias matches Tiv Taam private aliases with Tiv receipt context", () => {
    const report = buildRuntimeScanResponse({
      receiptLines: [
        {
          id: "line_tiv_private_alias",
          rawName: "מוצר פרטי טיב",
          itemCode: null,
          lineTotal: 8,
        },
      ],
      catalogRows: [],
      activeAliasRows: [
        {
          ...activeAliasRow,
          aliasName: "מוצר פרטי טיב",
          normalizedAlias: "מוצר פרטי טיב",
          sourceItemCode: "12345678",
          sourceItemName: "מוצר פרטי טיב",
          normalizedSourceName: "מוצר פרטי טיב",
          barcodeKind: "chain_private",
          canonicalProductId: "cp_tiv_private",
          canonicalName: "מוצר פרטי טיב",
          normalizedCanonicalName: "מוצר פרטי טיב",
          chainCode: "7290873255550",
          chainName: "tiv_taam",
          chainHebrewName: "טיב טעם",
        },
      ],
      enableLivePriceComparison: true,
      receiptStore: { name: "טיב טעם", chain: "טיב טעם", city: "תל אביב" },
      snapshotDate: "2026-06-10",
    });

    expect(report.scanResponse.products).toHaveLength(1);
    expect(report.scanResponse.products[0]).toMatchObject({
      name: "מוצר פרטי טיב",
      matchType: "active_alias",
      matchEvidence: {
        kind: "active_alias",
        evaluatorGuarded: true,
      },
    });
    expect(report.unmatchedLines).toEqual([]);
  });

  it("keeps runtime catalog candidate matching off unless both explicit gates are enabled", () => {
    const report = buildRuntimeScanResponse({
      receiptLines: [
        {
          id: "line_runtime_candidate",
          rawName: "חלב תנובה 3% 1 ליטר",
          itemCode: null,
          lineTotal: 7.5,
        },
      ],
      catalogRows: [
        { ...baseRow, sourceItemName: "חלב תנובה 3% 1 ליטר", price: 5.9 },
      ],
      enableLivePriceComparison: true,
      receiptStore: { name: "demo", chain: "manual", city: "Ramat Gan" },
      snapshotDate: "2026-06-10",
    });

    expect(report.scanResponse.products).toEqual([]);
    expect(report.unmatchedLines).toEqual([
      expect.objectContaining({
        lineId: "line_runtime_candidate",
        rawName: "חלב תנובה 3% 1 ליטר",
        itemCode: null,
        lineTotal: 7.5,
        reason: "missing_code",
      }),
    ]);
    expect(report.capabilityFlags).toMatchObject({
      fuzzyMatchingEnabled: false,
      runtimeCandidateMatchingEnabled: false,
      livePriceComparisonReady: false,
    });
    expect(report.blockerCodes).toContain(
      "runtime_candidate_matching_blocked_until_guardrail",
    );
  });

  it("matches high-confidence runtime catalog candidates only after evaluator gates are explicit", () => {
    const report = buildRuntimeScanResponse({
      receiptLines: [
        {
          id: "line_runtime_candidate",
          rawName: "חלב תנובה 3% 1 ליטר",
          itemCode: null,
          lineTotal: 7.5,
        },
      ],
      catalogRows: [
        {
          ...baseRow,
          sourceProductId: "sp_milk_shufersal",
          sourceItemName: "חלב תנובה 3% 1 ליטר",
          normalizedSourceName: "חלב תנובה 3% 1 ליטר",
          price: 6.2,
          storeName: "שופרסל",
        },
        {
          ...baseRow,
          sourceProductId: "sp_milk_rami",
          sourceItemName: "חלב תנובה 3% 1 ליטר",
          normalizedSourceName: "חלב תנובה 3% 1 ליטר",
          chainName: "rami_levy",
          chainHebrewName: "רמי לוי",
          price: 5.9,
          storeName: "רמי לוי",
        },
      ],
      enableLivePriceComparison: true,
      enableRuntimeCandidateMatching: true,
      runtimeCandidateGuardrailAccepted: true,
      receiptStore: { name: "demo", chain: "manual", city: "Ramat Gan" },
      snapshotDate: "2026-06-10",
    });

    expect(report.scanResponse.products).toHaveLength(1);
    expect(report.scanResponse.products[0]).toMatchObject({
      name: "חלב תנובה 3% 1 ליטר",
      barcode: null,
      pricePaid: 7.5,
      priceFair: 5.9,
      diff: 1.6,
      matchType: "runtime_candidate",
      matchEvidence: {
        kind: "runtime_candidate",
        label: "התאמת שם מבוקרת",
        matchedValue: "חלב תנובה 3% 1 ליטר",
        sourceBacked: true,
        runtimeOnly: true,
        evaluatorGuarded: true,
      },
      cheapestChain: "רמי לוי",
      cheapestStore: "רמי לוי",
    });
    expect(report.unmatchedLines).toEqual([]);
    expect(report.capabilityFlags).toMatchObject({
      broadFuzzyMatchingEnabled: false,
      fuzzyMatchingEnabled: false,
      guardedRuntimeCandidateMatchingEnabled: true,
      matchingMode: "guarded_runtime_candidates",
      runtimeCandidateMatchingEnabled: true,
      livePriceComparisonReady: true,
    });
    expect(report.blockerCodes).not.toContain(
      "runtime_candidate_matching_blocked_until_guardrail",
    );
    expect(report.blockerCodes).not.toContain(
      "fuzzy_matching_blocked_until_false_positive_evaluator",
    );
  });

  it("does not fall back to runtime candidate matching when a global receipt code conflicts", () => {
    const report = buildRuntimeScanResponse({
      receiptLines: [
        {
          id: "line_runtime_candidate",
          rawName: "חלב תנובה 3% 1 ליטר",
          itemCode: "7290002868996",
          lineTotal: 7.5,
        },
      ],
      catalogRows: [
        { ...baseRow, sourceItemName: "חלב תנובה 3% 1 ליטר", price: 5.9 },
      ],
      enableLivePriceComparison: true,
      enableRuntimeCandidateMatching: true,
      runtimeCandidateGuardrailAccepted: true,
      receiptStore: { name: "demo", chain: "manual", city: "Ramat Gan" },
      snapshotDate: "2026-06-10",
    });

    expect(report.scanResponse.products).toEqual([]);
    expect(report.unmatchedLines).toEqual([
      expect.objectContaining({
        lineId: "line_runtime_candidate",
        itemCode: "7290002868996",
        reason: "no_seed_source_match",
      }),
    ]);
    expect(report.scanResponse.matchDiagnostics).toEqual([
      expect.objectContaining({
        lineId: "line_runtime_candidate",
        status: "no_safe_match",
        reason: "no_seed_source_match",
      }),
    ]);
    expect(report.capabilityFlags.runtimeCandidateMatchingEnabled).toBe(true);
  });

  it("does not fall back to runtime name matching for invalid barcode-shaped receipt codes", () => {
    const report = buildRuntimeScanResponse({
      receiptLines: [
        {
          id: "line_invalid_global_candidate",
          rawName: "חלב תנובה 3% 1 ליטר",
          itemCode: "7290002868995",
          lineTotal: 7.5,
        },
      ],
      catalogRows: [
        {
          ...baseRow,
          sourceItemName: "חלב תנובה 3% 1 ליטר",
          normalizedSourceName: "חלב תנובה 3% 1 ליטר",
          price: 5.9,
        },
      ],
      enableLivePriceComparison: true,
      enableRuntimeCandidateMatching: true,
      runtimeCandidateGuardrailAccepted: true,
      receiptStore: { name: "demo", chain: "manual", city: "Ramat Gan" },
      snapshotDate: "2026-06-10",
    });

    expect(report.scanResponse.products).toEqual([]);
    expect(report.unmatchedLines).toEqual([
      expect.objectContaining({
        lineId: "line_invalid_global_candidate",
        itemCode: "7290002868995",
        reason: "invalid_source_code",
      }),
    ]);
    expect(report.scanResponse.matchDiagnostics).toEqual([
      expect.objectContaining({
        lineId: "line_invalid_global_candidate",
        status: "no_safe_match",
        reason: "invalid_source_code",
      }),
    ]);
  });

  it("does not fall back to runtime name matching for private receipt codes after exact lookup misses", () => {
    const report = buildRuntimeScanResponse({
      receiptLines: [
        {
          id: "line_private_runtime_candidate",
          rawName: "חלב תנובה 3% 1 ליטר",
          itemCode: "12345",
          lineTotal: 7.5,
        },
      ],
      catalogRows: [
        {
          ...baseRow,
          sourceProductId: "sp_milk_shufersal",
          sourceItemName: "חלב תנובה 3% 1 ליטר",
          normalizedSourceName: "חלב תנובה 3% 1 ליטר",
          price: 6.2,
          storeName: "שופרסל",
        },
        {
          ...baseRow,
          sourceProductId: "sp_milk_rami",
          sourceItemName: "חלב תנובה 3% 1 ליטר",
          normalizedSourceName: "חלב תנובה 3% 1 ליטר",
          chainName: "rami_levy",
          chainHebrewName: "רמי לוי",
          price: 5.9,
          storeName: "רמי לוי",
        },
      ],
      enableLivePriceComparison: true,
      enableRuntimeCandidateMatching: true,
      runtimeCandidateGuardrailAccepted: true,
      receiptStore: { name: "demo", chain: "manual", city: "Ramat Gan" },
      snapshotDate: "2026-06-10",
    });

    expect(report.scanResponse.products).toEqual([]);
    expect(report.unmatchedLines).toEqual([
      expect.objectContaining({
        lineId: "line_private_runtime_candidate",
        itemCode: "12345",
        reason: "no_seed_source_match",
      }),
    ]);
    expect(report.scanResponse.matchDiagnostics).toEqual([
      expect.objectContaining({
        lineId: "line_private_runtime_candidate",
        status: "no_safe_match",
        reason: "no_seed_source_match",
      }),
    ]);
    expect(report.capabilityFlags).toMatchObject({
      broadFuzzyMatchingEnabled: false,
      fuzzyMatchingEnabled: false,
      runtimeCandidateMatchingEnabled: true,
    });
  });

  it("can surface evaluator-passed identity-index rows as diagnostic-only located evidence", () => {
    const report = buildRuntimeScanResponse({
      receiptLines: [
        {
          id: "line_identity_index_diagnostic",
          rawName: "כביסה בדין כחול 4 קג",
          itemCode: "342856",
          lineTotal: 29.9,
        },
      ],
      catalogRows: [
        {
          ...baseRow,
          sourceProductId: "sp_badin_blue",
          sourceItemCode: "7290000342856",
          sourceItemName: "בדין מרכך כביסה כחול",
          normalizedSourceName: "בדין מרכך כביסה כחול",
          barcodeKind: "global_ean13",
          canonicalProductId: "cp_badin_blue",
          canonicalName: "בדין מרכך כביסה כחול",
          normalizedCanonicalName: "בדין מרכך כביסה כחול",
          brand: "בדין",
          manufacturerName: "בדין",
          price: 24.9,
          unitPrice: 24.9,
        },
        {
          ...baseRow,
          sourceProductId: "sp_badin_blue_rami",
          sourceItemCode: "7290000342856",
          sourceItemName: "בדין מרכך כביסה כחול",
          normalizedSourceName: "בדין מרכך כביסה כחול",
          barcodeKind: "global_ean13",
          canonicalProductId: "cp_badin_blue",
          canonicalName: "בדין מרכך כביסה כחול",
          normalizedCanonicalName: "בדין מרכך כביסה כחול",
          brand: "בדין",
          manufacturerName: "בדין",
          chainName: "rami_levy",
          chainHebrewName: "רמי לוי",
          price: 22.9,
          unitPrice: 22.9,
        },
      ],
      enableLivePriceComparison: true,
      enableCanonicalIdentityDiagnosticLookup: true,
      canonicalIdentityDiagnosticAccepted: true,
      receiptStore: { name: "demo", chain: "manual", city: "Ramat Gan" },
      snapshotDate: "2026-06-10",
    });

    expect(report.scanResponse.products).toEqual([]);
    expect(report.unmatchedLines).toEqual([
      expect.objectContaining({
        lineId: "line_identity_index_diagnostic",
        itemCode: "342856",
        reason: "matched_identity_index_diagnostic_only",
      }),
    ]);
    expect(report.scanResponse.matchDiagnostics).toEqual([
      expect.objectContaining({
        lineId: "line_identity_index_diagnostic",
        status: "found_identity_diagnostic_only",
        reason: "matched_identity_index_diagnostic_only",
        matchKind: "identity_index",
        canonicalProductId: "cp_badin_blue",
        selectedPrice: 22.9,
        receiptComparableUnitPrice: 29.9,
      }),
    ]);
    expect(report.capabilityFlags).toMatchObject({
      canonicalIdentityDiagnosticLookupEnabled: true,
      broadFuzzyMatchingEnabled: false,
      fuzzyMatchingEnabled: false,
      livePriceComparisonReady: false,
    });
    expect(report.blockerCodes).toContain(
      "canonical_identity_diagnostic_lookup_not_customer_facing",
    );
  });

  it("keeps identity-index diagnostic lookup blocked unless both explicit flags are enabled", () => {
    const report = buildRuntimeScanResponse({
      receiptLines: [
        {
          id: "line_identity_index_blocked",
          rawName: "כביסה בדין כחול 4 קג",
          itemCode: "342856",
          lineTotal: 29.9,
        },
      ],
      catalogRows: [
        {
          ...baseRow,
          sourceProductId: "sp_badin_blue",
          sourceItemCode: "7290000342856",
          sourceItemName: "בדין מרכך כביסה כחול",
          normalizedSourceName: "בדין מרכך כביסה כחול",
          barcodeKind: "global_ean13",
          canonicalProductId: "cp_badin_blue",
          canonicalName: "בדין מרכך כביסה כחול",
          normalizedCanonicalName: "בדין מרכך כביסה כחול",
          brand: "בדין",
          manufacturerName: "בדין",
          price: 24.9,
        },
      ],
      enableLivePriceComparison: true,
      enableCanonicalIdentityDiagnosticLookup: true,
      canonicalIdentityDiagnosticAccepted: false,
      receiptStore: { name: "demo", chain: "manual", city: "Ramat Gan" },
      snapshotDate: "2026-06-10",
    });

    expect(report.scanResponse.products).toEqual([]);
    expect(report.unmatchedLines).toEqual([
      expect.objectContaining({
        lineId: "line_identity_index_blocked",
        reason: "no_seed_source_match",
      }),
    ]);
    expect(report.capabilityFlags.canonicalIdentityDiagnosticLookupEnabled).toBe(
      false,
    );
    expect(report.blockerCodes).toContain(
      "canonical_identity_diagnostic_lookup_blocked_until_evaluator",
    );
  });

  it("fails closed when runtime catalog candidates are ambiguous", () => {
    const report = buildRuntimeScanResponse({
      receiptLines: [
        {
          id: "line_ambiguous_candidate",
          rawName: "חלב תנובה 3% 1 ליטר",
          itemCode: null,
          lineTotal: 7.5,
        },
      ],
      catalogRows: [
        {
          ...baseRow,
          sourceProductId: "sp_runtime_a",
          sourceItemName: "חלב תנובה 3% 1 ליטר",
          normalizedSourceName: "חלב תנובה 3% 1 ליטר",
          canonicalProductId: "cp_runtime_a",
          canonicalName: "חלב תנובה 3% 1 ליטר",
          normalizedCanonicalName: "חלב תנובה 3% 1 ליטר",
          price: 5.9,
        },
        {
          ...baseRow,
          sourceProductId: "sp_runtime_b",
          sourceItemName: "חלב תנובה 3% 1 ליטר",
          normalizedSourceName: "חלב תנובה 3% 1 ליטר",
          canonicalProductId: "cp_runtime_b",
          canonicalName: "חלב תנובה 3% 1 ליטר - אחר",
          normalizedCanonicalName: "חלב תנובה 3% 1 ליטר אחר",
          price: 5.8,
        },
      ],
      enableLivePriceComparison: true,
      enableRuntimeCandidateMatching: true,
      runtimeCandidateGuardrailAccepted: true,
      receiptStore: { name: "demo", chain: "manual", city: "Ramat Gan" },
      snapshotDate: "2026-06-10",
    });

    expect(report.scanResponse.products).toEqual([]);
    expect(report.unmatchedLines).toEqual([
      expect.objectContaining({
        lineId: "line_ambiguous_candidate",
        rawName: "חלב תנובה 3% 1 ליטר",
        itemCode: null,
        lineTotal: 7.5,
        reason: "ambiguous_runtime_candidate",
      }),
    ]);
  });

  it("matches an approved active alias with a compatible receipt source code", () => {
    const report = buildRuntimeScanResponse({
      receiptLines: [
        {
          id: "line_alias",
          rawName: "חלב תנובה שלוש אחוז",
          itemCode: "7290004131074",
          lineTotal: 7.5,
        },
      ],
      catalogRows: [],
      activeAliasRows: [activeAliasRow],
      enableLivePriceComparison: true,
      receiptStore: { name: "demo", chain: "manual", city: "Ramat Gan" },
      snapshotDate: "2026-06-10",
    });

    expect(report.scanResponse.products).toHaveLength(1);
    expect(report.scanResponse.products[0]).toMatchObject({
      name: "חלב תנובה 3% 1 ליטר",
      matchType: "active_alias",
      priceFair: 5.9,
    });
    expect(report.unmatchedLines).toEqual([]);
  });

  it("fails closed when active alias text has a conflicting receipt source code", () => {
    const report = buildRuntimeScanResponse({
      receiptLines: [
        {
          id: "line_alias",
          rawName: "חלב תנובה שלוש אחוז",
          rawNameSource: "adjacent",
          itemCode: "7290002868996",
          lineTotal: 7.5,
        },
      ],
      catalogRows: [],
      activeAliasRows: [activeAliasRow],
      enableLivePriceComparison: true,
      receiptStore: { name: "demo", chain: "manual", city: "Ramat Gan" },
      snapshotDate: "2026-06-10",
    });

    expect(report.scanResponse.products).toEqual([]);
    expect(report.unmatchedLines).toEqual([
      expect.objectContaining({
        lineId: "line_alias",
        rawName: "חלב תנובה שלוש אחוז",
        rawNameSource: "adjacent",
        itemCode: "7290002868996",
        reason: "no_seed_source_match",
      }),
    ]);
    expect(report.scanResponse.unmatchedProducts).toEqual([
      expect.objectContaining({
        id: "line_alias",
        name: "חלב תנובה שלוש אחוז",
        nameSource: "adjacent",
        barcode: "7290002868996",
        reason: "no_seed_source_match",
      }),
    ]);
  });

  it("does not active-alias match private source codes without compatible receipt chain context", () => {
    const report = buildRuntimeScanResponse({
      receiptLines: [
        {
          id: "line_private_alias",
          rawName: "חלב תנובה שלוש אחוז",
          itemCode: "12345678",
          lineTotal: 7.5,
        },
      ],
      catalogRows: [],
      activeAliasRows: [
        {
          ...activeAliasRow,
          sourceItemCode: "12345678",
          barcodeKind: "chain_private",
          chainName: "shufersal",
          chainHebrewName: "שופרסל",
        },
      ],
      enableLivePriceComparison: true,
      receiptStore: { name: "חצי חינם", chain: "חצי חינם", city: "Holon" },
      snapshotDate: "2026-06-10",
    });

    expect(report.scanResponse.products).toEqual([]);
    expect(report.unmatchedLines).toEqual([
      expect.objectContaining({
        lineId: "line_private_alias",
        itemCode: "12345678",
        reason: "no_seed_source_match",
      }),
    ]);
    expect(report.scanResponse.matchDiagnostics).toEqual([
      expect.objectContaining({
        lineId: "line_private_alias",
        status: "no_safe_match",
        reason: "no_seed_source_match",
      }),
    ]);
  });

  it("active-alias matches private source codes with compatible receipt chain context", () => {
    const report = buildRuntimeScanResponse({
      receiptLines: [
        {
          id: "line_private_alias_supported_chain",
          rawName: "חלב תנובה שלוש אחוז",
          itemCode: "12345678",
          lineTotal: 7.5,
        },
      ],
      catalogRows: [],
      activeAliasRows: [
        {
          ...activeAliasRow,
          sourceItemCode: "12345678",
          barcodeKind: "chain_private",
          chainName: "shufersal",
          chainHebrewName: "שופרסל",
        },
      ],
      enableLivePriceComparison: true,
      receiptStore: { name: "שופרסל", chain: "שופרסל", city: "Ramat Gan" },
      snapshotDate: "2026-06-10",
    });

    expect(report.scanResponse.products).toHaveLength(1);
    expect(report.scanResponse.products[0]).toMatchObject({
      matchType: "active_alias",
      matchEvidence: {
        kind: "active_alias",
        evaluatorGuarded: true,
      },
      priceFair: 5.9,
    });
    expect(report.unmatchedLines).toEqual([]);
  });

  it("fails closed when an active alias resolves to multiple canonical products", () => {
    const report = buildRuntimeScanResponse({
      receiptLines: [
        {
          id: "line_alias",
          rawName: "חלב תנובה שלוש אחוז",
          itemCode: null,
          lineTotal: 7.5,
        },
      ],
      catalogRows: [],
      activeAliasRows: [
        activeAliasRow,
        {
          ...activeAliasRow,
          aliasId: "alias_2",
          sourceProductId: "sp_2",
          canonicalProductId: "cp_2",
          canonicalName: "מוצר אחר",
          normalizedCanonicalName: "מוצר אחר",
        },
      ],
      enableLivePriceComparison: true,
      receiptStore: { name: "demo", chain: "manual", city: "Ramat Gan" },
      snapshotDate: "2026-06-10",
    });

    expect(report.scanResponse.products).toEqual([]);
    expect(report.unmatchedLines).toEqual([
      {
        lineId: "line_alias",
        rawName: "חלב תנובה שלוש אחוז",
        itemCode: null,
        lineTotal: 7.5,
        reason: "ambiguous_active_alias",
      },
    ]);
    expect(report.capabilityFlags.activeAliasMatchingEnabled).toBe(false);
    expect(report.blockerCodes).toContain(
      "active_alias_matching_unavailable_no_unambiguous_active_aliases",
    );
  });

  it("accepts the same exact source code across stores when it resolves to one canonical product", () => {
    const report = buildRuntimeScanResponse({
      receiptLines: [
        {
          id: "line_1",
          rawName: "חלב",
          itemCode: "7290004131074",
          lineTotal: 6.9,
        },
      ],
      catalogRows: [
        baseRow,
        {
          ...baseRow,
          sourceProductId: "sp_2",
          chainName: "rami_levy",
          chainHebrewName: "רמי לוי",
          storeName: "רמי לוי רמת החייל",
          storeCity: "תל אביב",
        },
      ],
      receiptStore: { name: "demo", chain: "manual", city: "Ramat Gan" },
      snapshotDate: "2026-06-10",
    });

    expect(report.scanResponse.products).toHaveLength(1);
    expect(report.scanResponse.products[0]).toMatchObject({
      name: "חלב תנובה 3% 1 ליטר",
      barcode: "7290004131074",
      matchType: "barcode",
    });
    expect(report.unmatchedLines).toEqual([]);
  });

  it("keeps private seeded source codes as source-code matches rather than barcode matches", () => {
    const report = buildRuntimeScanResponse({
      receiptLines: [
        {
          id: "line_private",
          rawName: "פרטי",
          itemCode: "12345678",
          lineTotal: 4.2,
        },
      ],
      catalogRows: [
        {
          ...baseRow,
          sourceProductId: "sp_private",
          sourceItemCode: "12345678",
          barcodeKind: "chain_private",
        },
      ],
      receiptStore: { name: "שופרסל", chain: "שופרסל", city: "Ramat Gan" },
      snapshotDate: "2026-06-10",
    });

    expect(report.scanResponse.products).toHaveLength(1);
    expect(report.scanResponse.products[0]).toMatchObject({
      barcode: null,
      matchType: "source_code",
      matchEvidence: {
        kind: "private_source_code",
        label: "קוד מקור רשמי",
        matchedValue: "12345678",
        sourceBacked: true,
        runtimeOnly: false,
        evaluatorGuarded: false,
      },
    });
  });

  it("matches Carrefour four-digit private source codes with Carrefour receipt context", () => {
    const report = buildRuntimeScanResponse({
      receiptLines: [
        {
          id: "line_carrefour_cucumber",
          rawName: "מלפפון",
          itemCode: "1502",
          lineTotal: 8,
        },
      ],
      catalogRows: [
        {
          ...baseRow,
          sourceProductId: "sp_carrefour_cucumber",
          sourceItemCode: "1502",
          sourceItemName: "מלפפון",
          normalizedSourceName: "מלפפון",
          barcodeKind: "chain_private",
          canonicalProductId: "cp_carrefour_cucumber",
          canonicalName: "מלפפון",
          normalizedCanonicalName: "מלפפון",
          chainCode: "7290055700007",
          chainName: "carrefour",
          chainHebrewName: "קרפור",
          storeName: "קרפור סיטי",
          price: 5.9,
        },
      ],
      receiptStore: { name: "קרפור סיטי", chain: "קרפור", city: "רמת השרון" },
      snapshotDate: "2026-06-10",
      enableLivePriceComparison: true,
    });

    expect(report.scanResponse.products).toHaveLength(1);
    expect(report.scanResponse.products[0]).toMatchObject({
      barcode: null,
      matchType: "source_code",
      matchEvidence: {
        kind: "private_source_code",
        matchedValue: "1502",
      },
    });
    expect(report.unmatchedLines).toEqual([]);
  });

  it("matches Osher Ad private source codes with Osher receipt context", () => {
    const report = buildRuntimeScanResponse({
      receiptLines: [
        {
          id: "line_osher_private",
          rawName: "מלפפון",
          itemCode: "1502",
          lineTotal: 8,
        },
      ],
      catalogRows: [
        {
          ...baseRow,
          sourceProductId: "sp_osher_cucumber",
          sourceItemCode: "1502",
          sourceItemName: "מלפפון",
          normalizedSourceName: "מלפפון",
          barcodeKind: "chain_private",
          canonicalProductId: "cp_osher_cucumber",
          canonicalName: "מלפפון",
          normalizedCanonicalName: "מלפפון",
          chainCode: "7290103152017",
          chainName: "osher_ad",
          chainHebrewName: "אושר עד",
          storeName: "אושר עד בני ברק",
          price: 5.9,
        },
      ],
      receiptStore: { name: "אושר עד", chain: "אושר עד", city: "בני ברק" },
      snapshotDate: "2026-06-10",
      enableLivePriceComparison: true,
    });

    expect(report.scanResponse.products).toHaveLength(1);
    expect(report.scanResponse.products[0]).toMatchObject({
      barcode: null,
      matchType: "source_code",
      matchEvidence: {
        kind: "private_source_code",
        matchedValue: "1502",
      },
    });
    expect(report.unmatchedLines).toEqual([]);
  });

  it("does not use Osher Ad chain short codes before an evidence gate", () => {
    const report = buildRuntimeScanResponse({
      receiptLines: [
        {
          id: "line_osher_short_code",
          rawName: "ביסלי גריל 70 גרם",
          itemCode: "66141",
          lineTotal: 3.59,
        },
      ],
      catalogRows: [
        {
          ...baseRow,
          sourceProductId: "sp_osher_bisli_grill",
          sourceItemCode: "7290000066141",
          chainShortCodes: ["66141"],
          sourceItemName: "ביסלי גריל 70 גרם",
          normalizedSourceName: "ביסלי גריל 70 גרם",
          canonicalProductId: "cp_bisli_grill",
          canonicalName: "ביסלי גריל 70 גרם",
          normalizedCanonicalName: "ביסלי גריל 70 גרם",
          chainCode: "7290103152017",
          chainName: "osher_ad",
          chainHebrewName: "אושר עד",
          price: 2.9,
          unitPrice: 2.9,
        },
      ],
      enableLivePriceComparison: true,
      enableChainShortCodeMatching: true,
      receiptStore: { name: "אושר עד", chain: "אושר עד", city: "בני ברק" },
      snapshotDate: "2026-06-10",
    });

    expect(report.scanResponse.products).toEqual([]);
    expect(report.unmatchedLines).toEqual([
      expect.objectContaining({
        lineId: "line_osher_short_code",
        reason: "no_seed_source_match",
      }),
    ]);
  });

  it("matches Tiv Taam private source codes with Tiv receipt context", () => {
    const report = buildRuntimeScanResponse({
      receiptLines: [
        {
          id: "line_tiv_private",
          rawName: "מוצר פרטי טיב",
          itemCode: "12345678",
          lineTotal: 8,
        },
      ],
      catalogRows: [
        {
          ...baseRow,
          sourceProductId: "sp_tiv_private",
          sourceItemCode: "12345678",
          sourceItemName: "מוצר פרטי טיב",
          normalizedSourceName: "מוצר פרטי טיב",
          barcodeKind: "chain_private",
          canonicalProductId: "cp_tiv_private",
          canonicalName: "מוצר פרטי טיב",
          normalizedCanonicalName: "מוצר פרטי טיב",
          chainCode: "7290873255550",
          chainName: "tiv_taam",
          chainHebrewName: "טיב טעם",
          storeName: "טיב טעם רמת החייל",
          price: 5.9,
        },
      ],
      receiptStore: { name: "טיב טעם", chain: "טיב טעם", city: "תל אביב" },
      snapshotDate: "2026-06-28",
      enableLivePriceComparison: true,
    });

    expect(report.scanResponse.products).toHaveLength(1);
    expect(report.scanResponse.products[0]).toMatchObject({
      barcode: null,
      matchType: "source_code",
      matchEvidence: {
        kind: "private_source_code",
        matchedValue: "12345678",
      },
    });
    expect(report.unmatchedLines).toEqual([]);
  });

  it("does not use Tiv Taam chain short codes before an evidence gate", () => {
    const report = buildRuntimeScanResponse({
      receiptLines: [
        {
          id: "line_tiv_short_code",
          rawName: "ביסלי גריל 70 גרם",
          itemCode: "66141",
          lineTotal: 3.59,
        },
      ],
      catalogRows: [
        {
          ...baseRow,
          sourceProductId: "sp_tiv_bisli_grill",
          sourceItemCode: "7290000066141",
          chainShortCodes: ["66141"],
          sourceItemName: "ביסלי גריל 70 גרם",
          normalizedSourceName: "ביסלי גריל 70 גרם",
          canonicalProductId: "cp_bisli_grill",
          canonicalName: "ביסלי גריל 70 גרם",
          normalizedCanonicalName: "ביסלי גריל 70 גרם",
          chainCode: "7290873255550",
          chainName: "tiv_taam",
          chainHebrewName: "טיב טעם",
          price: 2.9,
          unitPrice: 2.9,
        },
      ],
      enableLivePriceComparison: true,
      enableChainShortCodeMatching: true,
      receiptStore: { name: "טיב טעם", chain: "טיב טעם", city: "תל אביב" },
      snapshotDate: "2026-06-28",
    });

    expect(report.scanResponse.products).toEqual([]);
    expect(report.unmatchedLines).toEqual([
      expect.objectContaining({
        lineId: "line_tiv_short_code",
        reason: "no_seed_source_match",
      }),
    ]);
  });

  it.each([
    {
      chainCode: "7290803800003",
      chainHebrewName: "יוחננוף",
      chainName: "yohananof",
      itemCode: "1502",
      receiptStore: { name: "יוחננוף", chain: "יוחננוף", city: "ראשון לציון" },
      sourceProductId: "sp_yohananof_private",
    },
    {
      chainCode: "7290661400001",
      chainHebrewName: "מחסני השוק",
      chainName: "mahsani_hashuk",
      itemCode: "1502",
      receiptStore: { name: "מחסני השוק", chain: "מחסני השוק", city: "באר שבע" },
      sourceProductId: "sp_mahsani_hashuk_private",
    },
    {
      chainCode: "7290696200003",
      chainHebrewName: "ויקטורי",
      chainName: "victory",
      itemCode: "1502",
      receiptStore: { name: "ויקטורי", chain: "ויקטורי", city: "חולון" },
      sourceProductId: "sp_victory_private",
    },
    {
      chainCode: "7290058173198",
      chainHebrewName: "זול ובגדול",
      chainName: "zol_vebegadol",
      itemCode: "1502",
      receiptStore: { name: "זול ובגדול", chain: "זול ובגדול", city: "ירושלים" },
      sourceProductId: "sp_zol_vebegadol_private",
    },
  ])("matches $chainName private source codes with matching receipt context", (input) => {
    const report = buildRuntimeScanResponse({
      receiptLines: [
        {
          id: `line_${input.chainName}_private`,
          rawName: "מלפפון",
          itemCode: input.itemCode,
          lineTotal: 8,
        },
      ],
      catalogRows: [
        {
          ...baseRow,
          sourceProductId: input.sourceProductId,
          sourceItemCode: input.itemCode,
          sourceItemName: "מלפפון",
          normalizedSourceName: "מלפפון",
          barcodeKind: "chain_private",
          canonicalProductId: `cp_${input.chainName}_private`,
          canonicalName: "מלפפון",
          normalizedCanonicalName: "מלפפון",
          chainCode: input.chainCode,
          chainName: input.chainName,
          chainHebrewName: input.chainHebrewName,
          storeName: input.receiptStore.name,
          price: 5.9,
        },
      ],
      receiptStore: input.receiptStore,
      snapshotDate: "2026-06-29",
      enableLivePriceComparison: true,
    });

    expect(report.scanResponse.products).toHaveLength(1);
    expect(report.scanResponse.products[0]).toMatchObject({
      barcode: null,
      matchType: "source_code",
      matchEvidence: {
        kind: "private_source_code",
        matchedValue: input.itemCode,
      },
    });
    expect(report.unmatchedLines).toEqual([]);
  });

  it.each([
    {
      chainCode: "7290803800003",
      chainHebrewName: "יוחננוף",
      chainName: "yohananof",
      receiptStore: { name: "יוחננוף", chain: "יוחננוף", city: "ראשון לציון" },
    },
    {
      chainCode: "7290661400001",
      chainHebrewName: "מחסני השוק",
      chainName: "mahsani_hashuk",
      receiptStore: { name: "מחסני השוק", chain: "מחסני השוק", city: "באר שבע" },
    },
    {
      chainCode: "7290696200003",
      chainHebrewName: "ויקטורי",
      chainName: "victory",
      receiptStore: { name: "ויקטורי", chain: "ויקטורי", city: "חולון" },
    },
    {
      chainCode: "7290058173198",
      chainHebrewName: "זול ובגדול",
      chainName: "zol_vebegadol",
      receiptStore: { name: "זול ובגדול", chain: "זול ובגדול", city: "ירושלים" },
    },
  ])("does not use $chainName chain short codes before an evidence gate", (input) => {
    const report = buildRuntimeScanResponse({
      receiptLines: [
        {
          id: `line_${input.chainName}_short_code`,
          rawName: "ביסלי גריל 70 גרם",
          itemCode: "66141",
          lineTotal: 3.59,
        },
      ],
      catalogRows: [
        {
          ...baseRow,
          sourceProductId: `sp_${input.chainName}_bisli_grill`,
          sourceItemCode: "7290000066141",
          chainShortCodes: ["66141"],
          sourceItemName: "ביסלי גריל 70 גרם",
          normalizedSourceName: "ביסלי גריל 70 גרם",
          canonicalProductId: "cp_bisli_grill",
          canonicalName: "ביסלי גריל 70 גרם",
          normalizedCanonicalName: "ביסלי גריל 70 גרם",
          chainCode: input.chainCode,
          chainName: input.chainName,
          chainHebrewName: input.chainHebrewName,
          price: 2.9,
          unitPrice: 2.9,
        },
      ],
      enableLivePriceComparison: true,
      enableChainShortCodeMatching: true,
      receiptStore: input.receiptStore,
      snapshotDate: "2026-06-29",
    });

    expect(report.scanResponse.products).toEqual([]);
    expect(report.unmatchedLines).toEqual([
      expect.objectContaining({
        lineId: `line_${input.chainName}_short_code`,
        reason: "no_seed_source_match",
      }),
    ]);
  });

  it("matches Shufersal chain short codes through a guarded global suffix candidate", () => {
    const report = buildRuntimeScanResponse({
      receiptLines: [
        {
          id: "line_bisli_short_code",
          rawName: "ביסלי גריל 70 גרם",
          itemCode: "66141",
          lineTotal: 3.59,
        },
      ],
      catalogRows: [
        {
          ...baseRow,
          sourceProductId: "sp_bisli_grill",
          sourceItemCode: "7290000066141",
          chainShortCodes: ["66141"],
          sourceItemName: "ביסלי גריל 70 גרם",
          normalizedSourceName: "ביסלי גריל 70 גרם",
          canonicalProductId: "cp_bisli_grill",
          canonicalName: "ביסלי גריל 70 גרם",
          normalizedCanonicalName: "ביסלי גריל 70 גרם",
          price: 2.9,
          unitPrice: 2.9,
        },
      ],
      enableLivePriceComparison: true,
      enableChainShortCodeMatching: true,
      receiptStore: { name: "שופרסל", chain: "שופרסל", city: "Ramat Gan" },
      snapshotDate: "2026-06-10",
    });

    expect(report.scanResponse.products).toHaveLength(1);
    expect(report.scanResponse.products[0]).toMatchObject({
      name: "ביסלי גריל 70 גרם",
      barcode: null,
      matchType: "chain_short_code",
      pricePaid: 3.59,
      priceFair: 2.9,
      diff: 0.69,
      matchEvidence: {
        kind: "chain_short_code",
        matchedValue: "66141",
        sourceName: "ביסלי גריל 70 גרם",
        sourceBacked: true,
        runtimeOnly: true,
        evaluatorGuarded: true,
      },
    });
    expect(report.unmatchedLines).toEqual([]);
  });

  it("matches Rami Levy chain short codes through a guarded chain-scoped suffix candidate", () => {
    const report = buildRuntimeScanResponse({
      receiptLines: [
        {
          id: "line_rami_short_code",
          rawName: "דבש לחיץ 400 גרם",
          itemCode: "000019",
          lineTotal: 7.9,
        },
      ],
      catalogRows: [
        {
          ...baseRow,
          sourceProductId: "sp_rami_dvash",
          sourceItemCode: "7297395000019",
          chainShortCodes: ["000019"],
          sourceItemName: "דבש לחיץ 400 גרם",
          normalizedSourceName: "דבש לחיץ 400 גרם",
          canonicalProductId: "cp_rami_dvash",
          canonicalName: "דבש לחיץ 400 גרם",
          normalizedCanonicalName: "דבש לחיץ 400 גרם",
          chainCode: "7290058140886",
          chainName: "rami_levy",
          chainHebrewName: "רמי לוי",
          storeName: "רמי לוי",
          storeRef: "store_rami_levy_062",
          price: 6.9,
          unitPrice: 6.9,
        },
      ],
      enableLivePriceComparison: true,
      enableChainShortCodeMatching: true,
      receiptStore: { name: "רמי לוי", chain: "רמי לוי", city: "נשר" },
      snapshotDate: "2026-06-10",
    });

    expect(report.scanResponse.products).toHaveLength(1);
    expect(report.scanResponse.products[0]).toMatchObject({
      name: "דבש לחיץ 400 גרם",
      barcode: null,
      matchType: "chain_short_code",
      pricePaid: 7.9,
      priceFair: 6.9,
      diff: 1,
      matchEvidence: {
        kind: "chain_short_code",
        matchedValue: "000019",
        sourceName: "דבש לחיץ 400 גרם",
        sourceBacked: true,
        runtimeOnly: true,
        evaluatorGuarded: true,
      },
    });
    expect(report.unmatchedLines).toEqual([]);
  });

  it("compares Shufersal short-code matches against cross-chain global peers", () => {
    const report = buildRuntimeScanResponse({
      receiptLines: [
        {
          id: "line_bisli_short_code",
          rawName: "ביסלי גריל 70 גרם",
          itemCode: "66141",
          lineTotal: 3.59,
        },
      ],
      catalogRows: [
        {
          ...baseRow,
          sourceProductId: "sp_shufersal_bisli_grill",
          sourceItemCode: "7290000066141",
          chainShortCodes: ["66141"],
          chainShortCodeChainKey: "shufersal",
          sourceItemName: "ביסלי גריל 70 גרם",
          normalizedSourceName: "ביסלי גריל 70 גרם",
          canonicalProductId: "cp_bisli_grill",
          canonicalName: "ביסלי גריל 70 גרם",
          normalizedCanonicalName: "ביסלי גריל 70 גרם",
          chainCode: "7290027600007",
          chainName: "shufersal",
          chainHebrewName: "שופרסל",
          price: 2.9,
          unitPrice: 2.9,
        },
        {
          ...baseRow,
          sourceProductId: "sp_carrefour_bisli_grill",
          sourceItemCode: "7290000066141",
          chainShortCodes: ["66141"],
          chainShortCodeChainKey: "shufersal",
          sourceItemName: "ביסלי גריל 70גרם",
          normalizedSourceName: "ביסלי גריל 70 גרם",
          canonicalProductId: "cp_bisli_grill",
          canonicalName: "ביסלי גריל 70 גרם",
          normalizedCanonicalName: "ביסלי גריל 70 גרם",
          chainCode: "7290055700007",
          chainName: "carrefour",
          chainHebrewName: "קרפור",
          storeName: "קרפור מרקט",
          price: 2.4,
          unitPrice: 2.4,
        },
      ],
      enableLivePriceComparison: true,
      enableChainShortCodeMatching: true,
      receiptStore: { name: "שופרסל", chain: "שופרסל", city: "Ramat Gan" },
      snapshotDate: "2026-06-10",
    });

    expect(report.scanResponse.products).toHaveLength(1);
    expect(report.scanResponse.products[0]).toMatchObject({
      name: "ביסלי גריל 70 גרם",
      matchType: "chain_short_code",
      cheapestChain: "קרפור",
      cheapestStore: "קרפור מרקט",
      priceFair: 2.4,
      diff: 1.19,
      matchEvidence: {
        kind: "chain_short_code",
        matchedValue: "66141",
        sourceName: "ביסלי גריל 70גרם",
      },
    });
  });

  it("matches Carrefour four-digit short codes through a guarded global candidate", () => {
    const report = buildRuntimeScanResponse({
      receiptLines: [
        {
          id: "line_carrefour_zucchini",
          rawName: "קישוא זוקיני",
          itemCode: "4051",
          lineTotal: 11.25,
          quantity: 0.945,
          unitPrice: 11.9,
          priceComparisonBasis: "unit_price",
        },
      ],
      catalogRows: [
        {
          ...baseRow,
          sourceProductId: "sp_carrefour_zucchini",
          sourceItemCode: "7290000004051",
          chainShortCodes: ["4051"],
          sourceItemName: "קישוא זוקיני",
          normalizedSourceName: "קישוא זוקיני",
          barcodeKind: "global_ean13",
          canonicalProductId: "cp_carrefour_zucchini",
          canonicalName: "קישוא זוקיני",
          normalizedCanonicalName: "קישוא זוקיני",
          chainCode: "7290055700007",
          chainName: "carrefour",
          chainHebrewName: "קרפור",
          storeName: "קרפור סיטי",
          storeCity: "רמת השרון",
          price: 8.9,
          unitPrice: 8.9,
        },
      ],
      enableLivePriceComparison: true,
      enableChainShortCodeMatching: true,
      receiptStore: { name: "קרפור סיטי", chain: "קרפור", city: "רמת השרון" },
      snapshotDate: "2026-06-10",
    });

    expect(report.scanResponse.products).toHaveLength(1);
    expect(report.scanResponse.products[0]).toMatchObject({
      name: "קישוא זוקיני",
      barcode: null,
      matchType: "chain_short_code",
      pricePaid: 11.25,
      priceFair: 8.41,
      diff: 2.84,
      matchEvidence: {
        kind: "chain_short_code",
        matchedValue: "4051",
        sourceName: "קישוא זוקיני",
        sourceBacked: true,
        runtimeOnly: true,
        evaluatorGuarded: true,
      },
    });
    expect(report.unmatchedLines).toEqual([]);
  });

  it("keeps identical Shufersal and Rami Levy short codes scoped by receipt chain", () => {
    const report = buildRuntimeScanResponse({
      receiptLines: [
        {
          id: "line_shared_short_code",
          rawName: "דבש לחיץ 400 גרם",
          itemCode: "000019",
          lineTotal: 7.9,
        },
      ],
      catalogRows: [
        {
          ...baseRow,
          sourceProductId: "sp_shufersal_other",
          sourceItemCode: "7290000000019",
          chainShortCodes: ["000019"],
          sourceItemName: "מוצר שופרסל אחר",
          normalizedSourceName: "מוצר שופרסל אחר",
          canonicalProductId: "cp_shufersal_other",
          canonicalName: "מוצר שופרסל אחר",
          normalizedCanonicalName: "מוצר שופרסל אחר",
          price: 1.9,
        },
        {
          ...baseRow,
          sourceProductId: "sp_rami_dvash",
          sourceItemCode: "7297395000019",
          chainShortCodes: ["000019"],
          sourceItemName: "דבש לחיץ 400 גרם",
          normalizedSourceName: "דבש לחיץ 400 גרם",
          canonicalProductId: "cp_rami_dvash",
          canonicalName: "דבש לחיץ 400 גרם",
          normalizedCanonicalName: "דבש לחיץ 400 גרם",
          chainCode: "7290058140886",
          chainName: "rami_levy",
          chainHebrewName: "רמי לוי",
          storeName: "רמי לוי",
          price: 6.9,
        },
      ],
      enableLivePriceComparison: true,
      enableChainShortCodeMatching: true,
      receiptStore: { name: "רמי לוי", chain: "רמי לוי", city: "נשר" },
      snapshotDate: "2026-06-10",
    });

    expect(report.scanResponse.products).toHaveLength(1);
    expect(report.scanResponse.products[0]).toMatchObject({
      name: "דבש לחיץ 400 גרם",
      matchType: "chain_short_code",
      priceFair: 6.9,
    });
  });

  it("does not infer Shufersal chain short codes without an active DB candidate", () => {
    const report = buildRuntimeScanResponse({
      receiptLines: [
        {
          id: "line_bisli_short_code_without_candidate",
          rawName: "ביסלי גריל 70 גרם",
          itemCode: "66141",
          lineTotal: 3.59,
        },
      ],
      catalogRows: [
        {
          ...baseRow,
          sourceProductId: "sp_bisli_grill",
          sourceItemCode: "7290000066141",
          sourceItemName: "ביסלי גריל 70 גרם",
          normalizedSourceName: "ביסלי גריל 70 גרם",
          canonicalProductId: "cp_bisli_grill",
          canonicalName: "ביסלי גריל 70 גרם",
          normalizedCanonicalName: "ביסלי גריל 70 גרם",
          price: 2.9,
          unitPrice: 2.9,
        },
      ],
      enableLivePriceComparison: true,
      enableChainShortCodeMatching: true,
      receiptStore: { name: "שופרסל", chain: "שופרסל", city: "Ramat Gan" },
      snapshotDate: "2026-06-10",
    });

    expect(report.scanResponse.products).toEqual([]);
    expect(report.unmatchedLines).toEqual([
      expect.objectContaining({
        lineId: "line_bisli_short_code_without_candidate",
        reason: "no_seed_source_match",
      }),
    ]);
  });

  it("does not use Shufersal chain short codes outside Shufersal context", () => {
    const report = buildRuntimeScanResponse({
      receiptLines: [
        {
          id: "line_bisli_short_code_wrong_chain",
          rawName: "ביסלי גריל 70 גרם",
          itemCode: "66141",
          lineTotal: 3.59,
        },
      ],
      catalogRows: [
        {
          ...baseRow,
          sourceProductId: "sp_bisli_grill",
          sourceItemCode: "7290000066141",
          chainShortCodes: ["66141"],
          sourceItemName: "ביסלי גריל 70 גרם",
          normalizedSourceName: "ביסלי גריל 70 גרם",
          canonicalProductId: "cp_bisli_grill",
          canonicalName: "ביסלי גריל 70 גרם",
          normalizedCanonicalName: "ביסלי גריל 70 גרם",
          price: 2.9,
          unitPrice: 2.9,
        },
      ],
      enableLivePriceComparison: true,
      enableChainShortCodeMatching: true,
      receiptStore: { name: "חצי חינם", chain: "חצי חינם", city: "Holon" },
      snapshotDate: "2026-06-10",
    });

    expect(report.scanResponse.products).toEqual([]);
    expect(report.unmatchedLines).toEqual([
      expect.objectContaining({
        lineId: "line_bisli_short_code_wrong_chain",
        reason: "no_seed_source_match",
      }),
    ]);
  });

  it("does not exact-match private source codes without compatible receipt chain context", () => {
    const report = buildRuntimeScanResponse({
      receiptLines: [
        {
          id: "line_private_unsupported_chain",
          rawName: "פרטי",
          itemCode: "12345678",
          lineTotal: 4.2,
        },
      ],
      catalogRows: [
        {
          ...baseRow,
          sourceProductId: "sp_private",
          sourceItemCode: "12345678",
          barcodeKind: "chain_private",
        },
      ],
      receiptStore: { name: "חצי חינם", chain: "חצי חינם", city: "Holon" },
      snapshotDate: "2026-06-10",
    });

    expect(report.scanResponse.products).toEqual([]);
    expect(report.unmatchedLines).toEqual([
      expect.objectContaining({
        lineId: "line_private_unsupported_chain",
        itemCode: "12345678",
        reason: "no_seed_source_match",
      }),
    ]);
    expect(report.scanResponse.matchDiagnostics).toEqual([
      expect.objectContaining({
        lineId: "line_private_unsupported_chain",
        status: "no_safe_match",
        reason: "no_seed_source_match",
      }),
    ]);
  });

  it("does not use a safe promo price below the receipt quantity minimum", () => {
    const report = buildRuntimeScanResponse({
      receiptLines: [
        {
          id: "line_bisli_single",
          rawName: "ביסלי גריל 70 גרם",
          itemCode: "7290000066141",
          lineTotal: 3,
          quantity: 1,
          unitPrice: 3,
          priceComparisonBasis: "unit_price",
        },
      ],
      catalogRows: [
        {
          ...baseRow,
          sourceProductId: "sp_bisli_grill_bulk_promo",
          sourceItemCode: "7290000066141",
          sourceItemName: "ביסלי גריל 70 גרם",
          normalizedSourceName: "ביסלי גריל 70 גרם",
          canonicalProductId: "cp_bisli_grill",
          canonicalName: "ביסלי גריל 70 גרם",
          normalizedCanonicalName: "ביסלי גריל 70 גרם",
          price: 2.82,
          safePromoMinQty: 9,
          effectivePriceSource: "safe_promo",
          promoStatus: "safe_effective_price",
        },
        {
          ...baseRow,
          sourceProductId: "sp_bisli_grill_single_promo",
          sourceItemCode: "7290000066141",
          sourceItemName: "ביסלי גריל 70 גרם",
          normalizedSourceName: "ביסלי גריל 70 גרם",
          canonicalProductId: "cp_bisli_grill",
          canonicalName: "ביסלי גריל 70 גרם",
          normalizedCanonicalName: "ביסלי גריל 70 גרם",
          price: 2.9,
          safePromoMinQty: 1,
          effectivePriceSource: "safe_promo",
          promoStatus: "safe_effective_price",
        },
      ],
      activeAliasRows: [],
      enableLivePriceComparison: true,
      receiptStore: { name: "שופרסל", chain: "שופרסל", city: "רמת גן" },
      snapshotDate: "2026-06-10",
    });

    expect(report.scanResponse.products).toHaveLength(1);
    expect(report.scanResponse.products[0]).toMatchObject({
      priceFair: 2.9,
      diff: 0.1,
      fairUnitPrice: 2.9,
    });
  });

  it("does not ignore unsupported private receipt codes for runtime candidate evidence", () => {
    const report = buildRuntimeScanResponse({
      receiptLines: [
        {
          id: "line_private_guarded_candidate",
          rawName: "חלב תנובה 3% 1 ליטר",
          itemCode: "12345678",
          lineTotal: 7.5,
        },
      ],
      catalogRows: [
        {
          ...baseRow,
          sourceProductId: "sp_private",
          sourceItemCode: "12345678",
          sourceItemName: "חלב תנובה 3% 1 ליטר",
          normalizedSourceName: "חלב תנובה 3% 1 ליטר",
          barcodeKind: "chain_private",
          price: 5.9,
        },
      ],
      enableLivePriceComparison: true,
      enableRuntimeCandidateMatching: true,
      runtimeCandidateGuardrailAccepted: true,
      receiptStore: { name: "חצי חינם", chain: "חצי חינם", city: "Holon" },
      snapshotDate: "2026-06-10",
    });

    expect(report.scanResponse.products).toEqual([]);
    expect(report.unmatchedLines).toEqual([
      expect.objectContaining({
        lineId: "line_private_guarded_candidate",
        itemCode: "12345678",
        reason: "no_seed_source_match",
      }),
    ]);
    expect(report.scanResponse.matchDiagnostics).toEqual([
      expect.objectContaining({
        lineId: "line_private_guarded_candidate",
        status: "no_safe_match",
        reason: "no_seed_source_match",
      }),
    ]);
  });

  it("does not use composite slash-delimited receipt names as runtime candidate evidence after private-code exact lookup misses", () => {
    const report = buildRuntimeScanResponse({
      receiptLines: [
        {
          id: "line_private_composite_candidate",
          rawName: "טורטיה חיטה/פשתן וציה/כוסמת/",
          itemCode: "3623169",
          lineTotal: 9.9,
        },
      ],
      catalogRows: [
        {
          ...baseRow,
          sourceProductId: "sp_composite_option",
          sourceItemCode: "3623169",
          sourceItemName: "טורטיה חיטה פשתן וציה כוסמת",
          normalizedSourceName: "טורטיה חיטה פשתן וציה כוסמת",
          barcodeKind: "chain_private",
          canonicalProductId: "cp_composite_option",
          canonicalName: "טורטיה חיטה פשתן וציה כוסמת",
          normalizedCanonicalName: "טורטיה חיטה פשתן וציה כוסמת",
          chainCode: "7290058140886",
          chainName: "rami_levy",
          chainHebrewName: "רמי לוי",
          price: 7.9,
        },
      ],
      enableLivePriceComparison: true,
      enableRuntimeCandidateMatching: true,
      runtimeCandidateGuardrailAccepted: true,
      receiptStore: { name: "חצי חינם", chain: "חצי חינם", city: "Holon" },
      snapshotDate: "2026-06-10",
    });

    expect(report.scanResponse.products).toEqual([]);
    expect(report.unmatchedLines).toMatchObject([
      {
        lineId: "line_private_composite_candidate",
        reason: "composite_or_option_receipt_line",
      },
    ]);
    expect(report.scanResponse.matchDiagnostics).toContainEqual(
      expect.objectContaining({
        lineId: "line_private_composite_candidate",
        status: "no_safe_match",
        reason: "composite_or_option_receipt_line",
      }),
    );
  });

  it("keeps exact private source-code matches even when the receipt label is composite", () => {
    const report = buildRuntimeScanResponse({
      receiptLines: [
        {
          id: "line_private_composite_exact",
          rawName: "טורטיה חיטה/פשתן וציה/כוסמת/",
          itemCode: "3623169",
          lineTotal: 9.9,
        },
      ],
      catalogRows: [
        {
          ...baseRow,
          sourceProductId: "sp_composite_exact",
          sourceItemCode: "3623169",
          sourceItemName: "טורטיה חיטה פשתן וציה כוסמת",
          normalizedSourceName: "טורטיה חיטה פשתן וציה כוסמת",
          barcodeKind: "chain_private",
          canonicalProductId: "cp_composite_exact",
          canonicalName: "טורטיה חיטה פשתן וציה כוסמת",
          normalizedCanonicalName: "טורטיה חיטה פשתן וציה כוסמת",
          chainCode: "7290058140886",
          chainName: "rami_levy",
          chainHebrewName: "רמי לוי",
          price: 7.9,
        },
      ],
      enableLivePriceComparison: true,
      enableRuntimeCandidateMatching: true,
      runtimeCandidateGuardrailAccepted: true,
      receiptStore: { name: "רמי לוי", chain: "רמי לוי", city: "נשר" },
      snapshotDate: "2026-06-10",
    });

    expect(report.scanResponse.products).toHaveLength(1);
    expect(report.scanResponse.products[0]).toMatchObject({
      barcode: null,
      matchType: "source_code",
      matchEvidence: {
        kind: "private_source_code",
      },
    });
    expect(report.unmatchedLines).toEqual([]);
  });

  it("treats accepted UPC-A catalog rows as global barcode matches", () => {
    const report = buildRuntimeScanResponse({
      receiptLines: [
        {
          id: "line_upca",
          rawName: "דגני בוקר",
          itemCode: "884912129512",
          lineTotal: 21.9,
        },
      ],
      catalogRows: [
        {
          ...baseRow,
          sourceProductId: "sp_upca",
          sourceItemCode: "884912129512",
          barcodeKind: "global_upca",
          canonicalProductId: "cp_upca",
          canonicalName: "דגני בוקר 311 גרם",
          normalizedCanonicalName: "דגני בוקר 311 גרם",
        },
      ],
      receiptStore: { name: "demo", chain: "manual", city: "Ramat Gan" },
      snapshotDate: "2026-06-10",
    });

    expect(report.scanResponse.products).toHaveLength(1);
    expect(report.scanResponse.products[0]).toMatchObject({
      barcode: "884912129512",
      matchType: "barcode",
    });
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

  it("fails closed before lookup for unresolved placeholders and short receipt codes", () => {
    const report = buildRuntimeScanResponse({
      receiptLines: [
        {
          id: "line_pending",
          rawName: "pending",
          itemCode: "source_resolution_pending",
          lineTotal: 10,
        },
        {
          id: "line_short",
          rawName: "short code",
          itemCode: "22",
          lineTotal: 4,
        },
        {
          id: "line_missing",
          rawName: "missing",
          itemCode: null,
          lineTotal: 2,
        },
      ],
      catalogRows: [
        baseRow,
        {
          ...baseRow,
          sourceProductId: "sp_invalid",
          sourceItemCode: "source_resolution_pending",
        },
      ],
      receiptStore: { name: "demo", chain: "manual", city: "Ramat Gan" },
      snapshotDate: "2026-06-10",
    });

    expect(report.scanResponse.products).toEqual([]);
    expect(report.unmatchedLines.map((line) => line.reason)).toEqual([
      "invalid_source_code",
      "invalid_source_code",
      "missing_code",
    ]);
  });

  it("keeps five and six digit OCR private codes available for safe source lookup fallback", () => {
    const report = buildRuntimeScanResponse({
      receiptLines: [
        {
          id: "line_private_five",
          rawName: "חלב 3% בנר",
          itemCode: "42244",
          lineTotal: 9.9,
        },
        {
          id: "line_private_six",
          rawName: "חיתולי פרידום",
          itemCode: "263830",
          lineTotal: 55,
        },
      ],
      catalogRows: [baseRow],
      receiptStore: { name: "unknown", chain: "unknown", city: "Petah Tikva" },
      snapshotDate: "2026-06-10",
    });

    expect(report.scanResponse.products).toEqual([]);
    expect(report.unmatchedLines.map((line) => line.reason)).toEqual([
      "no_seed_source_match",
      "no_seed_source_match",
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

  it("does not count excluded store prices as customer-facing comparison availability", () => {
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
        {
          ...baseRow,
          price: 5.5,
          storeName: "קרפור מרקט אילת",
          customerFacingCheaperEligible: false,
        },
      ],
      enableLivePriceComparison: true,
      receiptStore: { name: "demo", chain: "manual", city: "Ramat Gan" },
      snapshotDate: "2026-06-10",
    });

    expect(report.scanResponse.products).toEqual([]);
    expect(report.capabilityFlags.storePricesAvailable).toBe(false);
    expect(report.capabilityFlags.livePriceComparisonReady).toBe(false);
    expect(report.blockerCodes).toContain("store_prices_missing_price_comparison_blocked");
  });

  it("uses the cheapest verified store price when live price comparison is enabled", () => {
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
        {
          ...baseRow,
          sourceProductId: "sp_2",
          chainName: "rami_levy",
          chainHebrewName: "רמי לוי",
          price: 5.9,
          storeName: "רמי לוי",
        },
      ],
      enableLivePriceComparison: true,
      receiptStore: { name: "demo", chain: "manual", city: "Ramat Gan" },
      snapshotDate: "2026-06-10",
    });

    expect(report.scanResponse.products[0]).toMatchObject({
      pricePaid: 7.5,
      priceFair: 5.9,
      diff: 1.6,
      cheapestChain: "רמי לוי",
      cheapestStore: "רמי לוי",
    });
    expect(report.scanResponse.summary).toMatchObject({
      paidTotal: 7.5,
      receiptPaidTotal: 7.5,
      matchedPaidTotal: 7.5,
      unmatchedPaidTotal: 0,
      fairTotal: 5.9,
      frayerTax: 1.6,
      frayerTaxPct: 21.33,
      matchedCount: 1,
      unmatchedCount: 0,
      outlierCount: 1,
    });
    expect(report.capabilityFlags.storePricesAvailable).toBe(true);
    expect(report.capabilityFlags.livePriceComparisonReady).toBe(true);
    expect(report.blockerCodes).toContain(
      "live_price_comparison_first_subset_only_no_live_proof",
    );
    expect(report.blockerCodes).not.toContain("price_comparison_evaluator_gate_blocked");
  });

  it("reports the approved evidence store-set comparison scope", () => {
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
        {
          ...baseRow,
          sourceProductId: "sp_2",
          chainName: "rami_levy",
          chainHebrewName: "רמי לוי",
          chainCode: "7290058140886",
          price: 5.9,
          storeName: "Rami Levy broader proof store 005",
          storeRef: "store_rami_levy_broader_005",
        },
      ],
      enableLivePriceComparison: true,
      receiptStore: { name: "demo", chain: "manual", city: "Ramat Gan" },
      snapshotDate: "2026-06-10",
    });

    expect(report.capabilityFlags).toMatchObject({
      fuzzyMatchingEnabled: false,
      runtimeCandidateMatchingEnabled: false,
      comparisonScope: {
        mode: "approved_evidence_store_set",
        chainCount: 2,
        storeCount: 2,
        includesBroaderProofStores: true,
        releaseStatus: "diagnostic_until_live_smoke",
      },
    });
    expect(report.scanResponse.capabilityFlags?.comparisonScope).toEqual(
      report.capabilityFlags.comparisonScope,
    );
  });

  it("does not return live comparison evidence when the selected store price is not cheaper", () => {
    const report = buildRuntimeScanResponse({
      receiptLines: [
        {
          id: "line_upca",
          rawName: "דגני בוקר קוקו פבלס 311 גרם",
          itemCode: "884912129512",
          lineTotal: 21.6,
        },
      ],
      catalogRows: [
        {
          ...baseRow,
          sourceProductId: "sp_shufersal_cereal",
          sourceItemCode: "884912129512",
          sourceItemName: "דגני בוקר קוקו פבלס 311 גרם",
          barcodeKind: "global_upca",
          canonicalProductId: "cp_cereal",
          canonicalName: "דגני בוקר קוקו פבלס 311 גרם",
          normalizedCanonicalName: "דגני בוקר קוקו פבלס 311 גרם",
          price: 23.9,
          storeName: "שופרסל",
        },
        {
          ...baseRow,
          sourceProductId: "sp_rami_cereal",
          sourceItemCode: "884912129512",
          sourceItemName: "דגני בוקר קוקו פבלס 311 גרם",
          barcodeKind: "global_upca",
          canonicalProductId: "cp_cereal",
          canonicalName: "דגני בוקר קוקו פבלס 311 גרם",
          normalizedCanonicalName: "דגני בוקר קוקו פבלס 311 גרם",
          chainName: "rami_levy",
          chainHebrewName: "רמי לוי",
          price: 21.9,
          storeName: "רמי לוי",
        },
      ],
      enableLivePriceComparison: true,
      receiptStore: { name: "demo", chain: "manual", city: "Ramat Gan" },
      snapshotDate: "2026-06-10",
    });

    expect(report.scanResponse.products).toEqual([]);
    expect(report.unmatchedLines).toEqual([
      {
        lineId: "line_upca",
        rawName: "דגני בוקר קוקו פבלס 311 גרם",
        itemCode: "884912129512",
        lineTotal: 21.6,
        reason: "matched_source_not_cheaper",
      },
    ]);
    expect(report.scanResponse.matchDiagnostics).toEqual([
      expect.objectContaining({
        lineId: "line_upca",
        status: "found_not_cheaper",
        reason: "matched_source_not_cheaper",
        selectedPrice: 21.9,
        receiptComparableUnitPrice: 21.6,
      }),
    ]);
    expect(report.scanResponse.summary).toMatchObject({
      paidTotal: 0,
      receiptPaidTotal: 21.6,
      matchedPaidTotal: 0,
      unmatchedPaidTotal: 21.6,
      fairTotal: 0,
      frayerTax: 0,
      matchedCount: 0,
      unmatchedCount: 1,
      outlierCount: 0,
    });
    expect(report.capabilityFlags.livePriceComparisonReady).toBe(false);
  });

  it("does not return live comparison evidence when the exact source price equals the receipt price", () => {
    const report = buildRuntimeScanResponse({
      receiptLines: [
        {
          id: "line_equal",
          rawName: "חלב",
          itemCode: "7290004131074",
          lineTotal: 6.2,
        },
      ],
      catalogRows: [
        {
          ...baseRow,
          price: 6.2,
          storeName: "שופרסל",
        },
      ],
      enableLivePriceComparison: true,
      receiptStore: { name: "demo", chain: "manual", city: "Ramat Gan" },
      snapshotDate: "2026-06-10",
    });

    expect(report.scanResponse.products).toEqual([]);
    expect(report.unmatchedLines).toEqual([
      expect.objectContaining({
        lineId: "line_equal",
        reason: "matched_source_not_cheaper",
      }),
    ]);
    expect(report.scanResponse.matchDiagnostics).toEqual([
      expect.objectContaining({
        lineId: "line_equal",
        status: "found_not_cheaper",
        reason: "matched_source_not_cheaper",
        selectedPrice: 6.2,
        receiptComparableUnitPrice: 6.2,
      }),
    ]);
  });

  it("compares exact source rows from an older chain snapshot when the repository returned latest rows", () => {
    const report = buildRuntimeScanResponse({
      receiptLines: [
        {
          id: "line_mixed_snapshot",
          rawName: "חלב",
          itemCode: "7290004131074",
          lineTotal: 7.5,
        },
      ],
      catalogRows: [
        {
          ...baseRow,
          price: 5.9,
          snapshotDate: "2026-06-09",
          storeName: "שופרסל",
        },
      ],
      enableLivePriceComparison: true,
      receiptStore: { name: "demo", chain: "manual", city: "Ramat Gan" },
      snapshotDate: "2026-06-10",
    });

    expect(report.scanResponse.products).toHaveLength(1);
    expect(report.scanResponse.products[0]).toMatchObject({
      barcode: "7290004131074",
      pricePaid: 7.5,
      priceFair: 5.9,
      diff: 1.6,
      matchType: "barcode",
    });
    expect(report.unmatchedLines).toEqual([]);
    expect(report.scanResponse.matchDiagnostics).toEqual([
      expect.objectContaining({
        lineId: "line_mixed_snapshot",
        status: "found_cheaper",
        reason: "found_strictly_cheaper",
        selectedPrice: 5.9,
      }),
    ]);
    expect(report.capabilityFlags.livePriceComparisonReady).toBe(true);
  });

  it("keeps only cheaper rows in live comparison evidence for mixed receipts", () => {
    const report = buildRuntimeScanResponse({
      receiptLines: [
        {
          id: "line_cereal",
          rawName: "דגני בוקר קוקו פבלס 311 גרם",
          itemCode: "884912129512",
          lineTotal: 21.6,
        },
        {
          id: "line_toothpaste",
          rawName: "משחת שיניים קולגייט",
          itemCode: "7290119373048",
          lineTotal: 10.7,
        },
      ],
      catalogRows: [
        {
          ...baseRow,
          sourceProductId: "sp_rami_cereal",
          sourceItemCode: "884912129512",
          sourceItemName: "דגני בוקר קוקו פבלס 311 גרם",
          barcodeKind: "global_upca",
          canonicalProductId: "cp_cereal",
          canonicalName: "דגני בוקר קוקו פבלס 311 גרם",
          normalizedCanonicalName: "דגני בוקר קוקו פבלס 311 גרם",
          chainName: "rami_levy",
          chainHebrewName: "רמי לוי",
          price: 21.9,
          storeName: "רמי לוי",
        },
        {
          ...baseRow,
          sourceProductId: "sp_rami_toothpaste",
          sourceItemCode: "7290119373048",
          sourceItemName: "משחת שיניים קולגייט",
          canonicalProductId: "cp_toothpaste",
          canonicalName: "משחת שיניים קולגייט",
          normalizedCanonicalName: "משחת שיניים קולגייט",
          chainName: "rami_levy",
          chainHebrewName: "רמי לוי",
          price: 9.7,
          storeName: "רמי לוי",
        },
      ],
      enableLivePriceComparison: true,
      receiptStore: { name: "demo", chain: "manual", city: "Ramat Gan" },
      snapshotDate: "2026-06-10",
    });

    expect(report.scanResponse.products).toHaveLength(1);
    expect(report.scanResponse.products[0]).toMatchObject({
      name: "משחת שיניים קולגייט",
      barcode: "7290119373048",
      pricePaid: 10.7,
      priceFair: 9.7,
      diff: 1,
    });
    expect(report.unmatchedLines).toEqual([
      {
        lineId: "line_cereal",
        rawName: "דגני בוקר קוקו פבלס 311 גרם",
        itemCode: "884912129512",
        lineTotal: 21.6,
        reason: "matched_source_not_cheaper",
      },
    ]);
    expect(report.scanResponse.summary).toMatchObject({
      paidTotal: 10.7,
      receiptPaidTotal: 32.3,
      matchedPaidTotal: 10.7,
      unmatchedPaidTotal: 21.6,
      fairTotal: 9.7,
      frayerTax: 1,
      matchedCount: 1,
      unmatchedCount: 1,
      outlierCount: 1,
    });
  });

  it("compares multi-quantity receipt rows by unit price and totals savings by quantity", () => {
    const report = buildRuntimeScanResponse({
      receiptLines: [
        {
          id: "line_cookies",
          rawName: "עוגיות שוקולד ציפ",
          itemCode: "8410376037883",
          lineTotal: 37.2,
          quantity: 3,
          unitPrice: 12.4,
        },
      ],
      catalogRows: [
        {
          ...baseRow,
          sourceProductId: "sp_rami_cookies",
          sourceItemCode: "8410376037883",
          sourceItemName: "עוגיות שוקולד ציפס ל",
          barcodeKind: "global_ean13",
          canonicalProductId: "cp_cookies",
          canonicalName: "עוגיות שוקולד ציפס ל",
          normalizedCanonicalName: "עוגיות שוקולד ציפס ל",
          chainName: "rami_levy",
          chainHebrewName: "רמי לוי",
          price: 11.9,
          storeName: "רמי לוי",
        },
      ],
      enableLivePriceComparison: true,
      receiptStore: { name: "demo", chain: "manual", city: "Ramat Gan" },
      snapshotDate: "2026-06-10",
    });

    expect(report.scanResponse.products).toHaveLength(1);
    expect(report.scanResponse.products[0]).toMatchObject({
      barcode: "8410376037883",
      pricePaid: 37.2,
      priceFair: 35.7,
      diff: 1.5,
      receiptQuantity: 3,
      receiptUnitPrice: 12.4,
      fairUnitPrice: 11.9,
    });
    expect(report.scanResponse.summary).toMatchObject({
      paidTotal: 37.2,
      fairTotal: 35.7,
      frayerTax: 1.5,
      frayerTaxPct: 4.03,
    });
  });

  it("fails closed when receipt multiplier evidence is explicitly blocked", () => {
    const report = buildRuntimeScanResponse({
      receiptLines: [
        {
          id: "line_cookies",
          rawName: "עוגיות שוקולד ציפ",
          itemCode: "8410376037883",
          lineTotal: 37.2,
          quantity: null,
          unitPrice: null,
          priceComparisonBasis: "blocked_multiplier",
        },
      ],
      catalogRows: [
        {
          ...baseRow,
          sourceProductId: "sp_rami_cookies",
          sourceItemCode: "8410376037883",
          sourceItemName: "עוגיות שוקולד ציפס ל",
          barcodeKind: "global_ean13",
          canonicalProductId: "cp_cookies",
          canonicalName: "עוגיות שוקולד ציפס ל",
          normalizedCanonicalName: "עוגיות שוקולד ציפס ל",
          chainName: "rami_levy",
          chainHebrewName: "רמי לוי",
          price: 11.9,
          storeName: "רמי לוי",
        },
      ],
      enableLivePriceComparison: true,
      receiptStore: { name: "demo", chain: "manual", city: "Ramat Gan" },
      snapshotDate: "2026-06-10",
    });

    expect(report.scanResponse.products).toEqual([]);
    expect(report.unmatchedLines).toEqual([
      {
        lineId: "line_cookies",
        rawName: "עוגיות שוקולד ציפ",
        itemCode: "8410376037883",
        lineTotal: 37.2,
        priceComparisonBasis: "blocked_multiplier",
        reason: "ambiguous_receipt_unit_price",
      },
    ]);
    expect(report.scanResponse.unmatchedProducts).toEqual([
      expect.objectContaining({
        barcode: "8410376037883",
        priceComparisonBasis: "blocked_multiplier",
        pricePaid: 37.2,
        receiptLineTotal: 37.2,
        reason: "ambiguous_receipt_unit_price",
      }),
    ]);
    expect(report.scanResponse.summary).toMatchObject({
      paidTotal: 0,
      receiptPaidTotal: 37.2,
      matchedPaidTotal: 0,
      unmatchedPaidTotal: 37.2,
      fairTotal: 0,
      frayerTax: 0,
      matchedCount: 0,
      unmatchedCount: 1,
    });
    expect(report.capabilityFlags.livePriceComparisonReady).toBe(false);
  });

  it("preserves unit-price evidence on unmatched receipt rows", () => {
    const report = buildRuntimeScanResponse({
      receiptLines: [
        {
          id: "line_gluten_free",
          rawName: "גולון ללא גלוטן ש",
          itemCode: "8410376061772",
          lineTotal: 41.8,
          quantity: 2,
          unitPrice: 20.9,
        },
      ],
      catalogRows: [],
      enableLivePriceComparison: true,
      receiptStore: { name: "demo", chain: "manual", city: "Ramat Gan" },
      snapshotDate: "2026-06-10",
    });

    expect(report.unmatchedLines).toEqual([
      expect.objectContaining({
        lineId: "line_gluten_free",
        itemCode: "8410376061772",
        lineTotal: 41.8,
        quantity: 2,
        unitPrice: 20.9,
        reason: "no_seed_source_match",
      }),
    ]);
    expect(report.scanResponse.unmatchedProducts).toEqual([
      expect.objectContaining({
        id: "line_gluten_free",
        barcode: "8410376061772",
        pricePaid: 41.8,
        receiptLineTotal: 41.8,
        receiptQuantity: 2,
        receiptUnitPrice: 20.9,
        reason: "no_seed_source_match",
      }),
    ]);
  });

  it("does not return OCR benchmark blockers after exact-code OCR feed is accepted", () => {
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
      ],
      enableLivePriceComparison: true,
      ocrExactCodeRuntimeFeedAccepted: true,
      receiptStore: { name: "demo", chain: "manual", city: "Ramat Gan" },
      snapshotDate: "2026-06-10",
    });

    expect(report.blockerCodes).not.toContain("ocr_provider_blocked_until_benchmark");
    expect(report.blockerCodes).toEqual(
      expect.arrayContaining([
        "active_alias_matching_unavailable_no_unambiguous_active_aliases",
        "fuzzy_matching_blocked_until_false_positive_evaluator",
        "live_price_comparison_first_subset_only_no_live_proof",
      ]),
    );
  });

  it("leaves exact source matches unmatched when live comparison is enabled but price is missing", () => {
    const report = buildRuntimeScanResponse({
      receiptLines: [
        {
          id: "line_1",
          rawName: "חלב",
          itemCode: "7290004131074",
          lineTotal: 7.5,
        },
      ],
      catalogRows: [baseRow],
      enableLivePriceComparison: true,
      receiptStore: { name: "demo", chain: "manual", city: "Ramat Gan" },
      snapshotDate: "2026-06-10",
    });

    expect(report.scanResponse.products).toEqual([]);
    expect(report.unmatchedLines).toEqual([
      {
        lineId: "line_1",
        rawName: "חלב",
        itemCode: "7290004131074",
        lineTotal: 7.5,
        reason: "matched_source_price_missing",
      },
    ]);
    expect(report.scanResponse.summary).toMatchObject({
      paidTotal: 0,
      receiptPaidTotal: 7.5,
      matchedPaidTotal: 0,
      unmatchedPaidTotal: 7.5,
      fairTotal: 0,
      frayerTax: 0,
      matchedCount: 0,
      unmatchedCount: 1,
    });
    expect(report.capabilityFlags.livePriceComparisonReady).toBe(false);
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
