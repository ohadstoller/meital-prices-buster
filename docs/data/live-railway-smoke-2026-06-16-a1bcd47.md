# Live Railway Smoke — 2026-06-16

## Deployment

- Railway project: `Meital`
- Environment: `production`
- Service: `web`
- Public URL: `https://web-production-f564a.up.railway.app`
- Git commit deployed: `a1bcd47`
- Railway deployment id: `b40b53c2-564c-4143-8df7-0b3a4c15e9ba`
- Railway deployment status: `SUCCESS`

## Live Smoke Results

- `GET /`: `200`
- `GET /api/health`: `200`
  - database configured: `true`
  - database reachable: `true`
  - schema ready: `true`
  - seed ready: `true`
  - seed counts: 2 chains, 2 stores, 9 canonical products, 18 source products, 9 inactive aliases, 0 store prices
- `POST /api/scan`: `200`
  - session id returned
  - products returned: 5
  - unmatched products returned: 0
  - intake mode: `manual_seed_demo_without_ocr`
  - OCR attempted: `false`
- `POST /api/chat-step`: `200`
  - products returned on page 0: 2
  - total pages: 3
- `POST /api/share`: `200`
  - content type: `image/png`
  - PNG signature valid
  - PNG bytes: 25,977

## Capability Flags Observed Live

- `dbSeedRead=true`
- `sourceCodeExactMatchingEnabled=true`
- `activeAliasMatchingEnabled=false`
- `fuzzyMatchingEnabled=false`
- `ocrProviderConfigured=false`
- `ocrProviderExecutionAllowed=false`
- `storePricesAvailable=false`
- `livePriceComparisonReady=false`

## Interpretation

The deployed Railway app has a working DB-backed manual seed-demo proof path. It is not the full OCR/live-price MVP yet because OCR is not configured on Railway, store-price rows are still absent, and live price comparison remains blocked.
