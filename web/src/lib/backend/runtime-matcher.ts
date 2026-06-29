import {
  classifySourceCode,
  equivalentGlobalSourceCodeVariants,
} from "@/lib/product-identity/classify-source-code";
import {
  buildCanonicalIdentityIndex,
  matchCanonicalIdentity,
  type CanonicalIdentityCatalogRow,
} from "@/lib/product-identity/canonical-identity-index";
import { normalizeProductName } from "@/lib/product-identity/normalize-product-name";
import { isCompositeOrOptionReceiptName } from "@/lib/product-identity/receipt-line-quality";
import {
  selectRuntimeCatalogCandidate,
  type RuntimeCandidateCatalogRow,
} from "@/lib/product-identity/runtime-candidate-scorer";
import {
  matchInsightForProduct,
  type InsightMatchProduct,
  type RuntimeInsightRow,
} from "@/lib/product-insights/insight-matcher";
import type {
  ComparisonScope,
  MatchDiagnostic,
  MatchedProduct,
  ScanResponse,
  Store,
} from "@/types/api";

export interface ReceiptLineInput {
  id: string;
  rawName: string;
  rawNameSource?: "inline" | "adjacent" | "columnar" | "fallback" | "manual";
  itemCode: string | null;
  lineTotal: number;
  quantity?: number | null;
  unit?: string | null;
  unitPrice?: number | null;
  priceComparisonBasis?:
    | "line_total"
    | "unit_price"
    | "blocked_multiplier"
    | "blocked_columnar_price";
}

export interface RuntimeCatalogRow {
  sourceProductId: string;
  sourceItemCode: string;
  chainShortCodes?: string[] | null;
  chainShortCodeChainKey?: string | null;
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
  storeRef?: string | null;
  storeCity: string | null;
  snapshotDate: string | null;
  price: number | null;
  unitPrice: number | null;
  priceUpdateDate: string | null;
  brand?: string | null;
  manufacturerName?: string | null;
  category?: string | null;
  quantityValue?: number | null;
  quantityUnit?: string | null;
  unitOfMeasure?: string | null;
  packCount?: number | null;
  customerFacingCheaperEligible?: boolean | null;
  effectivePriceSource?: string | null;
  promoStatus?: string | null;
  safePromoMinQty?: number | null;
}

export interface RuntimeActiveAliasRow extends RuntimeCatalogRow {
  aliasId: string;
  aliasName: string;
  normalizedAlias: string;
  aliasType: string;
  aliasCreationMethod: string;
  aliasConfidence: number;
}

export interface RuntimeMatcherInput {
  receiptLines: ReceiptLineInput[];
  catalogRows: RuntimeCatalogRow[];
  activeAliasRows?: RuntimeActiveAliasRow[];
  receiptStore: Store;
  snapshotDate: string;
  enableLivePriceComparison?: boolean;
  enableRuntimeCandidateMatching?: boolean;
  runtimeCandidateGuardrailAccepted?: boolean;
  enableChainShortCodeMatching?: boolean;
  enableCanonicalIdentityDiagnosticLookup?: boolean;
  canonicalIdentityDiagnosticAccepted?: boolean;
  ocrExactCodeRuntimeFeedAccepted?: boolean;
  insightRows?: RuntimeInsightRow[];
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
  activeAliasMatchingEnabled: boolean;
  broadFuzzyMatchingEnabled: boolean;
  canonicalIdentityDiagnosticLookupEnabled: boolean;
  fuzzyMatchingEnabled: boolean;
  guardedRuntimeCandidateMatchingEnabled: boolean;
  chainShortCodeMatchingEnabled: boolean;
  matchingMode: "exact_and_alias_only" | "guarded_runtime_candidates";
  runtimeCandidateMatchingEnabled: boolean;
  ocrProviderConfigured: boolean;
  ocrProviderExecutionAllowed: boolean;
  storePricesAvailable: boolean;
  livePriceComparisonReady: boolean;
  comparisonScope: ComparisonScope;
}

export interface RuntimeUnmatchedLine {
  lineId: string;
  rawName: string;
  rawNameSource?: ReceiptLineInput["rawNameSource"];
  itemCode: string | null;
  lineTotal: number;
  priceComparisonBasis?: ReceiptLineInput["priceComparisonBasis"];
  quantity?: number | null;
  reason:
    | "missing_code"
    | "invalid_source_code"
    | "ambiguous_source_code"
    | "ambiguous_active_alias"
    | "no_seed_source_match"
    | "composite_or_option_receipt_line"
    | "matched_source_price_missing"
    | "matched_source_stale_or_no_comparable_price"
    | "matched_source_not_cheaper"
    | "matched_alias_price_missing"
    | "matched_alias_stale_or_no_comparable_price"
    | "matched_alias_not_cheaper"
    | "ambiguous_runtime_candidate"
    | "matched_runtime_candidate_price_missing"
    | "matched_runtime_candidate_stale_or_no_comparable_price"
    | "matched_runtime_candidate_not_cheaper"
    | "matched_identity_index_diagnostic_only"
    | "ambiguous_receipt_unit_price";
  unit?: string | null;
  unitPrice?: number | null;
}

interface CatalogGroup {
  canonicalProductId: string;
  canonicalName: string;
  barcode: string | null;
  matchKind:
    | "source_code"
    | "active_alias"
    | "runtime_candidate"
    | "chain_short_code";
  rows: RuntimeCatalogRow[];
}

const ZERO_FLAGS: RuntimeCapabilityFlags = {
  dbSeedRead: false,
  sourceCodeExactMatchingEnabled: false,
  activeAliasMatchingEnabled: false,
  broadFuzzyMatchingEnabled: false,
  canonicalIdentityDiagnosticLookupEnabled: false,
  fuzzyMatchingEnabled: false,
  guardedRuntimeCandidateMatchingEnabled: false,
  chainShortCodeMatchingEnabled: false,
  matchingMode: "exact_and_alias_only",
  runtimeCandidateMatchingEnabled: false,
  ocrProviderConfigured: false,
  ocrProviderExecutionAllowed: false,
  storePricesAvailable: false,
  livePriceComparisonReady: false,
  comparisonScope: {
    mode: "approved_evidence_store_set",
    chainCount: 0,
    storeCount: 0,
    includesBroaderProofStores: false,
    releaseStatus: "diagnostic_until_live_smoke",
  },
};
const RUNTIME_SOURCE_CODE = /^[0-9]{4,14}$/;

