# 06 — Observability

**Parent:** [00-overview.md](./00-overview.md)

---

## Three Pillars

| Pillar | Tool | Audience | Retention |
|--------|------|----------|-----------|
| Product analytics | Umami (self-hosted on Railway) | Client + developer | Indefinite (self-hosted Postgres) |
| Error tracking | Sentry (free tier SaaS) | Developer | 90 days (Sentry default) |
| Structured logs | pino -> stdout -> Railway logs | Developer | ~7 days (Railway retention) |

---

## Umami Self-Hosted

### Railway Setup

| Setting | Value |
|---------|-------|
| Docker image | `ghcr.io/umami-software/umami:postgresql-latest` |
| RAM | ~128 MB |
| Database | Separate Postgres database on Railway (or separate schema in main DB). Postgres-native — no ClickHouse required. |
| Custom domain | `analytics.meital.app` (or `umami.<domain>`) |
| Port | 3000 (Umami default) |

### Environment Variables

```env
DATABASE_URL=postgres://postgres:<password>@<host>:5432/umami
APP_SECRET=<64-char-random-hex>         # openssl rand -hex 32
TRACKER_SCRIPT_NAME=script.js           # Default tracker script name
```

> On first boot, Umami auto-creates its schema and a default admin account (`admin` / `umami`). **Change the default password immediately** via the Umami dashboard.

### Client Dashboard

Umami supports **share URLs** — a read-only dashboard URL that requires no login:

1. Admin creates a website in Umami dashboard
2. Go to Settings > Websites > (site) > Share URL > Enable
3. URL format: `https://analytics.meital.app/share/<share-id>/<site-name>`
4. Client bookmarks this URL
5. Dashboard shows: visitors, pageviews, top pages, referrers, devices, countries, custom events

The client sees product metrics without needing access to Railway, Sentry, or the codebase.

### Fallback: Plausible Cloud

If Umami self-hosting proves operationally troublesome (container instability, upgrade friction), switch to **Plausible Cloud** ($9/mo) as the no-ops alternative. Plausible Cloud is fully managed — no container, no DB, no upgrades. The script integration and custom events API are similar; migration effort is ~2h.

### Script Integration

Add to `app/layout.tsx`:

```html
<script
  defer
  src="https://analytics.meital.app/script.js"
  data-website-id="<NEXT_PUBLIC_UMAMI_WEBSITE_ID>"
/>
```

---

## Custom Events

Six custom events tracked via Umami's `umami.track()` JavaScript API:

| Event Name | Fires When | Properties |
|------------|-----------|------------|
| `scan_started` | User taps "Confirm" on preview screen (upload begins) | `{ source: 'camera' \| 'gallery' }` |
| `scan_completed` | `/api/scan` returns 200 with products | `{ chain: string, productCount: number, frayerTax: number }` |
| `scan_failed` | `/api/scan` returns an error | `{ errorCode: string }` (e.g., `BAD_PHOTO`, `OCR_FAILED`) |
| `share_cta_clicked` | User taps the WhatsApp/download share button | `{ method: 'whatsapp' \| 'download' \| 'copy' }` |
| `restart_clicked` | User taps "Scan another receipt" | `{ fromScreen: 'summary' \| 'share' \| 'restart' }` |
| `pageview` | Automatic (Umami default) | Standard Umami properties (referrer, UTM, device, browser) |

### Event Helper

```typescript
// src/lib/analytics.ts
export function trackEvent(
  name: string,
  data?: Record<string, string | number>
) {
  if (typeof window !== 'undefined' && window.umami) {
    window.umami.track(name, data);
  }
}
```

### Property Schema Validation

Each event's properties are validated at the TypeScript level:

```typescript
type ScanStartedProps = { source: 'camera' | 'gallery' };
type ScanCompletedProps = { chain: string; productCount: number; frayerTax: number };
type ScanFailedProps = { errorCode: string };
type ShareCtaProps = { method: 'whatsapp' | 'download' | 'copy' };
type RestartProps = { fromScreen: 'summary' | 'share' | 'restart' };
```

---

## pino Structured Logging

### Setup

```typescript
// src/lib/logger.ts
import pino from 'pino';

export const logger = pino({
  level: process.env.LOG_LEVEL || 'info',
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      'req.body.image',          // Never log image data
      '*.apiKey',
      '*.token',
      '*.password',
    ],
    censor: '[REDACTED]',
  },
  // Railway captures stdout as JSON lines
  transport: process.env.NODE_ENV === 'development'
    ? { target: 'pino-pretty' }
    : undefined,
});
```

### Log Levels

| Level | When |
|-------|------|
| `error` | Unhandled exceptions, OCR API failures, DB connection errors |
| `warn` | Rate limit triggered, file validation rejected, OCR low confidence |
| `info` | Request start/end, scan completed, share generated |
| `debug` | Detailed OCR response, fuzzy match scores, Claude prompt/response |

### Request ID Correlation

Every request gets a unique ID (UUID) added by middleware. All log lines for that request include the same `requestId`:

```typescript
// Middleware (simplified)
const requestId = crypto.randomUUID();
logger.info({ requestId, method: req.method, path: req.url }, 'request started');
// ... pass requestId through the processing pipeline
logger.info({ requestId, durationMs: Date.now() - start }, 'request completed');
```

This enables `grep`-based correlation in Railway logs: find all log lines for a specific request.

### Redaction Rules

**Logged at `info` level (public retail data, not PII):**
- Extracted product names and prices from OCR output
- Chain name, store name from receipt

