/**
 * API contract types for Meital 2.0.
 *
 * Source of truth for both frontend (consumed by MSW fixtures) and the future
 * Next.js API route handlers. See `docs/architecture/03-api-surface.md`.
 *
 * The same types are imported by mocks (`src/mocks/handlers.ts`) and by route
 * handlers (`app/api/.../route.ts`) — when you add a real handler, import
 * these types and the mock contract stays in lock-step.
 */

// ────────────────────────────────────────────────────────────────────────────
// Shared
// ────────────────────────────────────────────────────────────────────────────

export type ErrorCode =
  | "BAD_PHOTO"
  | "NO_PRODUCTS"
  | "OCR_FAILED"
  | "RATE_LIMITED"
  | "PNG_RENDER"
  | "OFFLINE"
  | "FILE_TOO_LARGE"
  | "SESSION_LOST"
  | "INTERNAL";

export interface ApiError {
  error: {
    code: ErrorCode;
    message: string;
    details?: unknown;
  };
}

// ────────────────────────────────────────────────────────────────────────────
// /api/scan
// ────────────────────────────────────────────────────────────────────────────

export interface MatchedProduct {
  /** Stable per-session id for chat-step pagination & sharing. */
  id: string;
  name: string;
  /** Global barcode when the matched source exposes one; null for approved name aliases. */
  barcode: string | null;
  pricePaid: number;
  priceFair: number;
  /** Receipt unit price when the receipt line contains quantity evidence. */
  receiptUnitPrice?: number | null;
  /** Quantity purchased on this receipt line. Defaults to 1 when absent. */
  receiptQuantity?: number | null;
  /** Full receipt line total when distinct from the displayed unit price. */
  receiptLineTotal?: number | null;
  /** Receipt price evidence basis used for safe comparison diagnostics. */
  priceComparisonBasis?:
    | "line_total"
    | "unit_price"
    | "blocked_multiplier"
    | "blocked_columnar_price"
    | null;
  /** Cheapest comparable store unit price when quantity evidence exists. */
  fairUnitPrice?: number | null;
  /** ILS overpaid on this line item. May be 0. */
  diff: number;
  cheapestChain: string;
  cheapestStore: string;
  cheapestCity: string;
  /** "barcode" = exact EAN/source code, "source_code" = seed source-code proof, "chain_short_code" = guarded chain-specific suffix candidate, "active_alias" = approved exact alias, "runtime_candidate" = guarded runtime-only name/package candidate. */
  matchType:
    | "barcode"
    | "source_code"
    | "chain_short_code"
    | "active_alias"
    | "runtime_candidate"
    /** @deprecated Legacy name retained for old persisted/mock sessions only. */
    | "fuzzy";
  matchEvidence?: {
    kind:
      | "global_barcode"
      | "private_source_code"
      | "chain_short_code"
      | "active_alias"
      | "runtime_candidate";
    /** Short user-facing match evidence label. */
    label: string;
    /** OCR/source value that selected the candidate when available. */
    matchedValue?: string | null;
    /** Official source row name used for the selected comparable price. */
    sourceName?: string | null;
    /** True when the match came from official source/catalog data. */
    sourceBacked: boolean;
    /** True when this match is runtime-only and must not be persisted as truth. */
    runtimeOnly: boolean;
    /** True when the match mode is allowed only after evaluator guardrails pass. */
    evaluatorGuarded: boolean;
  };
  /** True if an editorial insight matched this product. */
  hasInsight: boolean;
  insight?: {
    category: string;
    text: string;
    reasonCategory?: string | null;
  };
}

export type MatchDiagnosticStatus =
  | "found_cheaper"
  | "found_not_cheaper"
  | "found_stale_or_no_comparable_price"
  | "found_identity_diagnostic_only"
  | "ambiguous_conflict"
  | "no_safe_match";

export interface MatchDiagnostic {
  lineId: string;
  name: string;
  barcode: string | null;
  status: MatchDiagnosticStatus;
  reason: string;
  matchKind?:
    | "source_code"
    | "chain_short_code"
    | "active_alias"
    | "runtime_candidate"
    | "identity_index"
    | null;
  canonicalProductId?: string | null;
  selectedPrice?: number | null;
  receiptComparableUnitPrice?: number | null;
  receiptQuantity?: number | null;
}

