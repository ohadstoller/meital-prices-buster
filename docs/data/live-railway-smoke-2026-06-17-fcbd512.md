# Live Railway Smoke - 2026-06-17 - fcbd512

## Scope

Live smoke after manual client-owned Railway deploy of commit `fcbd512` to the `web` service.

- Project: `Meital`
- Service: `web`
- Deployment: `3673d6dc-477f-4995-817d-28959a788d96`
- URL: `https://web-production-f564a.up.railway.app`

This smoke validates the existing DB-backed manual seed-demo path only. It does not validate OCR benchmark acceptance, OCR-derived live proof, alias activation, fuzzy matching, or the planned UPC-A fixture expansion.

## Command

```bash
pnpm --dir web smoke:live -- --expect-live-price-comparison
```

## Result

- `/api/health`: `200`
- Seed counts:
  - chains: `2`
  - stores: `2`
  - canonical products: `9`
  - source products: `18`
  - inactive product aliases: `9`
  - store prices: `16`
- `/api/scan`: `200`
  - products: `5`
  - unmatched: `0`
  - intake mode: `manual_seed_demo_without_ocr`
  - `livePriceComparisonReady`: `true`
- `/api/chat-step`: `200`
  - products returned: `2`
  - total pages: `3`
- `/api/share`: `200`
  - content type: `image/png`
  - bytes: `25778`

## Gates

- Active aliases remain blocked.
- Fuzzy matching remains blocked.
- OCR output remains test-only until benchmark/parser/source gates pass.
- UPC-A source-code support is deployed, but the accepted UPC-A candidate is not imported yet.
- The next lane remains the approved UPC-A seed fixture expansion implementation.
