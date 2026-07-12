# 03 — API Surface

**Parent:** [00-overview.md](./00-overview.md)
**Status:** Active after backend replan, 2026-06-05

---

## Overview

The frontend flow remains the same: upload receipt, reveal chat pages, generate a share image, and expose a health check for Railway.

The backend contract now makes product identity explicit. APIs may return OCR text and source product names for display, but price comparison is only calculated when a receipt line resolves to an accepted canonical product from [`02-data-model.md`](./02-data-model.md).

**Base URL:** `https://<domain>/api`

## Error Envelope

All JSON error responses use this shape:

```typescript
interface ApiError {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}
```

| Code | HTTP Status | Trigger | Client Screen |
|---|---:|---|---|
| `BAD_PHOTO` | 422 | Image quality check failed or magic-byte check failed | Bad photo |
| `NO_PRODUCTS` | 422 | OCR returned no product lines | No products |
| `OCR_FAILED` | 502 | OCR provider failed or timed out | OCR failed |
| `RATE_LIMITED` | 429 | Token bucket exhausted | Rate limited |
| `FILE_TOO_LARGE` | 413 | Upload exceeds 10 MB | File too large |
| `PNG_RENDER` | 500 | Share image generation failed | PNG failed |
| `SESSION_LOST` | 410 | Scan session expired or missing | Session lost |
| `INTERNAL` | 500 | Unhandled server error | Generic failed state |

`OFFLINE` remains client-side only.

## `POST /api/scan`

Receives a receipt image, extracts receipt lines, resolves products conservatively, and returns the scan result.

### Request

```text
Content-Type: multipart/form-data

image: File  // JPEG, PNG, or HEIC, max 10 MB
```

### Response

```typescript
interface ScanResponse {
  sessionId: string;
  snapshotDate: string;
  store: {
    name: string | null;   // current frontend type is string; backend integration must allow null
    chain: string | null;
    city: string | null;
  };
  summary: {
    paidTotal: number;          // compatibility alias for matchedPaidTotal
    receiptPaidTotal: number;   // all OCR/extracted receipt lines
    matchedPaidTotal: number;   // only lines with accepted canonical matches
    unmatchedPaidTotal: number; // OCR/extracted lines that stayed unmatched
    fairTotal: number;          // matched canonical products only
    frayerTax: number;          // matchedPaidTotal - fairTotal
    frayerTaxPct: number;  // preserve current frontend name
    itemCount: number;     // preserve current frontend name
    matchedCount: number;
    unmatchedCount: number;
    outlierCount: number;
    topOutliers: Array<{ id: string; name: string; diff: number }>;
    annualProjection: number;
  };
  products: MatchedProduct[];
}

interface MatchedProduct {
  id: string;
  name: string;
  ocrName?: string;
  barcode: string | null;
  pricePaid: number;

  canonicalProductId: string | null;
  sourceProductId: string | null;
  matchType: 'barcode' | 'fuzzy' | 'unmatched';
  runtimeMatchMethod:
    | 'barcode_global'
    | 'alias_exact'
    | 'alias_fuzzy'
    | 'manual_review'
    | 'unmatched';
  matchConfidence: number;
  matchReasons: string[];

  priceFair: number | null;
  diff: number | null;
  cheapestChain: string | null;
  cheapestStore: string | null;
  cheapestCity: string | null;  // current frontend displays this field
  hasInsight: boolean;          // preserve current frontend flag
  insight?: Insight | null;
  chainComparison?: ChainPrice[];
}

interface Insight {
  category: string;
  text: string;
  reasonCategory?: string;
}

interface ChainPrice {
  chainName: string;
  price: number;
  isUserChain: boolean;
  isCheapest: boolean;
}
```

### Matching Semantics

