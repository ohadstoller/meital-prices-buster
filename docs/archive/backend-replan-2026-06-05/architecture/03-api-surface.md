# 03 — API Surface

**Parent:** [00-overview.md](./00-overview.md)

---

## Overview

Four API endpoints implemented as Next.js Route Handlers under `app/api/`. All endpoints return JSON. All POST endpoints accept JSON or multipart/form-data (scan only).

**Base URL:** `https://<domain>/api`

---

## Error Envelope

All error responses use a consistent shape:

```typescript
interface ApiError {
  error: {
    code: string;       // Stable machine-readable code (see table below)
    message: string;    // Human-readable Hebrew message for display
    details?: unknown;  // Optional structured data (e.g., retry-after seconds)
  };
}
```

### Error Codes

| Code | HTTP Status | Trigger | Client Screen |
|------|------------|---------|---------------|
| `BAD_PHOTO` | 422 | Image quality check failed (blurry, not a receipt) | Error: Bad Photo |
| `NO_PRODUCTS` | 422 | OCR succeeded but extracted 0 products | Error: No Products |
| `OCR_FAILED` | 502 | GLM API returned an error or timed out | Error: OCR Failed |
| `RATE_LIMITED` | 429 | Per-IP token bucket exhausted | Error: Rate Limited |
| `FILE_TOO_LARGE` | 413 | Upload exceeds 10 MB | Error: File Too Large |
| `INVALID_FILE_TYPE` | 415 | Magic-byte check failed (not JPEG/PNG/HEIC) | Error: Bad Photo |
| `SESSION_NOT_FOUND` | 410 | Session ID not found or expired | Error: Session Lost |
| `PNG_RENDER_FAILED` | 500 | Satori rendering threw an error | Error: PNG Failed |
| `INTERNAL_ERROR` | 500 | Unhandled server error | Error: OCR Failed (generic) |

> The `OFFLINE` error is detected client-side (`navigator.onLine`) and never reaches the API.

---

## Endpoints

### POST /api/scan

Receives a receipt image, runs OCR, matches products against the price database, and returns the full scan result.

**Request:**

```
Content-Type: multipart/form-data

Field: image (File) — JPEG, PNG, or HEIC, max 10 MB
```

**Response (200):**

```typescript
interface ScanResponse {
  sessionId: string;          // UUID — used by chat-step and share
  snapshotDate: string;       // ISO date (YYYY-MM-DD) — the price data snapshot used for comparison
  store: {
    name: string;             // e.g., "שופרסל דיל"
    chain: string;            // e.g., "שופרסל"
    city: string | null;      // e.g., "רמת גן"
  };
  summary: {
    totalPaid: number;        // Receipt total as read by OCR
    fairTotal: number;        // Sum of cheapest prices across all chains
    frayerTax: number;        // totalPaid - fairTotal
    frayerTaxPercent: number; // (frayerTax / totalPaid) * 100
    productCount: number;     // Total products extracted
    matchedCount: number;     // Products matched in DB
    outlierCount: number;     // Products with >20% markup
  };
  products: MatchedProduct[];
}

interface MatchedProduct {
  id: string;                   // Unique ID within this session
  name: string;                 // Product name (from OCR or DB)
  barcode: string | null;       // EAN-13 if detected
  pricePaid: number;            // Price on receipt
  priceFair: number | null;     // Cheapest found (null if unmatched)
  diff: number | null;          // pricePaid - priceFair
  cheapestChain: string | null; // e.g., "רמי לוי"
  cheapestStore: string | null; // e.g., "רמי לוי, גבעת שמואל"
  matchType: 'barcode' | 'fuzzy' | 'unmatched';
  matchConfidence: number;      // 0-1 (1.0 for barcode, 0.3-0.9 for fuzzy, 0 for unmatched)
  insight: Insight | null;      // Non-null if product matches the insight bank
  chainComparison: ChainPrice[]; // Top 4 chains for this product
}

interface Insight {
  category: string;             // e.g., "import monopoly"
  text: string;                 // Hebrew editorial commentary
  reasonCategory: string;       // e.g., "מונופול ייבוא"
}

interface ChainPrice {
  chainName: string;            // e.g., "שופרסל"
  price: number;
  isUserChain: boolean;         // True for the chain on the receipt
  isCheapest: boolean;
}
```

