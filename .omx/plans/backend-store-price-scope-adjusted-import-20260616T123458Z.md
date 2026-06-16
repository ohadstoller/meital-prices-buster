# Backend Store-Price Scope-Adjusted Import Plan - 2026-06-16

## Lane

Strict.

## Decision

Adjust the first live store-price proof from 9 canonical products / 18 price rows to 8 canonical products / 16 price rows.

The excluded product is `cp_tnuva_white_cheese_5pct_250g`, because current Rami Levy store `055` PriceFull data is missing selected item code `7290000047621`.

The product remains in the seeded identity catalog. It is excluded only from the first store-price-backed live proof.

## Implementation Scope

- Update `docs/data/mvp-store-price-import-approval.json` with explicit `store_price_scope`.
- Update `web/scripts/db/import-mvp-store-prices.mjs` to filter store-price target rows from that explicit scope.
- Update importer tests for:
  - adjusted 16-row dry-run;
  - excluded product missing from files does not fail;
  - included product missing still fails closed.
- Run live dry-run.
- Run non-destructive write mode against Railway Postgres using the public Postgres URL from the Postgres service environment.
- Run verify-only mode.
- Run live smoke to ensure API sees store prices as data while live comparison remains blocked.

## Acceptance Criteria

- Dry-run passes with 16 target store-price rows.
- Write mode writes exactly 16 selected store-price rows and one portal import snapshot.
- Verify-only mode confirms 16 selected store-price rows, 0 missing rows, and 0 active seed aliases.
- `/api/health` reports `storePrices=16`.
- `POST /api/scan` reports `storePricesAvailable=true` and `livePriceComparisonReady=false`.
- No OCR, alias, fuzzy, API/frontend live-price promotion, or live proof gate is cleared.

## Exclusions

- No product replacement search beyond the documented exclusion.
- No active alias promotion.
- No fuzzy matching.
- No OCR benchmark acceptance.
- No frontend UI changes.
- No change to live price-comparison capability.