export function buildRuntimeScanResponse(
  input: RuntimeMatcherInput,
): RuntimeMatcherResult {
  const activeAliasRows = input.activeAliasRows ?? [];
  const insightRows = input.insightRows ?? [];
  const exactSourceIndex = buildExactSourceCodeIndex(input.catalogRows);
  const chainShortCodeIndex = buildChainShortCodeIndex(input.catalogRows);
  const activeAliasIndex = buildActiveAliasIndex(activeAliasRows);
  const sourceCodeExactMatchingEnabled = hasExactSourceCodeMatches(exactSourceIndex);
  const chainShortCodeMatchingEnabled =
    input.enableChainShortCodeMatching !== false &&
    hasExactSourceCodeMatches(chainShortCodeIndex);
  const activeAliasMatchingEnabled = hasExactSourceCodeMatches(activeAliasIndex);
  const runtimeCandidateMatchingEnabled =
    input.enableRuntimeCandidateMatching === true &&
    input.runtimeCandidateGuardrailAccepted === true;
  const canonicalIdentityDiagnosticLookupEnabled =
    input.enableCanonicalIdentityDiagnosticLookup === true &&
    input.canonicalIdentityDiagnosticAccepted === true;
  const canonicalIdentityIndex = canonicalIdentityDiagnosticLookupEnabled
    ? buildCanonicalIdentityIndex(input.catalogRows.map(toCanonicalIdentityCatalogRow))
    : null;
  const matchingMode = runtimeCandidateMatchingEnabled
    ? "guarded_runtime_candidates"
    : "exact_and_alias_only";
  const products: MatchedProduct[] = [];
  const unmatchedLines: RuntimeUnmatchedLine[] = [];
  const matchDiagnostics: MatchDiagnostic[] = [];
  const receiptChainKey = classifySupportedChain(
    input.receiptStore.chain,
    input.receiptStore.name,
  );
  const customerFacingPriceRows = [...input.catalogRows, ...activeAliasRows].filter(
    isCustomerFacingCheaperEligibleRow,
  );
  const storePricesAvailable = customerFacingPriceRows.some(
    (row) => row.price !== null,
  );
  const currentStorePricesAvailable = customerFacingPriceRows.some(
    isComparablePricedCatalogRow,
  );
  const comparisonScope = buildComparisonScope(customerFacingPriceRows);
  const priceComparisonRequested = input.enableLivePriceComparison === true;
  const canUseLivePriceComparison =
    priceComparisonRequested &&
    (
      sourceCodeExactMatchingEnabled ||
      activeAliasMatchingEnabled ||
      chainShortCodeMatchingEnabled ||
      runtimeCandidateMatchingEnabled
    ) &&
    currentStorePricesAvailable;

  for (const line of input.receiptLines) {
    const sourceCodeClassification = classifySourceCode(line.itemCode);
    const sourceCode = normalizeSourceCode(line.itemCode);
    const sourceCodeVariants = normalizeSourceCodeVariants(line.itemCode);
    if (hasBlockingInvalidBarcodeCode(line.itemCode)) {
      pushUnmatchedLine(unmatchedLines, line, "invalid_source_code");
      pushMatchDiagnostic(matchDiagnostics, line, "no_safe_match", "invalid_source_code");
      continue;
    }

    if (sourceCode) {
      const group = findExactSourceCodeGroup(exactSourceIndex, sourceCodeVariants);

      if (sourceCodeClassification.barcodeKind === "chain_private") {
        const compatibleGroup = choosePrivateSourceCodeGroup(
          group,
          receiptChainKey,
        );

        if (compatibleGroup === "ambiguous") {
          pushUnmatchedLine(unmatchedLines, line, "ambiguous_source_code");
          pushMatchDiagnostic(
            matchDiagnostics,
            line,
            "ambiguous_conflict",
            "ambiguous_source_code",
            {
              matchKind: "source_code",
            },
          );
          continue;
        }

        if (compatibleGroup) {
          matchGroupOrPushUnmatched(
            line,
            compatibleGroup,
            products,
            unmatchedLines,
            matchDiagnostics,
            priceComparisonRequested,
            canUseLivePriceComparison,
            input.snapshotDate,
            insightRows,
          );
          continue;
        }

        const chainShortCodeGroup = chooseChainShortCodeGroup(
          chainShortCodeIndex,
          line,
          receiptChainKey,
          chainShortCodeMatchingEnabled,
        );

        if (chainShortCodeGroup === "ambiguous") {
          pushUnmatchedLine(unmatchedLines, line, "ambiguous_runtime_candidate");
          pushMatchDiagnostic(
            matchDiagnostics,
            line,
            "ambiguous_conflict",
            "ambiguous_runtime_candidate",
            {
              matchKind: "chain_short_code",
            },
          );
          continue;
        }

        if (chainShortCodeGroup) {
          matchGroupOrPushUnmatched(
            line,
            chainShortCodeGroup,
            products,
            unmatchedLines,
            matchDiagnostics,
            priceComparisonRequested,
            canUseLivePriceComparison,
            input.snapshotDate,
            insightRows,
          );
          continue;
        }
      } else if (group === "ambiguous") {
        pushUnmatchedLine(unmatchedLines, line, "ambiguous_source_code");
        pushMatchDiagnostic(matchDiagnostics, line, "ambiguous_conflict", "ambiguous_source_code", {
          matchKind: "source_code",
        });
        continue;
      } else if (group) {
        matchGroupOrPushUnmatched(
          line,
          group,
          products,
          unmatchedLines,
          matchDiagnostics,
          priceComparisonRequested,
          canUseLivePriceComparison,
          input.snapshotDate,
          insightRows,
        );
        continue;
      }
    }

    if (isCompositeOrOptionReceiptName(line.rawName)) {
      pushUnmatchedLine(unmatchedLines, line, "composite_or_option_receipt_line");
      pushMatchDiagnostic(
        matchDiagnostics,
        line,
        "no_safe_match",
        "composite_or_option_receipt_line",
      );
      continue;
    }

    const aliasGroup = chooseActiveAliasGroup(
      activeAliasIndex,
      normalizeReceiptLineName(line.rawName),
      sourceCode,
      sourceCodeClassification.barcodeKind,
      receiptChainKey,
    );

    if (aliasGroup === "ambiguous") {
      pushUnmatchedLine(unmatchedLines, line, "ambiguous_active_alias");
      pushMatchDiagnostic(matchDiagnostics, line, "ambiguous_conflict", "ambiguous_active_alias", {
        matchKind: "active_alias",
      });
      continue;
    }

    if (aliasGroup) {
      matchGroupOrPushUnmatched(
        line,
        aliasGroup,
        products,
        unmatchedLines,
        matchDiagnostics,
        priceComparisonRequested,
        canUseLivePriceComparison,
        input.snapshotDate,
        insightRows,
      );
      continue;
    }

    const runtimeCandidateGroup = chooseRuntimeCandidateGroup(
      input.catalogRows,
      line,
      runtimeCandidateMatchingEnabled,
    );

    if (runtimeCandidateGroup === "ambiguous") {
      pushUnmatchedLine(unmatchedLines, line, "ambiguous_runtime_candidate");
      pushMatchDiagnostic(matchDiagnostics, line, "ambiguous_conflict", "ambiguous_runtime_candidate", {
        matchKind: "runtime_candidate",
      });
      continue;
    }

    if (runtimeCandidateGroup) {
      matchGroupOrPushUnmatched(
        line,
        runtimeCandidateGroup,
        products,
        unmatchedLines,
        matchDiagnostics,
        priceComparisonRequested,
        canUseLivePriceComparison,
        input.snapshotDate,
        insightRows,
      );
      continue;
    }

    const identityDiagnosticGroup = chooseCanonicalIdentityDiagnosticGroup(
      input.catalogRows,
      line,
      canonicalIdentityIndex,
    );

    if (identityDiagnosticGroup) {
      pushIdentityDiagnosticOnly(
        line,
        identityDiagnosticGroup,
        unmatchedLines,
        matchDiagnostics,
        input.snapshotDate,
      );
      continue;
    }

    const reason = fallbackUnmatchedReason(line, sourceCode);
    pushUnmatchedLine(unmatchedLines, line, reason);
    pushMatchDiagnostic(matchDiagnostics, line, "no_safe_match", reason);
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
      matchDiagnostics,
      unmatchedProducts: unmatchedLines.map((line) => ({
        id: line.lineId,
        name: line.rawName,
        nameSource: line.rawNameSource,
        barcode: line.itemCode,
        pricePaid: line.lineTotal,
        priceComparisonBasis: receiptPriceComparisonBasisForLine(line),
        ...(hasReceiptLineTotalEvidence(line) ? { receiptLineTotal: line.lineTotal } : {}),
        ...(line.quantity !== null && line.quantity !== undefined
          ? { receiptQuantity: line.quantity }
          : {}),
        ...(line.unitPrice !== null && line.unitPrice !== undefined
          ? { receiptUnitPrice: line.unitPrice }
          : {}),
        reason: line.reason,
      })),
      capabilityFlags: {
        dbSeedRead: input.catalogRows.length > 0 || activeAliasRows.length > 0,
        sourceCodeExactMatchingEnabled,
        activeAliasMatchingEnabled,
        broadFuzzyMatchingEnabled: false,
        canonicalIdentityDiagnosticLookupEnabled,
        fuzzyMatchingEnabled: false,
        guardedRuntimeCandidateMatchingEnabled: runtimeCandidateMatchingEnabled,
        chainShortCodeMatchingEnabled,
        matchingMode,
        runtimeCandidateMatchingEnabled,
        ocrProviderConfigured: false,
        ocrProviderExecutionAllowed: false,
        storePricesAvailable,
        livePriceComparisonReady,
        comparisonScope,
      },
    },
    unmatchedLines,
    capabilityFlags: {
      ...ZERO_FLAGS,
      dbSeedRead: input.catalogRows.length > 0 || activeAliasRows.length > 0,
      sourceCodeExactMatchingEnabled,
      activeAliasMatchingEnabled,
      broadFuzzyMatchingEnabled: false,
      canonicalIdentityDiagnosticLookupEnabled,
      fuzzyMatchingEnabled: false,
      guardedRuntimeCandidateMatchingEnabled: runtimeCandidateMatchingEnabled,
      chainShortCodeMatchingEnabled,
      matchingMode,
      runtimeCandidateMatchingEnabled,
      storePricesAvailable,
      livePriceComparisonReady,
      comparisonScope,
    },
    blockerCodes: [
      ...(activeAliasMatchingEnabled
        ? []
        : ["active_alias_matching_unavailable_no_unambiguous_active_aliases"]),
      ...(runtimeCandidateMatchingEnabled
        ? []
        : [
            "runtime_candidate_matching_blocked_until_guardrail",
            "fuzzy_matching_blocked_until_false_positive_evaluator",
          ]),
      ...(canonicalIdentityDiagnosticLookupEnabled
        ? ["canonical_identity_diagnostic_lookup_not_customer_facing"]
        : ["canonical_identity_diagnostic_lookup_blocked_until_evaluator"]),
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

function buildComparisonScope(rows: RuntimeCatalogRow[]): ComparisonScope {
  const pricedRows = rows.filter((row) => row.price !== null);
  const chainKeys = new Set<string>();
  const storeKeys = new Set<string>();
  let includesBroaderProofStores = false;

  for (const row of pricedRows) {
    const chainKey = row.chainCode ?? row.chainName;
    if (chainKey) chainKeys.add(chainKey);

    const storeKey = [
      chainKey,
      row.storeRef,
      row.storeName,
      row.storeCity,
    ]
      .filter(Boolean)
      .join(":");
    if (storeKey) storeKeys.add(storeKey);

    const scopeText = `${row.storeRef ?? ""} ${row.storeName ?? ""}`.toLowerCase();
    if (scopeText.includes("broader")) {
      includesBroaderProofStores = true;
    }
  }

  return {
    mode: "approved_evidence_store_set",
    chainCount: chainKeys.size,
    storeCount: storeKeys.size,
    includesBroaderProofStores,
    releaseStatus: "diagnostic_until_live_smoke",
  };
}

function matchGroupOrPushUnmatched(
  line: ReceiptLineInput,
  group: CatalogGroup,
  products: MatchedProduct[],
  unmatchedLines: RuntimeUnmatchedLine[],
  matchDiagnostics: MatchDiagnostic[],
  priceComparisonRequested: boolean,
  canUseLivePriceComparison: boolean,
  snapshotDate: string,
  insightRows: RuntimeInsightRow[],
): void {
  const priceMissingReason =
    group.matchKind === "active_alias"
      ? "matched_alias_price_missing"
      : isRuntimeGuardedMatchKind(group.matchKind)
        ? "matched_runtime_candidate_price_missing"
        : "matched_source_price_missing";
  const staleOrNoComparableReason =
    group.matchKind === "active_alias"
      ? "matched_alias_stale_or_no_comparable_price"
      : isRuntimeGuardedMatchKind(group.matchKind)
        ? "matched_runtime_candidate_stale_or_no_comparable_price"
        : "matched_source_stale_or_no_comparable_price";
  const notCheaperReason =
    group.matchKind === "active_alias"
      ? "matched_alias_not_cheaper"
      : isRuntimeGuardedMatchKind(group.matchKind)
        ? "matched_runtime_candidate_not_cheaper"
        : "matched_source_not_cheaper";
  const receiptPrice = normalizeReceiptPriceEvidence(line);
  const customerFacingRows = group.rows.filter(isCustomerFacingCheaperEligibleRow);
  const selectedLocatedOnlyRow = chooseBestCatalogRow(
    group.rows,
    canUseLivePriceComparison,
    snapshotDate,
    receiptPrice.quantity,
  );
  const customerFacingGroup =
    customerFacingRows.length === group.rows.length
      ? group
      : { ...group, rows: customerFacingRows };

  if (customerFacingRows.length === 0) {
    pushUnmatchedLine(unmatchedLines, line, notCheaperReason);
    pushMatchDiagnostic(matchDiagnostics, line, "found_not_cheaper", notCheaperReason, {
      canonicalProductId: group.canonicalProductId,
      matchKind: group.matchKind,
      receiptComparableUnitPrice: receiptPrice.comparableUnitPrice,
      receiptQuantity: receiptPrice.quantity,
      selectedPrice: selectedLocatedOnlyRow.price,
    });
    return;
  }

  if (priceComparisonRequested && !hasPricedCatalogRow(customerFacingGroup.rows)) {
    pushUnmatchedLine(unmatchedLines, line, priceMissingReason);
    pushMatchDiagnostic(
      matchDiagnostics,
      line,
      "found_stale_or_no_comparable_price",
      priceMissingReason,
      {
        canonicalProductId: group.canonicalProductId,
        matchKind: group.matchKind,
      },
    );
    return;
  }

  if (
    priceComparisonRequested &&
    !hasComparablePricedCatalogRow(customerFacingGroup.rows)
  ) {
    pushUnmatchedLine(unmatchedLines, line, staleOrNoComparableReason);
    pushMatchDiagnostic(
      matchDiagnostics,
      line,
      "found_stale_or_no_comparable_price",
      staleOrNoComparableReason,
      {
        canonicalProductId: group.canonicalProductId,
        matchKind: group.matchKind,
      },
    );
    return;
  }

  if (priceComparisonRequested && receiptPrice.status === "blocked") {
    pushUnmatchedLine(unmatchedLines, line, "ambiguous_receipt_unit_price");
    pushMatchDiagnostic(matchDiagnostics, line, "no_safe_match", "ambiguous_receipt_unit_price", {
      canonicalProductId: group.canonicalProductId,
      matchKind: group.matchKind,
    });
    return;
  }

  const selectedRow = chooseBestCatalogRow(
    customerFacingGroup.rows,
    canUseLivePriceComparison,
    snapshotDate,
    receiptPrice.quantity,
  );

  if (
    canUseLivePriceComparison &&
    selectedRow.price !== null &&
    !isStrictlyCheaper(selectedRow.price, receiptPrice.comparableUnitPrice)
  ) {
    pushUnmatchedLine(unmatchedLines, line, notCheaperReason);
    pushMatchDiagnostic(matchDiagnostics, line, "found_not_cheaper", notCheaperReason, {
      canonicalProductId: group.canonicalProductId,
      matchKind: group.matchKind,
      receiptComparableUnitPrice: receiptPrice.comparableUnitPrice,
      receiptQuantity: receiptPrice.quantity,
      selectedPrice: selectedRow.price,
    });
    return;
  }

  products.push(
    toMatchedProduct(
      line,
      customerFacingGroup,
      products.length,
      canUseLivePriceComparison,
      selectedRow,
      insightRows,
    ),
  );
  pushMatchDiagnostic(
    matchDiagnostics,
    line,
    canUseLivePriceComparison
      ? "found_cheaper"
      : "found_stale_or_no_comparable_price",
    canUseLivePriceComparison
      ? "found_strictly_cheaper"
      : "matched_without_live_price_comparison",
    {
      canonicalProductId: customerFacingGroup.canonicalProductId,
      matchKind: customerFacingGroup.matchKind,
      receiptComparableUnitPrice: receiptPrice.comparableUnitPrice,
      receiptQuantity: receiptPrice.quantity,
      selectedPrice: selectedRow.price,
    },
  );
}

function isCustomerFacingCheaperEligibleRow(row: RuntimeCatalogRow) {
  return row.customerFacingCheaperEligible !== false;
}

function isRuntimeGuardedMatchKind(matchKind: CatalogGroup["matchKind"]) {
  return matchKind === "runtime_candidate" || matchKind === "chain_short_code";
}

function pushUnmatchedLine(
  unmatchedLines: RuntimeUnmatchedLine[],
  line: ReceiptLineInput,
  reason: RuntimeUnmatchedLine["reason"],
): void {
  unmatchedLines.push({
    lineId: line.id,
    rawName: line.rawName,
    itemCode: line.itemCode,
    lineTotal: line.lineTotal,
    ...(line.rawNameSource !== undefined ? { rawNameSource: line.rawNameSource } : {}),
    ...(line.priceComparisonBasis !== undefined
      ? { priceComparisonBasis: line.priceComparisonBasis }
      : {}),
    ...(line.quantity !== null && line.quantity !== undefined
      ? { quantity: line.quantity }
      : {}),
    reason,
    ...(line.unit !== null && line.unit !== undefined ? { unit: line.unit } : {}),
    ...(line.unitPrice !== null && line.unitPrice !== undefined
      ? { unitPrice: line.unitPrice }
      : {}),
  });
}

function hasReceiptLineTotalEvidence(line: RuntimeUnmatchedLine): boolean {
  return Number.isFinite(line.lineTotal) && line.lineTotal > 0;
}

function receiptPriceComparisonBasisForLine(
  line: RuntimeUnmatchedLine,
): NonNullable<ScanResponse["unmatchedProducts"]>[number]["priceComparisonBasis"] {
  return line.priceComparisonBasis ?? "line_total";
}

function buildExactSourceCodeIndex(catalogRows: RuntimeCatalogRow[]) {
  const grouped = new Map<string, CatalogGroup | "ambiguous">();
  const rowsBySourceCode = new Map<string, RuntimeCatalogRow[]>();

  for (const row of catalogRows) {
    for (const sourceCode of normalizeSourceCodeVariants(row.sourceItemCode)) {
      const rows = rowsBySourceCode.get(sourceCode) ?? [];
      rows.push(row);
      rowsBySourceCode.set(sourceCode, rows);
    }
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
      matchKind: "source_code",
      rows,
    });
  }

  return grouped;
}