**Error responses:** `BAD_PHOTO` (422), `NO_PRODUCTS` (422, standard error envelope), `OCR_FAILED` (502), `RATE_LIMITED` (429), `FILE_TOO_LARGE` (413), `INVALID_FILE_TYPE` (415).

**Processing pipeline:**

1. Validate file (magic bytes, size) — reject if invalid
2. Strip EXIF with `sharp` — remove GPS, device serial, timestamps
3. Send image buffer to GLM OCR API — extract product list
4. For each product: match by barcode (B-tree lookup) then by fuzzy name (pg_trgm)
5. For each matched product: query cheapest price across all chains
6. Check insight bank for matches
7. Calculate summary (total paid, fair total, Frayer Tax)
8. Persist session to `scan_sessions` table (TTL 30 min)
9. Return response

**Expected latency:** 3-8 seconds (dominated by OCR API call at 1-3s).

---

### POST /api/chat-step

Button-driven chat progression. Returns the next page of products formatted as chat messages.

**Request:**

```typescript
interface ChatStepRequest {
  sessionId: string;    // From ScanResponse
  action: 'next' | 'skip_to_summary';
}
```

**Response (200):**

```typescript
interface ChatStepResponse {
  sessionId: string;
  page: number;                // Current page (1-indexed)
  totalPages: number;          // Total pages (ceil(products.length / productsPerPage))
  messages: ChatMessage[];     // Meital's messages for this page
  products: MatchedProduct[];  // 2-3 products for this page
  isLastPage: boolean;
  summary: FrayerSummary | null; // Non-null only when action='skip_to_summary' or isLastPage
}

interface ChatMessage {
  from: 'meital';
  text: string;               // Hebrew text, formatted by Claude Haiku
}

interface FrayerSummary {
  totalPaid: number;
  fairTotal: number;
  frayerTax: number;
  annualProjection: number;    // frayerTax * 52 (assuming weekly shopping)
  topOutliers: Array<{
    name: string;
    diff: number;
  }>;
}
```

**Error responses:** `SESSION_NOT_FOUND` (410), `RATE_LIMITED` (429).

**Notes:**
- Products per page: 2-3 (configured server-side, default 2).
- Claude Haiku formats the `messages` array using the Meital persona prompt. The prompt includes the product data and any matched insights.
- The `skip_to_summary` action skips remaining products and returns the Frayer Tax summary immediately.

---

### POST /api/share

Generates a branded PNG infographic summarizing the scan result.

**Request:**

```typescript
interface ShareRequest {
  sessionId: string;    // From ScanResponse
}
```

**Response (200):**

```
Content-Type: image/png
Content-Disposition: inline; filename="meital-frayer-tax.png"

<binary PNG data>
```

The response is a raw binary PNG (1080x1350). No JSON wrapper. The frontend uses `URL.createObjectURL(blob)` to create a download link or pass to the Web Share API.

**Error responses:** `SESSION_NOT_FOUND` (410), `PNG_RENDER_FAILED` (500), `RATE_LIMITED` (429). Error responses are still JSON with the standard error envelope — only successful responses are binary PNG.

**Notes:**
- PNG generated server-side using Satori (React-to-SVG-to-PNG).
- Dimensions: 1080x1350px (optimized for WhatsApp/Instagram story sharing).
- Content: Meital avatar, store name, Frayer Tax total, top 3-5 outliers, "prices as of YYYY-MM-DD" footer, branding footer with app URL.
- Binary response avoids the ~33% base64 size overhead and simplifies client-side blob handling.

---

### GET /api/health

Health check endpoint for Railway monitoring.

**Response (200):**

```typescript
interface HealthResponse {
  status: 'ok';
  timestamp: string;    // ISO 8601
  version: string;      // From package.json
  db: 'connected' | 'error';
}
```

**Side effects:**
- Cleanup expired `scan_sessions` rows: `DELETE FROM scan_sessions WHERE expires_at < NOW()`
- Cleanup old `analytics_events` rows (90-day retention): `DELETE FROM analytics_events WHERE created_at < NOW() - INTERVAL '90 days'`

---

## Rate Limiting

### Implementation

In-memory per-IP token bucket. Implemented as middleware wrapping all `POST /api/*` Route Handlers.

### Configuration

| Parameter | Value | Notes |
|-----------|-------|-------|
| Bucket size | 10 tokens | Max burst |
| Refill rate | 2 tokens/minute | Sustained rate |
| Key | Client IP (`req.headers['x-forwarded-for']` or `req.ip`) | Railway provides the real IP via `x-forwarded-for` |

