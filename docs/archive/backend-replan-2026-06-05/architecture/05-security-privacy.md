# 05 — Security & Privacy

**Parent:** [00-overview.md](./00-overview.md)

---

## File Validation Pipeline

Every upload to `POST /api/scan` passes through this server-side validation pipeline before any processing occurs:

```
Multipart form data received
    |
    v
1. Size check: reject if > 10 MB
    |  --> 413 FILE_TOO_LARGE
    v
2. Magic-byte sniff: read first 16 bytes
    |  JPEG: FF D8 FF
    |  PNG:  89 50 4E 47 0D 0A 1A 0A
    |  HEIC: offset 4-8 = "ftyp" + "heic"|"heix"|"mif1"
    |  --> 415 INVALID_FILE_TYPE if no match
    v
3. EXIF strip (via sharp):
    |  sharp(buffer).rotate().toBuffer()
    |  Removes: GPS coordinates, device serial, timestamps,
    |           camera model, thumbnail, all EXIF/XMP/IPTC metadata
    |  Preserves: pixel data, orientation (auto-rotated)
    v
4. Pass clean buffer to OCR provider
    |
    v
5. Discard buffer immediately after OCR response
    |  buffer = null; // explicit dereference for GC
    |  No disk write, no DB write, no log write
    v
6. Return structured response (text only, no image data)
```

### HEIC Support Contingency

HEIC files are common from iOS cameras. The magic-byte allowlist above includes HEIC (`ftyp` + `heic`/`heix`/`mif1`). However, server-side HEIC processing depends on `libheif` being available in the Railway Nixpacks build environment.

**Risk:** `libheif` may not be available by default on Railway Nixpacks. If `sharp` cannot decode HEIC on Railway:

- **Fallback:** Client-side HEIC-to-JPEG conversion using `<canvas>` (or the `heic2any` npm package) before upload. The server then receives JPEG only.
- **Validation task (week 2):** Deploy a test image to Railway and verify `sharp(heicBuffer).toBuffer()` succeeds. If it fails, implement the client-side conversion in the upload picker component.

### Why magic-byte over MIME type

The `Content-Type` header from multipart uploads is client-controlled and trivially spoofed. Magic bytes are intrinsic to the file content. A `.js` file renamed to `.jpg` will fail the magic-byte check even if the browser sends `Content-Type: image/jpeg`.

### sharp for EXIF stripping

`sharp` (libvips wrapper) is already a common dependency for Next.js image optimization. Using it for EXIF stripping adds no new dependencies. The `.rotate()` call applies EXIF orientation before stripping, so the image is correctly oriented for OCR.

---

## In-Memory Rate Limiting

### Implementation

Token bucket algorithm, keyed by client IP, stored in a `Map<string, TokenBucket>` in Node.js process memory.

```typescript
interface TokenBucket {
  tokens: number;       // Current tokens (starts at BUCKET_SIZE)
  lastRefill: number;   // Timestamp of last refill calculation
}

// Configuration
const BUCKET_SIZE = 10;           // Max burst capacity
const REFILL_RATE = 2;            // Tokens per minute
const CLEANUP_INTERVAL = 300_000; // Clean stale entries every 5 min
```

### Documented Limitations

1. **Lost on deploy.** Railway's zero-downtime deploy spins up a new process. All token buckets reset. An attacker who knows the deploy schedule could time bursts.
2. **Per-instance only.** If the app scales to multiple instances (Railway auto-scaling), each instance has its own bucket map. An attacker could spread requests across instances.
3. **IP-based.** Users behind the same NAT/VPN share a bucket. Corporate offices may hit limits faster.

### Mitigation for Limitations

- **Provider spend caps** are the financial backstop (see below). Even if rate limiting fails completely, Anthropic and Zhipu hard caps prevent runaway costs.
- **Deploy timing** is unpredictable (triggered by git push), making it hard to exploit systematically.
- **Scaling** is not expected for v1 (single instance handles <100 concurrent users).

### Upgrade Path

If abuse is detected, add Redis-backed rate limiting:
1. Add Railway Redis service (~$0-5/mo)
2. Replace `Map<string, TokenBucket>` with Redis `INCR` + `EXPIRE` pattern
3. Estimated effort: 1 day (the rate-limit middleware interface stays the same)