export interface ScanDebugTrace {
  enabled: true;
  generatedAt: string;
  scanId: string;
  summary: {
    parsedRows: number;
    normalizedRows: number;
    barcodeMatches: number;
    barcodeMisses: number;
    aliasMatches: number;
    aliasAttempts: number;
    runtimeCandidateMatches: number;
    cheaperRows: number;
    locatedButNotCheaperRows: number;
    unmatchedRows: number;
  };
  intakeRows: Array<{
    rowId: string;
    rawName: string;
    code: string | null;
    lineTotal: number;
    quantity?: number | null;
    unitPrice?: number | null;
    extractionReason?: string | null;
  }>;
  normalizedRows: Array<{
    rowId: string;
    cleanName: string;
    normalizedCode: string | null;
    priceComparisonBasis?: MatchedProduct["priceComparisonBasis"];
    lineTotal: number;
    quantity?: number | null;
    unitPrice?: number | null;
  }>;
  barcodeMatches: MatchDiagnostic[];
  barcodeMisses: MatchDiagnostic[];
  aliasMatches: MatchDiagnostic[];
  aliasCandidates: {
    successful: MatchDiagnostic[];
    failedTopCandidates: MatchDiagnostic[];
    note: string;
  };
  finalRows: {
    cheaper: MatchedProduct[];
    locatedButNotCheaper: NonNullable<ScanResponse["unmatchedProducts"]>;
    unmatched: NonNullable<ScanResponse["unmatchedProducts"]>;
  };
}

export interface ScanSummary {
  /** Compatibility alias for matchedPaidTotal. */
  paidTotal: number;
  /** Full extracted receipt total, including unmatched lines. */
  receiptPaidTotal?: number;
  /** Sum of matched products only. */
  matchedPaidTotal?: number;
  /** Sum of extracted lines left unmatched. */
  unmatchedPaidTotal?: number;
  fairTotal: number;
  frayerTax: number;
  /** Frayer tax as % of matchedPaidTotal/paidTotal. */
  frayerTaxPct: number;
  /** Products on the receipt that were extracted. */
  itemCount: number;
  /** Optional count of products included in matched-only financial math. */
  matchedCount?: number;
  /** Optional total receipt lines considered before fail-closed matching filters. */
  receiptLineCount?: number;
  /** Optional count of extracted lines intentionally left unmatched. */
  unmatchedCount?: number;
  /** Products with diff > 0 (called "outliers" in the wireframe copy). */
  outlierCount: number;
  /** Top N outliers by diff descending — used for the Frayer Summary list. */
  topOutliers: Array<{ id: string; name: string; diff: number }>;
  /** frayerTax * 52 (assumes weekly basket). UI must caveat. */
  annualProjection: number;
}

export interface Store {
  name: string;
  chain: string;
  city: string;
}

export interface ComparisonScope {
  mode: "approved_evidence_store_set";
  chainCount: number;
  storeCount: number;
  includesBroaderProofStores: boolean;
  releaseStatus: "diagnostic_until_live_smoke";
}

