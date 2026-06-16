# Backend Price Readiness Batch Context - 2026-06-16

## Task Statement

Move the MVP backend from seeded identity/demo matching toward real store-price-backed comparison for the locked Shufersal + Rami Levy proof scope.

## Desired Outcome

Enable a later full E2E flow where OCR/manual receipt lines can resolve to seeded products and compare paid receipt prices against real DB-backed selected-store prices.

## Known Facts / Evidence

- Railway Postgres is online and seeded with 2 chains, 2 stores, 9 canonical products, 18 source products, 9 inactive aliases, 0 active aliases, 0 store prices, and 1 import snapshot.
- Runtime exact source-code matching works for the manual seed-demo path.
- Google Vision OCR is configured and executes in the guarded test-only path, but OCR output is not benchmark accepted and does not currently produce matched products.
- `web/scripts/db/import-mvp-store-prices.mjs` already performs a fail-closed live portal dry-run/write/verify flow.
- Fresh dry-run on 2026-06-16 still fails before any DB write because current Rami Levy store `055` is missing selected item code `7290000047621`.

## Constraints

- Prefer missing matches over false product or price claims.
- Do not write partial `store_prices` under the existing 18-row successor approval.
- Do not activate aliases, enable fuzzy matching, clear OCR gates, or promote live proof from price-row presence alone.
- Keep frontend and Railway deployment intact unless a later API/UI promotion slice explicitly changes them.
- Preserve unrelated existing dirty docs/archive files.

## Unknowns / Open Questions

- Whether `7290000047621` is temporarily unavailable in Rami Levy store `055`, permanently unavailable, or shifted to another file/store.
- Whether the MVP live proof should exclude the missing product, replace it with another product, switch the Rami Levy store, or remain blocked.
- Whether the first live price-comparison proof needs all 9 seeded canonical products or can safely start with the 8 currently complete price-covered products.

## Likely Codebase Touchpoints

- `web/scripts/db/import-mvp-store-prices.mjs`
- `docs/data/mvp-store-price-import-approval.json`
- `docs/data/mvp-canonical-seed-fixture.json`
- `docs/data/mvp-source-resolution-evidence.json`
- `docs/data/mvp-store-price-import-2026-06-16.md`
- `docs/STATUS.md`
- Later: runtime matcher, evaluator, API response contract, frontend summary rendering, live smoke automation.