function buildChainShortCodeIndex(catalogRows: RuntimeCatalogRow[]) {
  const grouped = new Map<string, CatalogGroup | "ambiguous">();
  const rowsByShortCode = new Map<string, RuntimeCatalogRow[]>();

  for (const row of catalogRows) {
    const chainKey = classifyChainShortCodeOrigin(row) ?? classifyCatalogRowChain(row);
    if (!chainKey || !isChainShortCodeMatchingChain(chainKey)) continue;
    if (!isGlobalCatalogBarcodeKind(row.barcodeKind)) continue;
    if (!/^[0-9]{8,14}$/.test(row.sourceItemCode)) continue;

    for (const shortCode of row.chainShortCodes ?? []) {
      const indexKey = chainShortCodeIndexKey(chainKey, shortCode);
      const rows = rowsByShortCode.get(indexKey) ?? [];
      rows.push(row);
      rowsByShortCode.set(indexKey, rows);
    }
  }

  for (const [indexKey, rows] of rowsByShortCode) {
    const canonicalIds = new Set(rows.map((row) => row.canonicalProductId));
    const globalCodes = new Set(rows.map((row) => row.sourceItemCode));
    if (canonicalIds.size !== 1 || globalCodes.size !== 1) {
      grouped.set(indexKey, "ambiguous");
      continue;
    }

    grouped.set(indexKey, {
      canonicalProductId: rows[0].canonicalProductId,
      canonicalName: rows[0].canonicalName,
      barcode: null,
      matchKind: "chain_short_code",
      rows,
    });
  }

  return grouped;
}

