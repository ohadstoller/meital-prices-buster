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
- store-price refresh rows with row details: `2`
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

The row details are now materialized from the DB-mode drift report. They remain review-only and write-blocked:

- `7290000000138` - Rami Levy `055` - בטטה: current imported price/unit price `6.90`, latest staged price/unit price `7.60`.
- `7290000047621` - Shufersal `179` - גבינה לבנה 5% 250ג תנובה: imported source row exists, but current selected-store price is missing; latest staged price `5.87`, unit price `2.35`.

A later controlled store-price refresh slice consumed these rows in [`selected-store-price-refresh-2026-06-19.md`](./selected-store-price-refresh-2026-06-19.md). Final state: the Rami Levy `7290000000138` row is current at `7.60`; the Shufersal `7290000047621` row remains blocked because its canonical key is excluded from the first live store-price proof subset. This report still does not approve store-price writes by itself.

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
- Keep the controlled store-price refresh slice as the enforcement path for future materialized refresh rows; it must continue blocking excluded canonical keys and must not write from aggregate reason counts.
- Keep stale imported current prices retained for audit and excluded from runtime current-price evidence unless a later retirement/refresh policy changes that behavior.
