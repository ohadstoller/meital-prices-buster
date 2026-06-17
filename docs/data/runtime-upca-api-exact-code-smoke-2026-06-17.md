# Runtime UPC-A API Exact-Code Smoke - 2026-06-17

## Scope

This records the runtime/API exact-code validation after the expanded UPC-A seed, store-price import, and evaluator rerun.

It validates that the API can match `884912129512` against the DB-backed runtime catalog and return real selected-store prices. It does not validate image OCR, OCR parser acceptance, alias activation, fuzzy matching, broad live proof, or arbitrary receipt readiness.

## Verification

Commands:

```bash
pnpm --dir web exec vitest run src/app/api/scan/__tests__/route.test.ts src/lib/backend/__tests__/runtime-matcher.test.ts --pool=forks --maxWorkers=1
DATABASE_URL="<Railway Postgres DATABASE_PUBLIC_URL>" DATABASE_SSL_INSECURE=true pnpm exec tsx -e "<direct POST /api/scan route smoke with manual line 884912129512>"
```

Results:

| Check | Result |
| --- | --- |
| Target line | `884912129512` / `26.90` |
| API status | `200` |
| Matched product | `דגני בוקר קוקו פבלס 311 גרם` |
| Match type | `barcode` |
| Paid price | `26.90` |
| Fair price | `21.90` |
| Difference | `5.00` |
| Cheapest chain | `rami_levy` |
| Unmatched count | `0` |
| Active alias matching | `false` |
| Fuzzy matching | `false` |
| Store prices available | `true` |
| Live price comparison flag | `true` for the controlled exact-code subset |

The route response still recorded:

- `intake.mode`: `manual_request_lines`
- `intake.evidenceStatus`: `demo_only_not_ocr_or_live_proof`
- OCR/provider blockers remain present.

## Decision

Runtime/API exact-code matching is ready for the UPC-A bridge.

Next gate: run Google Vision OCR/parser overlap against the local receipt fixtures and prove whether any image path emits `884912129512` with a parseable price.
