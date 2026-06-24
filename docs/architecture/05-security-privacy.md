# 05 — Security & Privacy

**Parent:** [00-overview.md](./00-overview.md)
**Status:** Active after backend replan, 2026-06-05

---

## Security Posture

Meital processes two very different data classes:

| Data class | Examples | Sensitivity | Policy |
|---|---|---|---|
| Public retail data | Chain price files, stores, source products, canonical products, aliases | Low | Persist in Postgres; audit imports |
| User receipt data | Uploaded image, OCR text, paid prices, scan session | Medium | Minimize, short TTL, no image persistence |

The backend replan does not change the core privacy promise: receipt images are never persisted.

## File Validation Pipeline

Every upload to `POST /api/scan` must pass server-side validation before OCR:

```text
Multipart upload
  -> size check, max 10 MB
  -> magic-byte sniff for JPEG, PNG, HEIC
  -> reject invalid file types
  -> sharp rotate/strip metadata
  -> send clean buffer to OCR provider
  -> discard buffer after OCR response
  -> persist text-only short-lived scan session
```

### Magic Bytes

| Format | Validation |
|---|---|
| JPEG | Starts with `FF D8 FF` |
| PNG | Starts with `89 50 4E 47 0D 0A 1A 0A` |
| HEIC | `ftyp` box with `heic`, `heix`, or `mif1` |

The multipart MIME type is not trusted.

### EXIF Stripping

Use `sharp(buffer).rotate().toBuffer()` before OCR. This applies orientation and removes GPS coordinates, camera metadata, thumbnails, timestamps, and other EXIF/XMP/IPTC metadata.

If Railway Railpack cannot decode HEIC through `sharp`, use client-side HEIC-to-JPEG conversion before upload. This is an implementation fallback, not a change to the privacy model.

## Receipt Image Lifecycle

```text
Client
  -> upload image over HTTPS
Server
  -> validate
  -> strip metadata
  -> OCR provider request
  -> discard image buffer
  -> store text-only session for 30 minutes
Client
  <- JSON result
```

The image must not be:

- written to disk,
- inserted into Postgres,
- cached in Redis or object storage,
- logged,
- sent to Sentry,
- retained after the API response.

## Scan Session Retention

`scan_sessions` are text-only and short-lived, but the TTL must be enforced by both reads and cleanup.

Required rules:

1. Chat/share/session reads must query by `id` and `expires_at > now()`.
2. Expired or missing sessions return `SESSION_LOST`.
3. Runtime cleanup must delete expired rows on the request path or by a scheduled job; health-check cleanup can be a bonus, not the only mechanism.
4. Retention tests must prove an expired session is unreadable and is purged.

## OCR Text And Unmatched Lines

OCR text can contain store/time/location context. It is less sensitive than an image but still user-derived.

| Field | Storage | Retention |
|---|---|---|
| Session product names/prices | `scan_sessions.matched_products` and `scan_sessions.unmatched_summary` | 30 minutes |
| Unmatched receipt aliases for debugging | Disabled by default in production | N/A |
| Aggregate match metrics | Logs/analytics counters | Standard retention |
| Full OCR response | Development only, behind explicit debug flag | Local/dev only |

If a production review queue is later needed, store normalized aliases and match metadata, not full receipt images. Any review queue must have a documented TTL and redaction policy before launch.

## Public Price Data

Kaggle/OpenIsraeli/portal data is public retail data, but import integrity still matters:

- store each import as an `import_snapshots` row,
- keep source metadata and row-count warnings,
- do not overwrite historical import audit records silently,
- treat product aliases as internal Meital decisions, not as source-provided truth.

## Rate Limiting

Use an in-memory token bucket for v1. It protects provider spend and accidental misuse; it is not a full abuse-prevention system.

| Endpoint | Default limit |
|---|---|
| `POST /api/scan` | Burst 10, refill 2/min/IP |
| `POST /api/chat-step` | Burst 60, refill 30/min/IP |
| `POST /api/share` | Burst 20, refill 5/min/IP |

