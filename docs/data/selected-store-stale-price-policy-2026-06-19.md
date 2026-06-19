# Selected-Store Stale-Price Policy

Date: 2026-06-19

Machine-readable report: [`selected-store-stale-price-policy-2026-06-19.json`](./selected-store-stale-price-policy-2026-06-19.json)

## Decision

The 4 selected-store current price rows that are missing from the latest official staging snapshot are retained for audit/history and excluded from runtime current-price evidence.

No DB row is deleted, retired, refreshed, or rewritten in this slice.

## Current Rows

The policy report classifies all 4 stale rows as runtime-ineligible:

- `7290000345048` - Shufersal `179` - תה ויסוצקי 74 - 125 גרם
- `7290005996740` - Shufersal `179` - סלמי פפרוני 300 גרם
- `7290014749887` - Shufersal `179` - שניצל דק קריספי קלאסי720
- `8801055709458` - Shufersal `179` - נסקפה קפוצינו קרמל170גר

## Runtime Behavior

Runtime loaders already require store prices to match the latest completed official portal staging snapshot, as documented in [`selected-store-stale-price-runtime-guard-2026-06-19.md`](./selected-store-stale-price-runtime-guard-2026-06-19.md).

That means these retained rows are audit data only. They cannot support a customer-facing cheaper finding unless a future official-source refresh imports a current row and the evaluator passes.

## Remaining Blocker

The store-price refresh queue still needs a DB-mode rerun with `DATABASE_URL`/Railway DB access so full `storePriceRefreshRows` are materialized. Do not refresh prices from aggregate drift counts alone.

## Safety

This policy report is read-only. It does not write canonical products, source products, store prices, aliases, fuzzy matches, evaluator proof, OCR proof, Railway state, or live-proof status.
