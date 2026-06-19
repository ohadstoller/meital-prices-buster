# Selected-Store Review Queues

Date: 2026-06-19

Input: [`selected-store-staging-drift-report-2026-06-19.json`](./selected-store-staging-drift-report-2026-06-19.json), generated from selected-store staging snapshot `23`.

Machine-readable report: [`selected-store-review-queues-2026-06-19.json`](./selected-store-review-queues-2026-06-19.json)

## Result

The review-queue report is read-only and blocked. It writes no canonical products, source products, store prices, aliases, fuzzy matches, or live-proof state.

Counts:

- source-expansion review candidates: `14`
- source-expansion candidates with identity risks: `14`
- source-expansion candidates import-approved by this report: `0`
- store-price refresh reason signals: `3`
- store-price refresh rows with row details in the sampled drift artifact: `0`
- stale current-price rows with details: `4`

## Queues

### Source-Expansion Review

All 14 two-store missing global-code candidates remain review-only. Every candidate has both:

- normalized-name disagreement
- quantity-unit disagreement

This blocks controlled import until source review explicitly accepts or rejects the identity differences and a later evaluator/import gate is defined.

### Store-Price Refresh Review

The upstream drift report contains three store-price refresh signals:

- `price_changed`
- `unit_price_changed`
- `missing_current_selected_store_price`

The row details are not materialized in the checked-in sampled drift JSON, so this queue is blocked with `store_price_refresh_row_details_require_db_mode_report_materialization`. The drift report tooling now emits full `reviewQueues.storePriceRefreshRows` when rerun in DB mode; that rerun must happen before any price refresh write is considered.

### Stale Current-Price Review

The report includes all 4 imported selected-store current prices missing from the latest staging snapshot. These require a stale-price or retirement policy decision before any write:

- `7290000345048` - Shufersal `179` - תה ויסוצקי 74 - 125 גרם
- `7290005996740` - Shufersal `179` - סלמי פפרוני 300 גרם
- `7290014749887` - Shufersal `179` - שניצל דק קריספי קלאסי720
- `8801055709458` - Shufersal `179` - נסקפה קפוצינו קרמל170גר

## Capability Flags

All capability flags remain false:

- no canonical/source writes
- no store-price writes
- no alias activation
- no fuzzy matching
- no live-proof promotion

## Next Tasks

- Source-review the 14 identity-risked two-store candidates.
- Rerun the DB-mode staging drift report when a `DATABASE_URL`/Railway DB env is available, so the store-price refresh row details are materialized.
- Define stale-price retention/retirement behavior for imported rows missing from latest selected-store staging.
