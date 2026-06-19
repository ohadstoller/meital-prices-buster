# Runtime Matched Price Refresh Release Gate - 2026-06-19

## Scope

This slice refreshed only current official `store_prices` needed by runtime-matched
OCR rows that were already resolved to existing source products.

It did not write canonical products, source products, product aliases, runtime
candidate truth, or fuzzy matches.

## Pre-Refresh Blocker

The guarded runtime-candidate local API smoke initially returned:

- matched cheaper products: `0`
- unmatched rows: `8`
- blocker: `matched_source_price_missing`
- affected codes: `8410376037883`, `884912129512`, `7290119373048`

Evidence:

- [`local-runtime-candidate-price-missing-api-smoke-2026-06-19.json`](./local-runtime-candidate-price-missing-api-smoke-2026-06-19.json)

## Controlled Refresh

The strict refresh command used the pre-refresh scan response plus current
selected-store staging snapshot `23` / `2026-06-19`.

Results:

- accepted write rows: `5`
- rows written: `5`
- blocked rows: `0`
- post-write no-op rows: `5`
- latest controlled store-price count: `3,206`

Evidence:

- [`runtime-matched-store-price-refresh-dry-run-2026-06-19.json`](./runtime-matched-store-price-refresh-dry-run-2026-06-19.json)
- [`runtime-matched-store-price-refresh-write-2026-06-19.json`](./runtime-matched-store-price-refresh-write-2026-06-19.json)
- [`runtime-matched-store-price-refresh-postwrite-verify-2026-06-19.json`](./runtime-matched-store-price-refresh-postwrite-verify-2026-06-19.json)

## Evaluator Evidence

The DB source-of-truth evaluator accepts `2026-06-19` store-price dates only
when a controlled refresh report is supplied. Without that report, the existing
stale-price guard still fails closed.

Latest evaluator result:

- status: `blocked_db_source_of_truth_evaluator`
- false positives: `0`
- wrong canonical matches: `0`
- store-price proof: `verified_first_live_subset`
- store-price invalid reasons: `0`
- broad live proof: still blocked

Evidence:

- [`db-source-of-truth-evaluator-after-runtime-matched-price-refresh-2026-06-19.json`](./db-source-of-truth-evaluator-after-runtime-matched-price-refresh-2026-06-19.json)

## Local OCR/API/Browser Release Gate

Local mocks-off smoke was run with:

- `NEXT_PUBLIC_ENABLE_MOCKS=false`
- `RUNTIME_CANDIDATE_MATCHING_ENABLED=true`
- `RUNTIME_CANDIDATE_GUARDRAIL_ACCEPTED=true`

Result:

- Google Vision OCR attempted: `true`
- matched cheaper products: `1`
- unmatched rows: `7`
- share PNG generated: `true`
- browser upload -> chat -> reveal -> share final path: `/share`

Evidence:

- [`local-runtime-candidate-after-price-refresh-api-smoke-2026-06-19.json`](./local-runtime-candidate-after-price-refresh-api-smoke-2026-06-19.json)
- [`local-runtime-candidate-after-price-refresh-browser-smoke-2026-06-19.json`](./local-runtime-candidate-after-price-refresh-browser-smoke-2026-06-19.json)

Note: the passing browser smoke uses `http://localhost:3000`. The same local dev
server on `http://127.0.0.1:3000` hit a Next dev HMR/origin issue during
headless browser upload. API smoke passed on `127.0.0.1`; the browser release
evidence is therefore recorded against `localhost`.

## Still Blocked

- Broad arbitrary Hebrew receipt support.
- Unflagged/broad runtime fuzzy matching.
- Alias or DB truth writes from OCR labels.
- Customer-facing matches without safe identity and a strictly cheaper official
  comparison price.
- Railway live redeploy/smoke for this exact slice until deploy/auth/source
  path is available and refreshed.
