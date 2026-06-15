# Backend Runtime API Integration Evidence — 2026-06-16

## Status

`manual_seed_demo_backend_frontend_smoke_passed`

This is an MVP proof-of-concept integration checkpoint, not a real OCR or live price-comparison proof.

## Implemented Scope

- Added a DB-backed runtime catalog read path over the client-owned Railway Postgres seed rows.
- Added conservative exact source-code matching for the 2-chain MVP seed rows.
- Kept active alias matching, fuzzy matching, OCR provider matching, and live price comparison disabled through explicit capability flags.
- Updated `POST /api/scan` to:
  - accept multipart uploads for future OCR,
  - validate uploaded image content type and size before accepting the request,
  - use a manual seed-demo adapter when no OCR/manual line input is supplied,
  - read the verified MVP catalog from Postgres,
  - persist `scan_sessions`.
- Updated `POST /api/chat-step` to page through persisted scan-session products.
- Updated `GET /api/health` to report DB configured/reachable/schema-ready state using the scan route's required tables and minimum MVP seed-row counts.
- Updated the frontend upload flow to keep the selected receipt file only in memory and send it to `/api/scan`.
- Added a real-backend Playwright config and smoke test with `NEXT_PUBLIC_ENABLE_MOCKS=false`.

## Capability Flags

| Capability | Status |
| --- | --- |
| DB seed read | enabled for the verified 2-chain seed rows |
| Exact source-code matching | enabled for seeded source codes only |
| Active alias matching | blocked |
| Fuzzy matching | blocked |
| OCR provider integration | blocked |
| Store-price row presence | reported as a data fact only |
| Store-price-backed comparison | blocked until the DB-backed evaluator and live-proof gates approve it, even after `store_prices` rows exist |
| Live proof | blocked |

## Verification

Local tests:

```bash
pnpm --dir web test -- runtime-matcher scan-session
```

Result: 92 files / 529 tests passed.

Typecheck:

```bash
pnpm --dir web exec tsc --noEmit
```

Result: passed.

Lint:

```bash
pnpm --dir web lint
```

Result: passed with one pre-existing generated MSW warning in `web/public/mockServiceWorker.js`.

Build:

```bash
pnpm --dir web build
```

Result: passed. `/api/scan`, `/api/chat-step`, `/api/health`, and `/api/share` are dynamic route handlers.

Railway Postgres live smoke:

```bash
railway run --project 428884af-5dee-475e-ad1b-a258aa3add80 --environment production --service Postgres -- ...
```

Sanitized result:

```json
{
  "catalogRows": 18,
  "pricedRows": 0,
  "products": 5,
  "unmatched": 0,
  "sessionReloaded": true,
  "reloadedProducts": 5
}
```

Real-backend browser smoke:

```bash
railway run --project 428884af-5dee-475e-ad1b-a258aa3add80 --environment production --service Postgres -- ...
```

The command ran `pnpm --dir web exec playwright test --config playwright.real-backend.config.ts e2e/real-backend-receipt-flow.spec.ts` with `NEXT_PUBLIC_ENABLE_MOCKS=false`.

Result: 1 Chromium test passed in 31.9 seconds.

Railway production deployment smoke:

```bash
railway up --project 428884af-5dee-475e-ad1b-a258aa3add80 --environment production --service web --detach -m "Deploy DB-backed manual MVP proof path with Suspense fixes"
```

Result: deployment `ee5c5047-1894-467d-8240-dc4e06a03559` reached `SUCCESS` for [`web-production-f564a.up.railway.app`](https://web-production-f564a.up.railway.app).

Live health smoke:

```json
{
  "configured": true,
  "reachable": true,
  "schemaReady": true,
  "requiredTablesReady": true,
  "seedReady": true,
  "seedCounts": {
    "chains": 2,
    "stores": 2,
    "canonicalProducts": 9,
    "sourceProducts": 18,
    "inactiveProductAliases": 9,
    "storePrices": 0
  }
}
```

Live `/api/scan` smoke with an ignored local receipt image returned 5 manual seed-demo products, `ocrAttempted=false`, `livePriceComparisonReady=false`, and the expected OCR/alias/fuzzy/price blockers. Live `/api/chat-step` reloaded the persisted session with page 0, 2 products, and 3 total pages.

Live browser smoke against the Railway URL uploaded the ignored local receipt image through the UI and reached `/chat` with `MVP proof receipt`, `5 מוצרים`, `₪0.00`, and `חלב תנובה 3% 1 ליטר` visible.

## Non-Claims

- This does not prove real OCR.
- This does not prove Google Vision integration.
- This does not prove Tesseract OCR extraction quality.
- This does not accept local receipt images as source evidence.
- This does not activate aliases.
- This does not run broad fuzzy matching.
- This does not prove price-comparison correctness. `store_prices` row presence alone must not enable `livePriceComparisonReady`.
- This does not clear the 52-case gold-set evaluator/live-proof gates.

## Next Gate

To move from demo integration to product proof:

1. Import or verify real `store_prices` rows for the selected 2-chain MVP products.
2. Run the source-of-truth evaluator against the DB-backed matcher and the 52-case gold set.
3. Keep alias promotion blocked unless the evaluator proves 0 false positives and the documented source-review gates allow promotion.
4. Add Google Vision credentials and run the OCR benchmark before allowing image-derived OCR lines to feed matching.