**Never logged (redacted to `[REDACTED]`):**
- Image buffers or base64-encoded images
- API keys (Anthropic, Zhipu, Sentry)
- Any field matching `*password`, `*token`, `*key`, `*secret`
- User-supplied text (if any future input fields are added)
- Full Claude prompt/response at `info` level (only at `debug`, which is off in production)

### Railway Log Access

Railway captures all stdout/stderr as structured log lines:
- **Dashboard:** Railway > Service > Logs tab
- **CLI:** `railway logs --tail 100`
- **Retention:** ~7 days (Railway's default)
- **Search:** Text search in dashboard (not full-text indexed — grep-level)

---

## Sentry

### Project Setup

1. Create Sentry project: `meital-web` (JavaScript/Next.js)
2. Set DSN as environment variable: `NEXT_PUBLIC_SENTRY_DSN`
3. Install: `@sentry/nextjs`
4. Configure in `sentry.client.config.ts` and `sentry.server.config.ts`

### Free Tier Budget

- **Limit:** ~5,000 events/month
- **Strategy:** Rate-limit Sentry client-side to avoid burning budget on noisy errors:

```typescript
Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  tracesSampleRate: 0,          // No performance tracing (saves budget)
  replaysSessionSampleRate: 0,  // No session replay
  sampleRate: 1.0,              // Capture all errors (5K/mo is sufficient)
  beforeSend(event) {
    // Deduplicate: don't send the same error type more than 10 times/hour
    // (Implemented via simple in-memory counter)
    return event;
  },
});
```

### Breadcrumb Policy

Sentry breadcrumbs provide context for error events — what happened before the error:

**Included:**
- `requestId` (for log correlation)
- API endpoint called
- OCR latency (in ms)
- Claude API latency (in ms)
- Error code returned to client
- Product count (matched, unmatched)
- Chain name from receipt

**Excluded (scrubbed):**
- Image data (any binary/base64)
- Request body on `/api/scan` (contains the image)
- API keys, tokens, passwords
- Full OCR response text (may contain receipt details)

### Source Map Upload

Source maps are uploaded during CI/build so Sentry stack traces show original TypeScript, not minified JS:

```bash
# In build step or post-build hook
npx @sentry/cli sourcemaps upload --release=$GIT_SHA ./next/static
```

The `SENTRY_AUTH_TOKEN` env var is used for authentication (stored as Railway secret).

---

## Debug Runbook: "User X had a failed scan 3 days ago"

This is the primary debugging use case. A user (or the client) reports "the app didn't work for me." Here's how to investigate:

### Step 1: Find in Sentry (primary)

1. Open Sentry > Issues
2. Filter by time range (3 days ago) and error code (if known)
3. Find the matching issue
4. Read the breadcrumbs:
   - `requestId`: the unique ID for this request
   - Error code: `BAD_PHOTO`, `OCR_FAILED`, `NO_PRODUCTS`, etc.
   - OCR latency: how long the OCR call took (or if it timed out)
   - Chain name: which supermarket the receipt was from

### Step 2: Correlate in Railway logs (if within 7-day window)

1. Open Railway > `web` service > Logs
2. Search for the `requestId` from Sentry breadcrumbs
3. Read the full request lifecycle:
   - File validation result (accepted/rejected, file size)
   - OCR API call start/end timestamps
   - Fuzzy match scores (if `debug` level was enabled)
   - Error details if the request failed

### Step 3: If outside 7-day window (logs expired)

1. Fall back to Sentry breadcrumbs only — they include scrubbed request metadata
2. Check if the same error code has recurred recently (Sentry groups similar errors)
3. If the error is reproducible, try a test scan with similar parameters

### Step 4: Resolution

| Finding | Action |
|---------|--------|
| OCR timeout | Check Zhipu API status page. If systemic, add retry logic or switch to Gemini fallback. |
| Low confidence match | Tune pg_trgm threshold. Check if the product exists in the DB. |
| File validation failure | Check error code. If legitimate image rejected, adjust magic-byte check or size limit. |
| Rate limited | Check if legitimate user or bot. Adjust bucket size if needed. |
| Unknown error | Check Sentry stack trace. Fix bug, deploy, verify fix in Sentry. |

---

## Client Statistics Visibility

The client sees product metrics via the Umami shared dashboard link:

| Metric | Where |
|--------|-------|
| Daily/weekly/monthly visitors | Umami dashboard (automatic) |
| Scans started / completed / failed | Umami custom events |
| Share CTA clicks | Umami custom events |
| Top referral sources | Umami dashboard (automatic) |
| Device breakdown (mobile/desktop) | Umami dashboard (automatic) |

The client does **NOT** see:
- Error details (Sentry — developer only)
- Server logs (Railway — developer only)
- API latencies or performance metrics

---

## Acceptance Criteria

- [ ] Umami container is running on Railway and accessible at analytics subdomain
- [ ] Shared dashboard URL is generated and accessible without login
- [ ] All 6 custom events (`pageview`, `scan_started`, `scan_completed`, `scan_failed`, `share_cta_clicked`, `restart_clicked`) fire correctly in test environment
- [ ] Sentry catches a deliberately thrown test error with correct stack trace (source-mapped)
- [ ] Sentry breadcrumbs include `requestId`, error code, OCR latency — but NO image data
- [ ] pino logs include `requestId` correlation on all request log lines
- [ ] pino redaction is working: API keys and image data are `[REDACTED]` in log output
- [ ] Railway logs show structured JSON from pino (not unstructured console.log)
- [ ] Debug runbook (step 1-3) can be followed to trace a test error end-to-end