function chainShortCodeIndexKey(chainKey: SupportedChainKey, shortCode: string) {
  return `${chainKey}:${shortCode}`;
}

function classifyChainShortCodeOrigin(row: RuntimeCatalogRow): SupportedChainKey | null {
  return row.chainShortCodeChainKey === "shufersal" ||
    row.chainShortCodeChainKey === "rami_levy" ||
    row.chainShortCodeChainKey === "carrefour"
    ? row.chainShortCodeChainKey
    : null;
}

function findExactSourceCodeGroup(
  exactSourceIndex: Map<string, CatalogGroup | "ambiguous">,
  sourceCodeVariants: string[],
): CatalogGroup | "ambiguous" | undefined {
  let selected: CatalogGroup | "ambiguous" | undefined;

  for (const variant of sourceCodeVariants) {
    const group = exactSourceIndex.get(variant);
    if (!group) continue;
    if (!selected) {
      selected = group;
      continue;
    }

    if (selected === "ambiguous" || group === "ambiguous") return "ambiguous";
    if (!sameCatalogGroupIdentity(selected, group)) return "ambiguous";
  }

  return selected;
}

function sameCatalogGroupIdentity(left: CatalogGroup, right: CatalogGroup): boolean {
  return (
    left.canonicalProductId === right.canonicalProductId &&
    rowIdentitySet(left.rows) === rowIdentitySet(right.rows)
  );
}