| Runtime case | API behavior |
|---|---|
| Valid global barcode maps to one active alias | `matchType='barcode'`, `runtimeMatchMethod='barcode_global'`, confidence `1`, fair price allowed |
| Receipt/source alias exact-normalizes to exactly one active canonical after context gates | `matchType='fuzzy'`, `runtimeMatchMethod='alias_exact'`, fair price allowed |
| Trigram candidate passes hard gates, strict threshold, and ambiguity checks | `matchType='fuzzy'`, `runtimeMatchMethod='alias_fuzzy'`, fair price allowed |
| Candidate exists but fails size/unit/brand/category gate | `matchType='unmatched'`, fair price fields `null` |
| Multiple plausible canonical products remain | `matchType='unmatched'`, fair price fields `null`, aggregate/debug only unless a redacted review queue exists |
| No active alias/candidate | `matchType='unmatched'`, fair price fields `null` |

Unmatched products are still displayed in the chat, but they are excluded from `paidTotal`, `fairTotal`, `frayerTax`, `frayerTaxPct`, `outlierCount`, insight matching, and cheapest-chain claims. Their paid value is reported through `unmatchedPaidTotal`.

### Summary Math

Financial comparison must use matched-only totals:

```text
receiptPaidTotal = sum(pricePaid for every OCR/extracted receipt line)
matchedPaidTotal = sum(pricePaid for products with canonicalProductId)
unmatchedPaidTotal = receiptPaidTotal - matchedPaidTotal
fairTotal = sum(priceFair for matched products)
frayerTax = matchedPaidTotal - fairTotal
frayerTaxPct = matchedPaidTotal > 0 ? frayerTax / matchedPaidTotal * 100 : 0
paidTotal = matchedPaidTotal
```

`paidTotal` is preserved as a frontend compatibility field, but it must not mean full receipt total while `fairTotal` is matched-only. The full receipt total belongs in `receiptPaidTotal`. API tests must include a receipt with at least one unmatched line and prove that unmatched prices do not inflate `frayerTax`.

Alias lookup must never use "best row wins" semantics for product identity. If exact or fuzzy lookup leaves multiple canonical products after context gates, return unmatched. Source-product ambiguity can create `product_match_candidates`; raw receipt aliases should only be counted in aggregate unless a later production review queue has an approved TTL/redaction policy.

### Processing Pipeline

1. Validate image size and magic bytes.
2. Strip EXIF and orientation metadata.
3. Send the cleaned image buffer to the selected OCR provider.
4. Parse OCR output into receipt lines: product name, paid price, optional quantity, optional barcode.
5. Normalize each line using the shared product-name normalizer.
6. Match in this order:
   - active `product_aliases` by validated global barcode,
   - active `product_aliases.normalized_alias` exact match,
   - bounded `pg_trgm` candidate lookup with hard gates and threshold,
   - unmatched.
7. For accepted canonical matches, query current prices from `store_prices` using `canonical_product_id`.
8. Attach matching insight if the canonical product or alias has one.
9. Persist a short-lived `scan_sessions` row with text-only product data.
10. Return the response.

The LLM is allowed to format chat copy. It must not choose canonical product identity, compute fair prices, or override unmatched decisions.

### Latency Target

Expected end-to-end latency is 3-8 seconds, dominated by OCR. Database matching should remain below 100 ms for a typical receipt after indexes are warm.

## `POST /api/chat-step`

Button-driven progression through the already persisted scan result.

### Request

```typescript
interface ChatStepRequest {
  sessionId: string;
  page: number; // preserve current frontend contract
}
```

### Response

```typescript
interface ChatRevealProduct extends MatchedProduct {
  // Derived per conversation. Older deployments may omit this field.
  showInsight?: boolean;
}

interface ChatStepResponse {
  page: number;
  totalPages: number;
  products: ChatRevealProduct[];
  isFinalPage: boolean; // preserve current frontend contract
}
```

### Notes

- Product page size stays server-configured; the current reveal size is one product.
- `showInsight` is derived from the complete ordered session before pagination. The first product with each normalized, nonblank insight body receives `true`; later products with the same body receive `false` without changing their raw `hasInsight` value or payload.
- Clients must treat an omitted `showInsight` as `true` for backward compatibility, while still requiring `hasInsight` and nonblank insight text before rendering the editorial bubble.
- Session lookup must filter `expires_at > now()`; expired or missing rows return `SESSION_LOST`.
- Current frontend code builds chat messages locally from returned products. Do not switch this route to a `messages[]` contract unless the frontend is migrated in the same implementation slice.
- If Claude/Anthropic is introduced for wording later, it may format text using only already-computed product facts.
- The prompt must include a rule that unmatched products cannot be described as overpriced or cheap.
- Error responses: `SESSION_LOST`, `RATE_LIMITED`, `INTERNAL`.