---

## Receipt Image Lifecycle

```
                    CLIENT                          SERVER
                    ------                          ------
User selects image    |
                      |---> multipart upload ------->|
                      |                              | Validate (magic bytes, size)
                      |                              | Strip EXIF (sharp)
                      |                              | Send buffer to GLM OCR
                      |                              | Receive OCR text response
                      |                              | Discard buffer (null)
                      |                              |
                      |<--- JSON response (text) <---|
                      |
Client displays text  |
```

**At no point is the image:**
- Written to the filesystem
- Stored in the database
- Cached in Redis or any persistent store
- Included in log output (pino redaction rules)
- Sent to Sentry (breadcrumb scrubbing configured)
- Retained after the API response returns

The image exists in Node.js heap memory for the duration of the request (~3-8 seconds). After `buffer = null`, it becomes eligible for garbage collection.

---

## Israeli Privacy Law Compliance

### Amendment 13 (2018) to the Privacy Protection Law (1981)

Israel's privacy framework is modeled on EU GDPR principles. Key obligations relevant to this app:

| Obligation | How Meital Complies |
|------------|-------------------|
| **Data minimization** | Receipt images never persisted. Only extracted text (product names, prices) is used. |
| **Purpose limitation** | Data processed only for price comparison. No profiling, no marketing. |
| **Storage limitation** | Scan sessions expire in 30 minutes. No user data retained long-term. |
| **Data subject rights** | No PII stored = no data to access, correct, or delete. Anonymous by design. |
| **Security measures** | HTTPS (Railway TLS), EXIF stripping, rate limiting, provider API keys stored as secrets. |
| **Cross-border transfer** | OCR data sent to Zhipu (China). Privacy posture decision deferred to week 2. Gemini (Google, US/EU) is the fallback. |
| **Breach notification** | No PII to breach. Price data is public. The only breach surface is API keys, mitigated by Railway secret management. |

### Privacy posture for OCR (deferred decision)