function rowIdentitySet(rows: RuntimeCatalogRow[]): string {
  return [...new Set(rows.map((row) => row.sourceProductId))].sort().join("|");
}

function buildActiveAliasIndex(activeAliasRows: RuntimeActiveAliasRow[]) {
  const grouped = new Map<string, CatalogGroup | "ambiguous">();
  const rowsByAlias = new Map<string, RuntimeActiveAliasRow[]>();

  for (const row of activeAliasRows) {
    const normalizedAlias = row.normalizedAlias || normalizeProductName(row.aliasName);
    if (!normalizedAlias) continue;
    const rows = rowsByAlias.get(normalizedAlias) ?? [];
    rows.push(row);
    rowsByAlias.set(normalizedAlias, rows);
  }

  for (const [normalizedAlias, rows] of rowsByAlias) {
    const canonicalIds = new Set(rows.map((row) => row.canonicalProductId));
    if (canonicalIds.size !== 1) {
      grouped.set(normalizedAlias, "ambiguous");
      continue;
    }

    grouped.set(normalizedAlias, {
      canonicalProductId: rows[0].canonicalProductId,
      canonicalName: rows[0].canonicalName,
      barcode: null,
      matchKind: "active_alias",
      rows,
    });
  }

  return grouped;
}

type SupportedChainKey =
  | "shufersal"
  | "rami_levy"
  | "carrefour"
  | "osher_ad"
  | "tiv_taam"
  | "yohananof"
  | "mahsani_hashuk"
  | "victory"
  | "zol_vebegadol";

function isChainShortCodeMatchingChain(chainKey: SupportedChainKey): boolean {
  return (
    chainKey === "shufersal" ||
    chainKey === "rami_levy" ||
    chainKey === "carrefour"
  );
}

function choosePrivateSourceCodeGroup(
  group: CatalogGroup | "ambiguous" | undefined,
  receiptChainKey: SupportedChainKey | null,
): CatalogGroup | "ambiguous" | undefined {
  if (!group || !receiptChainKey) return undefined;
  if (group === "ambiguous") return "ambiguous";

  const rows = group.rows.filter(
    (row) => classifyCatalogRowChain(row) === receiptChainKey,
  );
  if (rows.length === 0) return undefined;

  return {
    ...group,
    rows,
  };
}

function classifyCatalogRowChain(row: RuntimeCatalogRow): SupportedChainKey | null {
  return classifySupportedChain(
    row.chainCode,
    row.chainName,
    row.chainHebrewName,
  );
}

function classifySupportedChain(
  ...values: Array<string | null | undefined>
): SupportedChainKey | null {
  const normalized = values
    .filter((value): value is string => typeof value === "string")
    .join(" ")
    .toLowerCase();

  if (
    normalized.includes("7290027600007") ||
    normalized.includes("shufersal") ||
    normalized.includes("שופרסל")
  ) {
    return "shufersal";
  }

  if (
    normalized.includes("7290058140886") ||
    normalized.includes("rami_levy") ||
    normalized.includes("rami levy") ||
    normalized.includes("רמי לוי")
  ) {
    return "rami_levy";
  }

  if (
    normalized.includes("7290055700007") ||
    normalized.includes("carrefour") ||
    normalized.includes("קרפור")
  ) {
    return "carrefour";
  }

  if (
    normalized.includes("7290103152017") ||
    normalized.includes("osher_ad") ||
    normalized.includes("osher ad") ||
    normalized.includes("osherad") ||
    normalized.includes("אושר עד")
  ) {
    return "osher_ad";
  }

  if (
    normalized.includes("7290873255550") ||
    normalized.includes("tiv_taam") ||
    normalized.includes("tiv taam") ||
    normalized.includes("tivtaam") ||
    normalized.includes("טיב טעם")
  ) {
    return "tiv_taam";
  }

  if (
    normalized.includes("7290803800003") ||
    normalized.includes("yohananof") ||
    normalized.includes("yochananof") ||
    normalized.includes("יוחננוף")
  ) {
    return "yohananof";
  }

  if (
    normalized.includes("7290661400001") ||
    normalized.includes("mahsani_hashuk") ||
    normalized.includes("mahsanei_hashuk") ||
    normalized.includes("mahsanei hashuk") ||
    normalized.includes("מחסני השוק")
  ) {
    return "mahsani_hashuk";
  }

  if (
    normalized.includes("7290696200003") ||
    normalized.includes("victory") ||
    normalized.includes("ויקטורי")
  ) {
    return "victory";
  }

  if (
    normalized.includes("7290058173198") ||
    normalized.includes("zol_vebegadol") ||
    normalized.includes("zol vebegadol") ||
    normalized.includes("zol vegadol") ||
    normalized.includes("זול ובגדול") ||
    normalized.includes("זול בגדול")
  ) {
    return "zol_vebegadol";
  }

  return null;
}

