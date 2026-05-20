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
  /** EAN-13 if extracted, otherwise null (matched via fuzzy threshold). */
  barcode: string | null;
  pricePaid: number;
  priceFair: number;
  /** ILS overpaid on this line item. May be 0. */
  diff: number;
  cheapestChain: string;
  cheapestStore: string;
  cheapestCity: string;
  /** "barcode" = exact, "fuzzy" = name-based threshold match. */
  matchType: "barcode" | "fuzzy";
  /** True if an editorial insight matched this product. */
  hasInsight: boolean;
  insight?: {
    category: string;
    text: string;
  };
}

export interface ScanSummary {
  paidTotal: number;
  fairTotal: number;
  frayerTax: number;
  /** % over fair price. */
  frayerTaxPct: number;
  /** Products on the receipt that were extracted. */
  itemCount: number;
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

export interface ScanResponse {
  sessionId: string;
  /** ISO date (YYYY-MM-DD) — when the price dataset was last refreshed. */
  snapshotDate: string;
  store: Store;
  summary: ScanSummary;
  products: MatchedProduct[];
}

// ────────────────────────────────────────────────────────────────────────────
// /api/chat-step
// ────────────────────────────────────────────────────────────────────────────

export interface ChatStepRequest {
  sessionId: string;
  /** 0-indexed page number requested. */
  page: number;
}

export interface ChatStepResponse {
  page: number;
  totalPages: number;
  /** Products to reveal on this page (typically 2-3). */
  products: MatchedProduct[];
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
}