Known limitations:

- resets on deploy,
- per-instance only,
- IP-based and NAT-sensitive.

Upgrade to Redis-backed limiting if abuse appears or if the app scales beyond one Railway instance.

## Provider Spend Caps

Spend caps are mandatory before enabling real OCR/LLM traffic.

| Provider | Purpose | Required control |
|---|---|---|
| OCR provider | Receipt extraction | Monthly hard cap or alert cap |
| Anthropic/LLM provider | Chat wording only | Monthly hard cap |
| Railway | Hosting/Postgres/Umami | Usage alerts |

The app should also fail closed: if OCR or LLM quota is exhausted, return `OCR_FAILED` or a graceful chat formatting fallback rather than retrying in a loop.

## Logs

Production logs may include:

- request ID,
- endpoint,
- status code,
- duration,
- import snapshot ID,
- product counts,
- matched/unmatched counts,
- match method distribution,
- error code.

Production logs must not include:

- image buffers or base64,
- full multipart bodies,
- full OCR response text,
- API keys, tokens, cookies, secrets,
- full LLM prompts/responses,
- raw receipt lines at `info` level.

Debug logs with OCR text are allowed only in local development and must be disabled in production.

## Sentry

Configure Sentry with:

- `beforeSend` stripping request bodies on `/api/scan`,
- breadcrumb scrubbing for image/OCR/LLM fields,
- no session replay in v1,
- no performance tracing unless explicitly enabled later,
- source maps for TypeScript stack traces.

Sentry breadcrumbs may include request ID, endpoint, error code, OCR latency, DB latency, and count-level match metrics.

## Israeli Privacy Considerations

Meital is designed around data minimization:

| Obligation | Implementation |
|---|---|
| Purpose limitation | Receipt data is used only for price comparison and share generation |
| Data minimization | Images are discarded; sessions are text-only and short-lived |
| Storage limitation | `scan_sessions` expire after 30 minutes |
| Security safeguards | TLS, EXIF stripping, magic-byte validation, secrets in Railway |
| User rights | No account and no durable user profile in v1 |
| Cross-border transfer | Current controlled OCR uses Google Vision; production arbitrary-receipt OCR/VLM policy must be documented before real traffic |

The current controlled OCR path uses Google Vision for exact code+price intake
evidence. That does not settle the production policy for arbitrary receipts or
diagnostic VLM extraction. Any production OCR/VLM provider change must document
privacy posture, spend caps, retention behavior, and benchmark evidence before
real traffic.

## Threat Model

| Threat | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Upload abuse drains OCR credits | Medium | High | Rate limit, spend caps, file validation |
| Malicious image exploits parser | Low | High | Magic bytes, `sharp`, dependency updates |
| Sentry/log leak of receipt data | Medium | Medium | Redaction hooks, no request bodies |
| Session ID guessing | Very low | Medium | UUID v4, 30-minute TTL |
| False product match creates bad financial claim | Medium | High | Conservative canonical/alias model, unmatched fallback |
| Import poisoning/stale data | Medium | Medium | Snapshot audit, freshness checks, row-count warnings |

## Security Headers

Set these headers before production:

```text
Strict-Transport-Security: max-age=31536000; includeSubDomains
X-Content-Type-Options: nosniff
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: camera=(self), geolocation=(), microphone=()
Content-Security-Policy-Report-Only: ...
```

Move CSP from report-only to enforcing after the happy path has no violations.

## Acceptance Criteria

- Non-image uploads are rejected by magic-byte checks.
- `exiftool` confirms uploaded test images lose GPS and device metadata.
- Receipt images are never present in Postgres, logs, Sentry, or temp files.
- `scan_sessions` expire after 30 minutes, expired reads return `SESSION_LOST`, and expired rows are purged.
- Production logs show count-level match metrics, not full receipt text.
- OCR provider privacy and spend-cap decisions are documented before real traffic.