## `POST /api/share`

Generates a branded PNG from the stored scan session.

### Request

```typescript
interface ShareRequest {
  sessionId: string;
}
```

### Response

```text
Content-Type: image/png
Content-Disposition: inline; filename="meital-frayer-tax.png"
```

Successful responses are raw PNG bytes. Error responses use the JSON error envelope.

### Share Rules

- Dimensions stay 1080x1350.
- Include matched product count and unmatched product count.
- Use matched-only summary math; unmatched products may be counted but cannot raise the displayed Frayer Tax.
- Include "prices as of YYYY-MM-DD".
- Top outliers must come only from matched canonical products.
- Do not include raw OCR text for unmatched lines unless the user has already seen it in the chat.

## `GET /api/health`

Railway health endpoint.

```typescript
interface HealthResponse {
  status: 'ok' | 'degraded';
  timestamp: string;
  version: string;
  db: 'connected' | 'error';
  latestSnapshotDate: string | null;
}
```

The endpoint may clean expired `scan_sessions` rows. It should not trigger imports or matching jobs.

Expired-session cleanup is mandatory somewhere in the runtime path. `GET /api/health` may perform opportunistic cleanup, but chat/share correctness must not depend on health checks running.

## Rate Limiting

Use an in-memory token bucket for v1:

| Endpoint | Burst | Sustained |
|---|---:|---:|
| `POST /api/scan` | 10 requests | 2/min/IP |
| `POST /api/chat-step` | 60 requests | 30/min/IP |
| `POST /api/share` | 20 requests | 5/min/IP |

If real abuse appears, replace the backing store with Railway Redis without changing endpoint contracts.

## Frontend Compatibility Migration

The current frontend source of truth is [`web/src/types/api.ts`](../../web/src/types/api.ts). Backend integration should preserve current field names where possible and migrate deliberately where nullable/unmatched behavior is required.

Required changes before disabling mocks:

- update `web/src/types/api.ts` for nullable `Store` fields, nullable unmatched price/location fields, `matchType: 'unmatched'`, identity fields, `runtimeMatchMethod`, `matchConfidence`, `matchReasons`, `matchedCount`, and `unmatchedCount`;
- keep current summary names (`paidTotal`, `frayerTaxPct`, `itemCount`) unless the frontend is migrated in the same slice;
- add `receiptPaidTotal`, `matchedPaidTotal`, and `unmatchedPaidTotal`, and treat `paidTotal` as the matched-only compatibility field;
- keep current `ChatStepRequest.page` and `ChatStepResponse.isFinalPage` unless the frontend is migrated in the same slice;
- keep `hasInsight` and optional `insight`, with optional `reasonCategory`;
- keep `cheapestCity` because `ProductCard` renders it;
- update `web/src/store/scan-session.ts` for unmatched counts and nullable fields;
- update `web/src/components/ProductCard.tsx` so unmatched products do not call `toFixed()` on null values;
- update MSW fixtures and tests to include at least one unmatched product.

The frontend should treat:

- `priceFair === null` as unmatched,
- missing/empty `chainComparison` as no reliable comparison,
- `matchConfidence` as a display/debug signal, not as a user-facing promise.

## Acceptance Criteria

- The frontend can keep the current receipt/chat/share flow with the concrete unmatched-field compatibility migration listed above.
- Runtime matching uses `product_aliases` and `canonical_products`; no old global `products.item_code` dependency remains.
- Unmatched products never affect financial summaries.
- API tests cover barcode match, alias exact match, fuzzy accepted match, hard-gate rejection, and no-match behavior.
- API tests cover summary math with unmatched products and expired-session reads returning `SESSION_LOST`.
- Logs and Sentry events never include image bytes or full request bodies.