function chooseActiveAliasGroup(
  activeAliasIndex: Map<string, CatalogGroup | "ambiguous">,
  normalizedAlias: string,
  sourceCode: string | null,
  sourceCodeKind: string,
  receiptChainKey: SupportedChainKey | null,
) {
  if (sourceCode && sourceCodeKind === "chain_private" && !receiptChainKey) {
    return undefined;
  }

  const group = activeAliasIndex.get(normalizedAlias);
  if (!group || group === "ambiguous") return group;

  const compatibleRows = sourceCode
    ? group.rows.filter((row) => {
        if (!sourceCodesEquivalent(row.sourceItemCode, sourceCode)) return false;
        if (sourceCodeKind !== "chain_private") return true;
        return classifyCatalogRowChain(row) === receiptChainKey;
      })
    : group.rows.filter((row) => {
        if (row.barcodeKind !== "chain_private") return true;
        return classifyCatalogRowChain(row) === receiptChainKey;
      });
  if (compatibleRows.length === 0) return undefined;

  return {
    ...group,
    rows: compatibleRows,
  };
}

function chooseChainShortCodeGroup(
  chainShortCodeIndex: Map<string, CatalogGroup | "ambiguous">,
  line: ReceiptLineInput,
  receiptChainKey: SupportedChainKey | null,
  chainShortCodeMatchingEnabled: boolean,
): CatalogGroup | "ambiguous" | undefined {
  if (!chainShortCodeMatchingEnabled || !receiptChainKey) {
    return undefined;
  }

  const sourceCode = normalizeSourceCode(line.itemCode);
  const minLength = receiptChainKey === "carrefour" ? 4 : 5;
  if (!sourceCode || sourceCode.length < minLength || sourceCode.length > 7) {
    return undefined;
  }

  const group = chainShortCodeIndex.get(
    chainShortCodeIndexKey(receiptChainKey, sourceCode),
  );
  if (!group || group === "ambiguous") return group;

  const selection = selectRuntimeCatalogCandidate(
    {
      id: line.id,
      rawName: line.rawName,
      itemCode: line.itemCode,
      lineTotal: line.lineTotal,
    },
    group.rows.map(toRuntimeCandidateCatalogRow),
    {
      allowNameFallbackWhenReceiptCodePresent: true,
    },
  );

  if (selection.status === "blocked") {
    return selection.blockers.includes("ambiguous_top_candidate")
      ? "ambiguous"
      : undefined;
  }
  if (selection.status !== "matched" || !selection.selected) return undefined;

  const rows = group.rows.filter(
    (row) => row.canonicalProductId === selection.selected?.canonicalProductId,
  );
  if (rows.length === 0) return undefined;

  return {
    ...group,
    rows,
  };
}

function chooseRuntimeCandidateGroup(
  catalogRows: RuntimeCatalogRow[],
  line: ReceiptLineInput,
  runtimeCandidateMatchingEnabled: boolean,
): CatalogGroup | "ambiguous" | undefined {
  if (!runtimeCandidateMatchingEnabled) return undefined;

  const selection = selectRuntimeCatalogCandidate(
    {
      id: line.id,
      rawName: line.rawName,
      itemCode: line.itemCode,
      lineTotal: line.lineTotal,
    },
    catalogRows.map(toRuntimeCandidateCatalogRow),
    {
      allowNameFallbackWhenReceiptCodePresent: false,
    },
  );

  if (selection.status === "blocked") {
    return selection.blockers.includes("ambiguous_top_candidate")
      ? "ambiguous"
      : undefined;
  }
  if (selection.status !== "matched" || !selection.selected) return undefined;

  const canonicalProductId = selection.selected.canonicalProductId;
  const rows = catalogRows.filter(
    (row) => row.canonicalProductId === canonicalProductId,
  );
  if (rows.length === 0) return undefined;

  return {
    canonicalProductId,
    canonicalName: rows[0].canonicalName,
    barcode: null,
    matchKind: "runtime_candidate",
    rows,
  };
}

function chooseCanonicalIdentityDiagnosticGroup(
  catalogRows: RuntimeCatalogRow[],
  line: ReceiptLineInput,
  index: ReturnType<typeof buildCanonicalIdentityIndex> | null,
): CatalogGroup | undefined {
  if (!index) return undefined;

  const identityMatch = matchCanonicalIdentity(
    {
      id: line.id,
      rawName: line.rawName,
      itemCode: line.itemCode,
    },
    index,
  );
  if (identityMatch.status !== "active_runtime" || !identityMatch.selected) {
    return undefined;
  }

  const canonicalProductId = identityMatch.selected.canonicalProductId;
  const rows = catalogRows.filter(
    (row) => row.canonicalProductId === canonicalProductId,
  );
  if (rows.length === 0) return undefined;

  return {
    canonicalProductId,
    canonicalName: rows[0].canonicalName,
    barcode: null,
    matchKind: "runtime_candidate",
    rows,
  };
}

function pushIdentityDiagnosticOnly(
  line: ReceiptLineInput,
  group: CatalogGroup,
  unmatchedLines: RuntimeUnmatchedLine[],
  matchDiagnostics: MatchDiagnostic[],
  snapshotDate: string,
) {
  const selectedRow = chooseBestCatalogRow(
    group.rows,
    true,
    snapshotDate,
  );
  const receiptPrice = normalizeReceiptPriceEvidence(line);
  pushUnmatchedLine(unmatchedLines, line, "matched_identity_index_diagnostic_only");
  pushMatchDiagnostic(
    matchDiagnostics,
    line,
    "found_identity_diagnostic_only",
    "matched_identity_index_diagnostic_only",
    {
      canonicalProductId: group.canonicalProductId,
      matchKind: "identity_index",
      receiptComparableUnitPrice: receiptPrice.comparableUnitPrice,
      receiptQuantity: receiptPrice.quantity,
      selectedPrice: selectedRow.price,
    },
  );
}