### Response Headers (all POST responses)

```
X-RateLimit-Limit: 10
X-RateLimit-Remaining: 7
X-RateLimit-Reset: 1714924800    # Unix timestamp when bucket refills to max
```

### Rate-limited response (429)

```json
{
  "error": {
    "code": "RATE_LIMITED",
    "message": "סרקת הרבה קבלות בזמן קצר. תני לי 60 שניות לנשום.",
    "details": {
      "retryAfter": 60
    }
  }
}
```

Headers:

```
Retry-After: 60
X-RateLimit-Limit: 10
X-RateLimit-Remaining: 0
X-RateLimit-Reset: 1714924860
```

---

## Idempotency Strategy

1. `POST /api/scan` returns a `sessionId` (UUID). This ID is the idempotency key for subsequent calls.
2. `POST /api/chat-step` and `POST /api/share` are idempotent by session — calling `chat-step` with the same `sessionId` and `action: 'next'` when already on the last page returns the summary (does not error).
3. `POST /api/share` regenerates the PNG on each call (no caching). PNG generation is fast (<500ms) and stateless, so caching is not worth the complexity.
4. Sessions expire after 30 minutes. After expiry, all endpoints return `SESSION_NOT_FOUND` (410).

---

## External API Configuration

### Timeouts & Retry Policy

| Provider | Timeout | Retry | Backoff |
|----------|---------|-------|---------|
| GLM OCR (Zhipu) | 15 seconds | Once on 429/5xx | Exponential: 1s, then 2s |
| Claude Haiku (Anthropic) | 10 seconds | Once on 429/5xx | Exponential: 1s, then 2s |

**Behavior after retry exhaustion:**
- GLM OCR: Map to `OCR_FAILED` (502) error response. Log the provider error code and latency via pino.
- Claude Haiku: Map to `INTERNAL_ERROR` (500) error response. The chat-step fails; client sees a retry CTA.

**Implementation:** Use `AbortController` with `setTimeout` for fetch timeouts. Wrap in a retry helper:

```typescript
async function fetchWithRetry(url: string, options: RequestInit, config: {
  timeoutMs: number;
  maxRetries: number;
  backoffMs: number[];
}): Promise<Response> { /* ... */ }
```

### OCR Prompt Template (GLM)

**Input:** Binary image buffer (`Content-Type: image/jpeg` or `image/png`)

**Expected output contract:** Structured JSON:

```typescript
interface OcrResult {
  storeName: string;        // Hebrew store name from receipt header
  chainName: string;        // Chain name (e.g., "שופרסל")
  city: string | null;      // City if visible on receipt
  products: Array<{
    name: string;           // Product name (Hebrew)
    barcode: string | null; // EAN-13 if visible
    price: number;          // Price in NIS
    quantity: number;       // Default 1 if not specified
  }>;
}
```

> **Prompt content: TBD by week 2.** The exact prompt wording will be developed during the GLM Hebrew validation benchmark (task 2.1). The prompt must instruct the model to extract structured product data from Israeli supermarket receipts, handling Hebrew text, mixed Hebrew/English product names, and thermal paper degradation.

---

## TypeScript Shared Types

All request/response interfaces are defined in a shared file:

```
src/types/api.ts     # All interfaces above (ScanResponse, ChatStepRequest, etc.)
```

Both the frontend (MSW fixtures, fetch calls) and the backend (Route Handlers) import from this file. This is the contract — if a type changes, both sides get a compile error.

---

## Acceptance Criteria

- [ ] All 4 endpoints return correct response shapes matching TypeScript interfaces
- [ ] Error responses use the standard error envelope shape
- [ ] All error codes from the table are implemented and return correct HTTP status codes
- [ ] Rate limit headers are present on all POST responses
- [ ] Rate-limited response (429) includes `Retry-After` header and Hebrew message
- [ ] `sessionId` from `/api/scan` is accepted by `/api/chat-step` and `/api/share`
- [ ] Expired session returns 410 with `SESSION_NOT_FOUND`
- [ ] `/api/health` returns 200 with DB connection status
- [ ] File upload >10MB returns 413
- [ ] Non-image file (PDF, text) returns 415
- [ ] Multipart parsing handles HEIC files from iOS
