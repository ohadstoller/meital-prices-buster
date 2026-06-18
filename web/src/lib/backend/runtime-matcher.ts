import { classifySourceCode } from "@/lib/product-identity/classify-source-code";
import { normalizeProductName } from "@/lib/product-identity/normalize-product-name";
import type { MatchedProduct, ScanResponse, Store } from "@/types/api";

export interface ReceiptLineInput {
  id: string;
  rawName: string;
  itemCode: string | null;
  lineTotal: number;
  quantity?: number | null;
  unit?: string | null;
  unitPrice?: number | null;
}

export interface RuntimeCatalogRow {
  sourceProductId: string;
  sourceItemCode: string;
  sourceItemName: string;
  normalizedSourceName: string;
  barcodeKind: string;
  canonicalProductId: string;
  canonicalName: string;
  normalizedCanonicalName: string;
  chainCode: string | null;
  chainName: string;
  chainHebrewName: string | null;
  storeName: string | null;
  storeCity: string | null;
  snapshotDate: string | null;
  price: number | null;
  unitPrice: number | null;
  priceUpdateDate: string | null;
}

export interface RuntimeMatcherInput {
  receiptLines: ReceiptLineInput[];
  catalogRows: RuntimeCatalogRow[];
  receiptStore: Store;
  snapshotDate: string;
  enableLivePriceComparison?: boolean;
  ocrExactCodeRuntimeFeedAccepted?: boolean;
}

export interface RuntimeMatcherResult {
  scanResponse: ScanResponse;
  unmatchedLines: RuntimeUnmatchedLine[];
  capabilityFlags: RuntimeCapabilityFlags;
  blockerCodes: string[];
}

export interface RuntimeCapabilityFlags {
  dbSeedRead: boolean;
  sourceCodeExactMatchingEnabled: boolean;
  activeAliasMatchingEnabled: false;
  fuzzyMatchingEnabled: false;
  ocrProviderConfigured: boolean;
  ocrProviderExecutionAllowed: boolean;
  storePricesAvailable: boolean;
  livePriceComparisonReady: boolean;
}

export interface RuntimeUnmatchedLine {
  lineId: string;
  rawName: string;
  itemCode: string | null;
  lineTotal: number;
  reason:
    | "missing_code"
    | "invalid_source_code"
    | "ambiguous_source_code"
    | "no_seed_source_match"
    | "matched_source_price_missing"
    | "matched_source_not_cheaper";
}

interface CatalogGroup {
  canonicalProductId: string;
  canonicalName: string;
  barcode: string | null;
  rows: RuntimeCatalogRow[];
}

const ZERO_FLAGS: RuntimeCapabilityFlags = {
  dbSeedRead: false,
  sourceCodeExactMatchingEnabled: false,
  activeAliasMatchingEnabled: false,
  fuzzyMatchingEnabled: false,
  ocrProviderConfigured: false,
  ocrProviderExecutionAllowed: false,
  storePricesAvailable: false,
  livePriceComparisonReady: false,
};
const RUNTIME_SOURCE_CODE = /^[0-9]{7,14}$/;