function toCanonicalIdentityCatalogRow(
  row: RuntimeCatalogRow,
): CanonicalIdentityCatalogRow {
  return {
    sourceProductId: row.sourceProductId,
    sourceItemCode: row.sourceItemCode,
    sourceItemName: row.sourceItemName,
    barcodeKind: row.barcodeKind,
    canonicalProductId: row.canonicalProductId,
    canonicalName: row.canonicalName,
    brand: row.brand ?? null,
    manufacturerName: row.manufacturerName ?? null,
    quantityValue: row.quantityValue ?? null,
    quantityUnit: row.quantityUnit ?? null,
    packCount: row.packCount ?? null,
  };
}

function toRuntimeCandidateCatalogRow(
  row: RuntimeCatalogRow,
): RuntimeCandidateCatalogRow {
  return {
    canonicalProductId: row.canonicalProductId,
    canonicalName: row.canonicalName,
    sourceProductId: row.sourceProductId,
    sourceItemCode: row.sourceItemCode,
    sourceItemName: row.sourceItemName,
    normalizedSourceName: row.normalizedSourceName,
    barcodeKind: row.barcodeKind,
    brand: row.brand,
    manufacturerName: row.manufacturerName,
    quantityValue: row.quantityValue,
    quantityUnit: row.quantityUnit,
    unitOfMeasure: row.unitOfMeasure,
    packCount: row.packCount,
  };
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

function hasComparablePricedCatalogRow(rows: RuntimeCatalogRow[]) {
  return rows.some(isComparablePricedCatalogRow);
}

function isComparablePricedCatalogRow(row: RuntimeCatalogRow) {
  // The repository already returns the latest price row per source/store. In a
  // combined multi-chain DB, chains can legitimately have different latest
  // snapshot dates; a newer Carrefour snapshot must not hide Shufersal/Rami rows.
  return row.price !== null && row.snapshotDate !== null;
}

function toMatchedProduct(
  line: ReceiptLineInput,
  group: CatalogGroup,
  index: number,
  livePriceComparisonReady: boolean,
  selectedRow?: RuntimeCatalogRow,
  insightRows: RuntimeInsightRow[] = [],
): MatchedProduct {
  const receiptPrice = normalizeReceiptPriceEvidence(line);
  const best =
    selectedRow ??
    chooseBestCatalogRow(
      group.rows,
      livePriceComparisonReady,
      undefined,
      receiptPrice.quantity,
    );
  const fairPrice =
    livePriceComparisonReady && best.price !== null
      ? roundMoney(best.price * receiptPrice.quantity)
      : line.lineTotal;
  const diff = roundMoney(Math.max(0, line.lineTotal - fairPrice));
  const usesUnitPrice = receiptPrice.basis === "unit_price";
  const insightMatch = matchInsightForProduct(
    toInsightMatchProduct(group, best),
    insightRows,
  );

  return {
    id: `mvp_${index + 1}_${group.canonicalProductId}`,
    name: group.canonicalName,
    barcode: group.barcode,
    pricePaid: roundMoney(line.lineTotal),
    priceFair: roundMoney(fairPrice),
    priceComparisonBasis: receiptPrice.basis,
    receiptUnitPrice: usesUnitPrice ? receiptPrice.comparableUnitPrice : null,
    receiptQuantity: usesUnitPrice ? receiptPrice.quantity : null,
    receiptLineTotal: roundMoney(line.lineTotal),
    fairUnitPrice:
      usesUnitPrice && livePriceComparisonReady && best.price !== null
        ? roundMoney(best.price)
        : null,
    diff,
    cheapestChain: best.chainHebrewName ?? best.chainName,
    cheapestStore: formatCheapestStoreLabel(best),
    cheapestCity: best.storeCity ?? "",
    matchType: group.barcode
      ? "barcode"
      : group.matchKind === "active_alias"
        ? "active_alias"
        : group.matchKind === "chain_short_code"
          ? "chain_short_code"
        : group.matchKind === "runtime_candidate"
          ? "runtime_candidate"
          : "source_code",
    matchEvidence: buildMatchEvidence(line, group, best),
    hasInsight: insightMatch !== null,
    ...(insightMatch
      ? {
          insight: {
            category: insightMatch.insight.category,
            text: insightMatch.insight.insightText,
            ...(insightMatch.insight.reasonCategory !== null &&
            insightMatch.insight.reasonCategory !== undefined
              ? { reasonCategory: insightMatch.insight.reasonCategory }
              : {}),
          },
        }
      : {}),
  };
}

function formatCheapestStoreLabel(row: RuntimeCatalogRow): string {
  const chainLabel = normalizeDisplayLabel(row.chainHebrewName ?? row.chainName);
  const storeLabel = normalizeDisplayLabel(row.storeName);

  if (!storeLabel) return chainLabel;
  if (!chainLabel) return storeLabel;
  if (displayLabelIncludes(storeLabel, chainLabel)) return storeLabel;

  return `${chainLabel} ${storeLabel}`;
}

function displayLabelIncludes(value: string, fragment: string): boolean {
  const normalizedValue = normalizeDisplayLabel(value).toLocaleLowerCase("he-IL");
  const normalizedFragment = normalizeDisplayLabel(fragment).toLocaleLowerCase("he-IL");
  return normalizedValue.includes(normalizedFragment);
}

function normalizeDisplayLabel(value: string | null | undefined): string {
  return (value ?? "").replace(/\s+/g, " ").trim();
}

function toInsightMatchProduct(
  group: CatalogGroup,
  selectedRow: RuntimeCatalogRow,
): InsightMatchProduct {
  const rowForEditorialContext = group.rows.find((row) =>
    row.brand ||
    row.manufacturerName ||
    row.category ||
    row.normalizedCanonicalName,
  ) ?? selectedRow;

  return {
    canonicalProductId: group.canonicalProductId,
    barcode: group.barcode,
    productName: group.canonicalName,
    normalizedProductName:
      rowForEditorialContext.normalizedCanonicalName || group.canonicalName,
    brand: selectedRow.brand ?? rowForEditorialContext.brand ?? null,
    manufacturerName:
      selectedRow.manufacturerName ?? rowForEditorialContext.manufacturerName ?? null,
    category: selectedRow.category ?? rowForEditorialContext.category ?? null,
  };
}

function buildMatchEvidence(
  line: ReceiptLineInput,
  group: CatalogGroup,
  selectedRow: RuntimeCatalogRow,
): MatchedProduct["matchEvidence"] {
  if (group.barcode) {
    return {
      kind: "global_barcode",
      label: "ברקוד רשמי",
      matchedValue: group.barcode,
      sourceName: selectedRow.sourceItemName,
      sourceBacked: true,
      runtimeOnly: false,
      evaluatorGuarded: false,
    };
  }

  if (group.matchKind === "active_alias") {
    return {
      kind: "active_alias",
      label: "שם מאושר",
      matchedValue: extractAliasName(selectedRow) ?? line.rawName,
      sourceName: selectedRow.sourceItemName,
      sourceBacked: true,
      runtimeOnly: false,
      evaluatorGuarded: true,
    };
  }

  if (group.matchKind === "runtime_candidate") {
    return {
      kind: "runtime_candidate",
      label: "התאמת שם מבוקרת",
      matchedValue: line.rawName,
      sourceName: selectedRow.sourceItemName,
      sourceBacked: true,
      runtimeOnly: true,
      evaluatorGuarded: true,
    };
  }

  if (group.matchKind === "chain_short_code") {
    return {
      kind: "chain_short_code",
      label: "קוד קצר של הרשת",
      matchedValue: normalizeSourceCode(line.itemCode),
      sourceName: selectedRow.sourceItemName,
      sourceBacked: true,
      runtimeOnly: true,
      evaluatorGuarded: true,
    };
  }

  return {
    kind: "private_source_code",
    label: "קוד מקור רשמי",
    matchedValue: normalizeSourceCode(line.itemCode),
    sourceName: selectedRow.sourceItemName,
    sourceBacked: true,
    runtimeOnly: false,
    evaluatorGuarded: false,
  };
}

function extractAliasName(row: RuntimeCatalogRow): string | null {
  return "aliasName" in row && typeof row.aliasName === "string"
    ? row.aliasName
    : null;
}

function chooseBestCatalogRow(
  rows: RuntimeCatalogRow[],
  livePriceComparisonReady: boolean,
  snapshotDate?: string,
  receiptQuantity = 1,
): RuntimeCatalogRow {
  const comparableRows =
    livePriceComparisonReady && snapshotDate
      ? rows.filter(isComparablePricedCatalogRow)
      : rows;
  const quantityEligibleRows = comparableRows.filter((row) =>
    isPriceRowEligibleForReceiptQuantity(row, receiptQuantity),
  );
  const nonPromoRows = comparableRows.filter(
    (row) => row.effectivePriceSource !== "safe_promo",
  );
  const sortableRows =
    quantityEligibleRows.length > 0
      ? quantityEligibleRows
      : nonPromoRows.length > 0
        ? nonPromoRows
        : comparableRows.length > 0
          ? comparableRows
          : rows;

  return [...sortableRows].sort((left, right) => {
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

function isPriceRowEligibleForReceiptQuantity(
  row: RuntimeCatalogRow,
  receiptQuantity: number,
) {
  if (row.effectivePriceSource !== "safe_promo") return true;
  const minQuantity = row.safePromoMinQty ?? 1;
  return minQuantity <= receiptQuantity;
}

function isStrictlyCheaper(candidatePrice: number, receiptLineTotal: number): boolean {
  return roundMoney(candidatePrice) < roundMoney(receiptLineTotal);
}

interface ReceiptPriceEvidence {
  status: "usable" | "blocked";
  basis: "line_total" | "unit_price";
  comparableUnitPrice: number;
  quantity: number;
}

function normalizeReceiptPriceEvidence(line: ReceiptLineInput): ReceiptPriceEvidence {
  if (
    line.priceComparisonBasis === "blocked_multiplier" ||
    line.priceComparisonBasis === "blocked_columnar_price"
  ) {
    return {
      status: "blocked",
      basis: "line_total",
      comparableUnitPrice: roundMoney(line.lineTotal),
      quantity: 1,
    };
  }

  const quantity = line.quantity ?? null;
  const unitPrice = line.unitPrice ?? null;
  if (
    line.priceComparisonBasis === "unit_price" ||
    (quantity !== null && unitPrice !== null)
  ) {
    if (
      quantity === null ||
      unitPrice === null ||
      !Number.isFinite(quantity) ||
      !Number.isFinite(unitPrice) ||
      quantity <= 0 ||
      unitPrice < 0 ||
      Math.abs(roundMoney(unitPrice * quantity) - roundMoney(line.lineTotal)) > 0.02
    ) {
      return {
        status: "blocked",
        basis: "line_total",
        comparableUnitPrice: roundMoney(line.lineTotal),
        quantity: 1,
      };
    }

    return {
      status: "usable",
      basis: "unit_price",
      comparableUnitPrice: roundMoney(unitPrice),
      quantity,
    };
  }

  return {
    status: "usable",
    basis: "line_total",
    comparableUnitPrice: roundMoney(line.lineTotal),
    quantity: 1,
  };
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

function normalizeSourceCodeVariants(value: string | null | undefined): string[] {
  const sourceCode = normalizeSourceCode(value);
  if (!sourceCode) return [];

  const variants = equivalentGlobalSourceCodeVariants(value).filter((variant) =>
    RUNTIME_SOURCE_CODE.test(variant),
  );
  return variants.length > 0 ? variants : [sourceCode];
}

function sourceCodesEquivalent(
  catalogSourceCode: string | null | undefined,
  receiptSourceCode: string | null,
): boolean {
  if (!receiptSourceCode) return false;
  return normalizeSourceCodeVariants(catalogSourceCode).includes(receiptSourceCode);
}

function hasBlockingInvalidBarcodeCode(value: string | null | undefined): boolean {
  const classified = classifySourceCode(value);
  return Boolean(classified.normalizedCode && classified.barcodeKind === "invalid");
}

function hasProvidedSourceCode(value: string | null | undefined): boolean {
  return Boolean(value?.trim());
}

function fallbackUnmatchedReason(
  line: ReceiptLineInput,
  sourceCode: string | null,
): RuntimeUnmatchedLine["reason"] {
  if (sourceCode) return "no_seed_source_match";
  return hasProvidedSourceCode(line.itemCode) ? "invalid_source_code" : "missing_code";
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

function pushMatchDiagnostic(
  diagnostics: MatchDiagnostic[],
  line: ReceiptLineInput,
  status: MatchDiagnostic["status"],
  reason: string,
  options: Partial<Omit<MatchDiagnostic, "barcode" | "lineId" | "name" | "reason" | "status">> = {},
): void {
  diagnostics.push({
    lineId: line.id,
    name: line.rawName,
    barcode: line.itemCode,
    status,
    reason,
    ...options,
  });
}