export interface ScanResponse {
  sessionId: string;
  /** ISO date (YYYY-MM-DD) — when the price dataset was last refreshed. */
  snapshotDate: string;
  store: Store;
  summary: ScanSummary;
  products: MatchedProduct[];
  debugTrace?: ScanDebugTrace;
  matchDiagnostics?: MatchDiagnostic[];
  unmatchedProducts?: Array<{
    id: string;
    name: string;
    /** OCR/parser provenance for the displayed unmatched name when available. */
    nameSource?: "inline" | "adjacent" | "columnar" | "fallback" | "manual";
    barcode: string | null;
    pricePaid: number;
    /** Receipt unit price when OCR/manual input found quantity evidence. */
    receiptUnitPrice?: number | null;
    /** Quantity purchased on this unmatched receipt line when known. */
    receiptQuantity?: number | null;
    /** Full receipt line total when quantity evidence is present. */
    receiptLineTotal?: number | null;
    /** Receipt price evidence basis used for safe comparison diagnostics. */
    priceComparisonBasis?:
      | "line_total"
      | "unit_price"
      | "blocked_multiplier"
      | "blocked_columnar_price"
      | null;
    reason: string;
  }>;
  intake?: {
    mode:
      | "manual_request_lines"
      | "manual_seed_demo_without_ocr"
      | "google_vision_ocr_code_price_lines"
      | "google_vision_ocr_code_name_price_lines";
    ocrAttempted: boolean;
    evidenceStatus:
      | "demo_only_not_ocr_or_live_proof"
      | "ocr_output_test_only_not_benchmark_accepted"
      | "ocr_benchmark_accepted_exact_code_price_lines_only"
      | "ocr_benchmark_accepted_exact_code_and_name_price_lines";
    /** OCR/parser diagnostic. Accepted exact-code OCR is still not broad live proof. */
    detectedReceiptTotal?: number | null;
    /** Sanitized source-context hint for diagnostics only; never raw OCR/header text. */
    sanitizedHeaderText?: string | null;
    /** Receipt-intake diagnostics for separating OCR row survival from matching results. */
    diagnostics?: {
      ocrLineCount: number;
      normalizedCandidateCount: number;
      rejectedRowCount: number;
      strategyCounts: Record<string, number>;
      layoutCounters: {
        pages: number;
        blocks: number;
        tokens: number;
      };
      parsedLineCount: number;
    };
    blockers: string[];
  };
  capabilityFlags?: {
    dbSeedRead: boolean;
    sourceCodeExactMatchingEnabled: boolean;
    activeAliasMatchingEnabled: boolean;
    /** @deprecated Broad fuzzy matching is not enabled for the MVP runtime. Use guardedRuntimeCandidateMatchingEnabled for guarded runtime-only candidate matching. */
    fuzzyMatchingEnabled: boolean;
    broadFuzzyMatchingEnabled?: boolean;
    canonicalIdentityDiagnosticLookupEnabled?: boolean;
    guardedRuntimeCandidateMatchingEnabled?: boolean;
    chainShortCodeMatchingEnabled?: boolean;
    matchingMode?: "exact_and_alias_only" | "guarded_runtime_candidates";
    runtimeCandidateMatchingEnabled?: boolean;
    ocrProviderConfigured: boolean;
    ocrProviderExecutionAllowed: boolean;
    storePricesAvailable: boolean;
    livePriceComparisonReady: boolean;
    comparisonScope?: ComparisonScope;
  };
}

// ────────────────────────────────────────────────────────────────────────────
// /api/chat-step
// ────────────────────────────────────────────────────────────────────────────

export interface ChatStepRequest {
  sessionId: string;
  /** 0-indexed page number requested. */
  page: number;
}

export interface ChatRevealProduct extends MatchedProduct {
  /** Derived per conversation; absent on responses from older deployments. */
  showInsight?: boolean;
}

export interface ChatStepResponse {
  page: number;
  totalPages: number;
  /** Single cheaper-evidence product to reveal on this page. */
  products: ChatRevealProduct[];
  /** True when this is the last reveal page. */
  isFinalPage: boolean;
}

// ────────────────────────────────────────────────────────────────────────────
// /api/share
// ────────────────────────────────────────────────────────────────────────────

export interface ShareRequest {
  sessionId: string;
}
/** /api/share returns Content-Type: image/png (binary). No JSON envelope on success. */

// ────────────────────────────────────────────────────────────────────────────
// /api/health
// ────────────────────────────────────────────────────────────────────────────

export interface HealthResponse {
  status: "ok";
  timestamp: string;
  database?: {
    configured: boolean;
    reachable: boolean;
    schemaReady: boolean;
    requiredTablesReady?: boolean;
    seedReady?: boolean;
    missingTables?: string[];
    seedCounts?: {
      chains: number;
      stores: number;
      canonicalProducts: number;
      sourceProducts: number;
      inactiveProductAliases: number;
      storePrices: number;
    };
    error?: string;
  };
}

// ────────────────────────────────────────────────────────────────────────────
// /api/version
// ────────────────────────────────────────────────────────────────────────────

export interface VersionResponse {
  status: "ok";
  timestamp: string;
  git: {
    commitSha: string | null;
    branch: string | null;
  };
  railway: {
    deploymentId: string | null;
    environmentName: string | null;
    projectId: string | null;
    serviceId: string | null;
    serviceName: string | null;
  };
}