export function buildRuntimeScanResponse(
  input: RuntimeMatcherInput,
): RuntimeMatcherResult {
  const exactSourceIndex = buildExactSourceCodeIndex(input.catalogRows);
  const sourceCodeExactMatchingEnabled = hasExactSourceCodeMatches(exactSourceIndex);
  const products: MatchedProduct[] = [];
  const unmatchedLines: RuntimeUnmatchedLine[] = [];
  const storePricesAvailable = input.catalogRows.some((row) => row.price !== null);
  const priceComparisonRequested = input.enableLivePriceComparison === true;
  const canUseLivePriceComparison =
    priceComparisonRequested && sourceCodeExactMatchingEnabled && storePricesAvailable;

  for (const line of input.receiptLines) {
    const sourceCode = normalizeSourceCode(line.itemCode);

    if (!sourceCode) {
      unmatchedLines.push({
        lineId: line.id,
        rawName: line.rawName,
        itemCode: line.itemCode,
        lineTotal: line.lineTotal,
        reason: hasProvidedSourceCode(line.itemCode)
          ? "invalid_source_code"
          : "missing_code",
      });
      continue;
    }

    const group = exactSourceIndex.get(sourceCode);

    if (!group) {
      unmatchedLines.push({
        lineId: line.id,
        rawName: line.rawName,
        itemCode: line.itemCode,
        lineTotal: line.lineTotal,
        reason: "no_seed_source_match",
      });
      continue;
    }

    if (group === "ambiguous") {
      unmatchedLines.push({
        lineId: line.id,
        rawName: line.rawName,
        itemCode: line.itemCode,
        lineTotal: line.lineTotal,
        reason: "ambiguous_source_code",
      });
      continue;
    }

    if (priceComparisonRequested && !hasPricedCatalogRow(group.rows)) {
      unmatchedLines.push({
        lineId: line.id,
        rawName: line.rawName,
        itemCode: line.itemCode,
        lineTotal: line.lineTotal,
        reason: "matched_source_price_missing",
      });
      continue;
    }

    const selectedRow = chooseBestCatalogRow(group.rows, canUseLivePriceComparison);

    if (
      canUseLivePriceComparison &&
      selectedRow.price !== null &&
      !isStrictlyCheaper(selectedRow.price, line.lineTotal)
    ) {
      unmatchedLines.push({
        lineId: line.id,
        rawName: line.rawName,
        itemCode: line.itemCode,
        lineTotal: line.lineTotal,
        reason: "matched_source_not_cheaper",
      });
      continue;
    }

    products.push(
      toMatchedProduct(
        line,
        group,
        products.length,
        canUseLivePriceComparison,
        selectedRow,
      ),
    );
  }

  const livePriceComparisonReady = canUseLivePriceComparison && products.length > 0;
  const summary = buildSummary(products, unmatchedLines);

  return {
    scanResponse: {
      sessionId: "pending",
      snapshotDate: input.snapshotDate,
      store: input.receiptStore,
      summary,
      products,
      unmatchedProducts: unmatchedLines.map((line) => ({
        id: line.lineId,
        name: line.rawName,
        barcode: line.itemCode,
        pricePaid: line.lineTotal,
        reason: line.reason,
      })),
      capabilityFlags: {
        dbSeedRead: input.catalogRows.length > 0,
        sourceCodeExactMatchingEnabled,
        activeAliasMatchingEnabled: false,
        fuzzyMatchingEnabled: false,
        ocrProviderConfigured: false,
        ocrProviderExecutionAllowed: false,
        storePricesAvailable,
        livePriceComparisonReady,
      },
    },
    unmatchedLines,
    capabilityFlags: {
      ...ZERO_FLAGS,
      dbSeedRead: input.catalogRows.length > 0,
      sourceCodeExactMatchingEnabled,
      storePricesAvailable,
      livePriceComparisonReady,
    },
    blockerCodes: [
      "active_alias_matching_blocked",
      "fuzzy_matching_blocked_until_false_positive_evaluator",
      ...(input.ocrExactCodeRuntimeFeedAccepted
        ? []
        : ["ocr_provider_blocked_until_benchmark"]),
      ...(livePriceComparisonReady
        ? ["live_price_comparison_first_subset_only_no_live_proof"]
        : ["price_comparison_evaluator_gate_blocked"]),
      ...(sourceCodeExactMatchingEnabled
        ? []
        : ["source_code_exact_matching_unavailable"]),
      ...(storePricesAvailable ? [] : ["store_prices_missing_price_comparison_blocked"]),
    ],
  };
}

function buildExactSourceCodeIndex(catalogRows: RuntimeCatalogRow[]) {
  const grouped = new Map<string, CatalogGroup | "ambiguous">();
  const rowsBySourceCode = new Map<string, RuntimeCatalogRow[]>();

  for (const row of catalogRows) {
    const sourceCode = normalizeSourceCode(row.sourceItemCode);
    if (!sourceCode) continue;
    const rows = rowsBySourceCode.get(sourceCode) ?? [];
    rows.push(row);
    rowsBySourceCode.set(sourceCode, rows);
  }

  for (const [sourceCode, rows] of rowsBySourceCode) {
    const canonicalIds = new Set(rows.map((row) => row.canonicalProductId));
    if (canonicalIds.size !== 1) {
      grouped.set(sourceCode, "ambiguous");
      continue;
    }

    grouped.set(sourceCode, {
      canonicalProductId: rows[0].canonicalProductId,
      canonicalName: rows[0].canonicalName,
      barcode:
        classifySourceCode(sourceCode).isGlobalBarcode &&
        rows.every((row) => isGlobalCatalogBarcodeKind(row.barcodeKind))
          ? sourceCode
          : null,
      rows,
    });
  }

  return grouped;
}

function isGlobalCatalogBarcodeKind(value: string): boolean {
  return value === "global_ean13" || value === "global_upca";
}

function hasExactSourceCodeMatches(
  index: Map<string, CatalogGroup | "ambiguous">,
): boolean {
  for (const group of index.values()) {
    if (group !== "ambiguous") return true;
  }
  return false;
}

function hasPricedCatalogRow(rows: RuntimeCatalogRow[]) {
  return rows.some((row) => row.price !== null);
}

