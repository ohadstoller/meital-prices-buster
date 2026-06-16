# Live Railway Smoke - 2026-06-17 - 335ddb6

## Deployment

- Project: `Meital` (`428884af-5dee-475e-ad1b-a258aa3add80`)
- Service: `web` (`ba0564ce-d5dd-4055-9fa6-b746003fabe5`)
- Environment: `production`
- Deployment: `d79dd70a-ee42-4f8c-b24e-32a68fe61cea`
- Commit deployed: `335ddb6`
- Live URL: `https://web-production-f564a.up.railway.app`
- Deployment status: `SUCCESS`

## Smoke Command

```bash
pnpm --dir web smoke:live -- --expect-live-price-comparison --browser
```

## Result

- `GET /api/health`: `200`
  - chains: `2`
  - stores: `2`
  - canonical products: `9`
  - source products: `18`
  - inactive product aliases: `9`
  - store prices: `16`
- `POST /api/scan`: `200`
  - session id returned
  - products: `5`
  - unmatched products: `0`
  - intake mode: `manual_seed_demo_without_ocr`
  - evidence status: `demo_only_not_ocr_or_live_proof`
  - `dbSeedRead=true`
  - `sourceCodeExactMatchingEnabled=true`
  - `activeAliasMatchingEnabled=false`
  - `fuzzyMatchingEnabled=false`
  - `ocrProviderConfigured=true`
  - `ocrProviderExecutionAllowed=false`
  - `storePricesAvailable=true`
  - `livePriceComparisonReady=true`
- `POST /api/chat-step`: `200`
  - products on page 0: `2`
  - total pages: `3`
- `POST /api/share`: `200`
  - content type: `image/png`
  - PNG bytes: `25778`
- Browser smoke:
  - homepage: `200`
  - upload entry point visible

## Safety Interpretation

This proves the deployed manual seed-demo path can use the verified exact-source first live price subset end to end. It does not prove real receipt/OCR acceptance, active aliases, fuzzy matching, broad source coverage, arbitrary receipt live proof, or client UAT readiness.