The GLM OCR call sends the receipt image to Zhipu's servers in China. Receipt images contain:
- Product names and prices (public data)
- Store name and address (public data)
- Date and time of purchase (low sensitivity)
- No name, no payment card, no phone number (Israeli receipts don't include these)

**Risk assessment:** Low. Receipt images contain minimal PII. The sensitive data (GPS location) is stripped via EXIF removal before the image leaves the server.

**Decision options (week 2):**
1. Accept Zhipu (China) for OCR — lowest cost
2. Use Gemini Flash (Google, US/EU) — higher cost, more familiar jurisdiction
3. Dual-provider: try GLM first, fall back to Gemini on quality issues

---

## Provider Spend Caps

The financial failsafe against abuse, cost overruns, or rate-limit bypass.

| Provider | Console URL | Hard Cap | What Happens When Exceeded |
|----------|-----------|----------|---------------------------|
| Anthropic | console.anthropic.com | $50/month | API returns 429 (rate limited) |
| Zhipu | open.bigmodel.cn | ~$30/month equivalent | API returns error |
| Railway | railway.app | Usage alerts at $30, $50 | Email notification; does not auto-scale beyond plan |

These caps are set in the provider consoles, not in the app code. They are the backstop of last resort — if rate limiting fails, if the app has a bug that loops API calls, the hard caps prevent financial damage.

---

## Bot Protection

### v1: No dedicated bot protection

The upload endpoint (`POST /api/scan`) is publicly accessible without authentication. Protection relies on:
1. File validation (rejects non-images)
2. In-memory rate limiting (10 requests/burst, 2/minute sustained per IP)
3. Provider spend caps (hard monthly limits)

### Phase 2: Trigger conditions for adding Turnstile/hCaptcha

Add bot protection (Cloudflare Turnstile recommended — free, invisible) if any of these conditions occur:
- Sustained traffic from automated sources (detected via `User-Agent` patterns or request timing)
- Rate-limit buckets exhausted across >10 IPs simultaneously
- Provider spend approaching hard caps without corresponding legitimate traffic in Umami
- Sentry shows elevated error rates from specific IP ranges

**Estimated effort to add Turnstile:** 0.5-1 day (invisible challenge on the upload form, token verified server-side).

---

## Threat Model: Top 5 Realistic Attacks

### 1. Upload endpoint abuse (scraping/DoS)

**Attack:** Automated POST requests to `/api/scan` with valid images to exhaust OCR API credits or overload the server.

**Likelihood:** Medium (endpoint is public, no auth)

**Mitigation:**
- In-memory rate limiting (10 burst, 2/min sustained)
- File validation rejects non-images
- Provider spend caps as financial backstop
- **Residual risk:** Attacker with many IPs can bypass per-IP limit. Spend caps are the last line.

### 2. Malicious file upload

**Attack:** Upload a crafted file that exploits vulnerabilities in `sharp` (libvips) or the OCR API.

**Likelihood:** Low (sharp/libvips are heavily fuzzed; OCR API is a remote service)

**Mitigation:**
- Magic-byte validation rejects non-image files
- `sharp` processes the image in a sandboxed C library (libvips), not in the Node.js event loop
- Keep `sharp` updated (dependabot/renovate)
- **Residual risk:** Zero-day in libvips. Mitigated by rapid patching culture.

### 3. Sentry data leak

**Attack:** Sentry breadcrumbs inadvertently log image bytes, OCR text containing sensitive data, or internal API keys.

**Likelihood:** Low-Medium (common mistake in Sentry integrations)

**Mitigation:**
- Configure Sentry `beforeBreadcrumb` hook to redact: image data, request bodies on `/api/scan`, any field containing "key", "token", "password"
- Configure Sentry `beforeSend` hook to strip request body from error events
- Test: deliberately throw an error during scan and verify Sentry event contains no image data

### 4. Session hijacking

**Attack:** Attacker guesses or brute-forces a `sessionId` (UUID) to access another user's scan results.

**Likelihood:** Very Low (UUID v4 has 2^122 possible values)

**Mitigation:**
- Sessions expire in 30 minutes
- Session data contains only product comparisons (no PII)
- No authentication = no privilege escalation
- **Residual risk:** Essentially zero. UUID collision probability is negligible.

### 5. DNS/TLS attacks

**Attack:** DNS spoofing or TLS downgrade to intercept receipt images in transit.

**Likelihood:** Very Low (Railway handles TLS, HSTS is enforced)

**Mitigation:**
- Railway provisions TLS certificates automatically (Let's Encrypt)
- Force HTTPS redirect (Railway default)
- Consider adding `Strict-Transport-Security` header in Next.js middleware
- **Residual risk:** None beyond standard web application risk.

---

## Security Headers

Configure in `next.config.js` or Next.js middleware:

```typescript
const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-XSS-Protection', value: '0' },  // Disabled; CSP is the modern replacement (see CSP section below)
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
  { key: 'Permissions-Policy', value: 'camera=(self), microphone=(), geolocation=()' },
  // CSP configured separately — see CSP section below
];
```

### Content Security Policy (CSP) — TODO

> To be defined during the buffer week. CSP must allow:
> - Umami analytics script (`analytics.meital.app`)
> - Sentry SDK (`*.ingest.sentry.io`)
> - Inline styles (Tailwind CSS generates these; may need `'unsafe-inline'` or a nonce-based approach)
> - `blob:` URLs for share PNG download (`URL.createObjectURL`)
> - GLM/Anthropic API calls (if made client-side — currently server-only, so not needed)
>
> **Approach:** Start with `Content-Security-Policy-Report-Only` to detect violations without breaking functionality, then promote to enforcing after one week of clean reports.

```typescript
// Placeholder — do not ship without testing
// const cspHeader = "default-src 'self'; script-src 'self' https://analytics.meital.app; ..."
```

---

## Acceptance Criteria

- [ ] File upload validation rejects: >10MB files, non-image files (PDF, JS, text), files with spoofed Content-Type
- [ ] EXIF data is stripped: upload a JPEG with GPS metadata, verify it's absent after processing (test with `exiftool`)
- [ ] Receipt image buffer is dereferenced after OCR response (verified via code review)
- [ ] Rate limiting works: 11th request within burst window returns 429 with correct headers
- [ ] Sentry event from a scan error contains no image data (manual test)
- [ ] Security headers are present on all responses
- [ ] Provider spend caps are configured in Anthropic and Zhipu consoles
- [ ] `.env.example` contains no real secrets
- [ ] `sharp` is at latest version (check for known CVEs)