function toMatchedProduct(
  line: ReceiptLineInput,
  group: CatalogGroup,
  index: number,
  livePriceComparisonReady: boolean,
  selectedRow?: RuntimeCatalogRow,
): MatchedProduct {
  const best = selectedRow ?? chooseBestCatalogRow(group.rows, livePriceComparisonReady);
  const fairPrice =
    livePriceComparisonReady && best.price !== null ? best.price : line.lineTotal;
  const diff = roundMoney(Math.max(0, line.lineTotal - fairPrice));

  return {
    id: `mvp_${index + 1}_${group.canonicalProductId}`,
    name: group.canonicalName,
    barcode: group.barcode,
    pricePaid: roundMoney(line.lineTotal),
    priceFair: roundMoney(fairPrice),
    diff,
    cheapestChain: best.chainHebrewName ?? best.chainName,
    cheapestStore: best.storeName ?? best.chainHebrewName ?? best.chainName,
    cheapestCity: best.storeCity ?? "",
    matchType: group.barcode ? "barcode" : "source_code",
    hasInsight: false,
  };
}

function chooseBestCatalogRow(
  rows: RuntimeCatalogRow[],
  livePriceComparisonReady: boolean,
): RuntimeCatalogRow {
  return [...rows].sort((left, right) => {
    if (livePriceComparisonReady) {
      if (left.price !== null && right.price !== null) return left.price - right.price;
      if (left.price !== null) return -1;
      if (right.price !== null) return 1;
    }
    return (left.chainHebrewName ?? left.chainName).localeCompare(
      right.chainHebrewName ?? right.chainName,
      "he",
    ) || left.sourceProductId.localeCompare(right.sourceProductId);
  })[0];
}

function isStrictlyCheaper(candidatePrice: number, receiptLineTotal: number): boolean {
  return roundMoney(candidatePrice) < roundMoney(receiptLineTotal);
}

function buildSummary(
  products: MatchedProduct[],
  unmatchedLines: RuntimeUnmatchedLine[],
) {
  const paidTotal = roundMoney(products.reduce((sum, product) => sum + product.pricePaid, 0));
  const fairTotal = roundMoney(products.reduce((sum, product) => sum + product.priceFair, 0));
  const frayerTax = roundMoney(Math.max(0, paidTotal - fairTotal));
  const frayerTaxPct = paidTotal > 0 ? roundMoney((frayerTax / paidTotal) * 100) : 0;
  const unmatchedPaidTotal = roundMoney(
    unmatchedLines.reduce((sum, line) => sum + line.lineTotal, 0),
  );
  const receiptPaidTotal = roundMoney(paidTotal + unmatchedPaidTotal);

  return {
    paidTotal,
    receiptPaidTotal,
    matchedPaidTotal: paidTotal,
    unmatchedPaidTotal,
    fairTotal,
    frayerTax,
    frayerTaxPct,
    itemCount: products.length,
    matchedCount: products.length,
    receiptLineCount: products.length + unmatchedLines.length,
    unmatchedCount: unmatchedLines.length,
    outlierCount: products.filter((product) => product.diff > 0).length,
    topOutliers: [...products]
      .filter((product) => product.diff > 0)
      .sort((left, right) => right.diff - left.diff)
      .slice(0, 5)
      .map((product) => ({
        id: product.id,
        name: product.name,
        diff: product.diff,
      })),
    annualProjection: roundMoney(frayerTax * 52),
  };
}

function normalizeSourceCode(value: string | null | undefined): string | null {
  const classified = classifySourceCode(value);
  const normalized = classified.normalizedCode;
  if (!normalized) return null;
  if (!RUNTIME_SOURCE_CODE.test(normalized)) return null;
  if (classified.barcodeKind === "invalid") return null;
  return normalized;
}

function hasProvidedSourceCode(value: string | null | undefined): boolean {
  return Boolean(value?.trim());
}

export function buildManualSeedDemoReceiptLines(): ReceiptLineInput[] {
  return [
    demoLine("demo_milk_3pct", "חלב תנובה 3% 1 ליטר", "7290004131074", 6.9),
    demoLine("demo_cottage_tara", "קוטג טרה 5% 250 גרם", "7290002868996", 7.5),
    demoLine("demo_butter_tnuva", "חמאה תנובה 200 גרם", "7290116932033", 8.9),
    demoLine("demo_spaghetti_osem", "ספגטי אסם 500 גרם", "7290000060880", 6.9),
    demoLine("demo_bamba_osem", "במבה אסם 80 גרם", "7290000066318", 4.9),
  ];
}

function demoLine(
  id: string,
  rawName: string,
  itemCode: string,
  lineTotal: number,
): ReceiptLineInput {
  return {
    id,
    rawName,
    itemCode,
    lineTotal,
    quantity: 1,
    unit: "unit",
    unitPrice: lineTotal,
  };
}

export function normalizeReceiptLineName(value: string): string {
  return normalizeProductName(value);
}

function roundMoney(value: number) {
  return Math.round(value * 100) / 100;
}
