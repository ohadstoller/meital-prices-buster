# Selected-Store Price Refresh

Date: 2026-06-19

Plan artifacts:

- [`../../.omx/plans/prd-controlled-store-price-refresh-20260619T125434Z.md`](../../.omx/plans/prd-controlled-store-price-refresh-20260619T125434Z.md)
- [`../../.omx/plans/test-spec-controlled-store-price-refresh-20260619T125434Z.md`](../../.omx/plans/test-spec-controlled-store-price-refresh-20260619T125434Z.md)

Machine-readable evidence:

- [`selected-store-price-refresh-write-2026-06-19.json`](./selected-store-price-refresh-write-2026-06-19.json)
- [`selected-store-price-refresh-postwrite-verify-2026-06-19.json`](./selected-store-price-refresh-postwrite-verify-2026-06-19.json)
- [`db-source-of-truth-evaluator-after-selected-store-price-refresh-2026-06-19.json`](./db-source-of-truth-evaluator-after-selected-store-price-refresh-2026-06-19.json)

## Result

The controlled refresh path now consumes only materialized store-price refresh rows from [`selected-store-review-queues-2026-06-19.json`](./selected-store-review-queues-2026-06-19.json). It does not write from aggregate drift counts.

Final post-write verification:

- materialized refresh rows: `2`
- existing current/no-op rows: `1`
- accepted write rows on the final rerun: `0`
- blocked rows: `1`
- rows written on the final rerun: `0`

## Row Decisions

| Row | Decision | Evidence |
| --- | --- | --- |
| Rami Levy `055` / `7290000000138` / בטטה | `accepted_existing_row_already_current` | Current latest-snapshot price is now `7.60`; canonical key `cp_catalog_7290000000138`. |
| Shufersal `179` / `7290000047621` / גבינה לבנה 5% 250ג תנובה | `blocked_no_write` | Canonical key `cp_tnuva_white_cheese_5pct_250g` is excluded from the approved first live store-price proof subset. |

## Evaluator

The DB source-of-truth evaluator exits successfully after the final state:

- status: `blocked_db_source_of_truth_evaluator`
- store-price proof: `verified_first_live_subset`
- false positives: `0`
- wrong canonical matches: `0`
- excluded store prices found: `0`
- total `store_prices`: `3201`

The evaluator still keeps broad live proof blocked:

- fuzzy matching remains disabled
- broad OCR/live proof remains blocked
- some barcode/gold-set cases remain unresolved
- evaluator remains read-only and does not approve broad promotion

## Correction During This Slice

An initial refresh attempt accepted the Shufersal cheese row because DB barcode-alias evidence resolved a canonical product. The evaluator rejected that state because the canonical key is explicitly excluded from the first live price proof subset. The inserted Shufersal `2026-06-19` price row was removed, and the refresh script now blocks excluded canonical keys before write.

## Safety

This slice wrote no canonical products, source products, aliases, fuzzy state, OCR state, or live-proof promotion. The final refresh command wrote no additional rows because the only allowed refresh row was already current and the excluded row stayed blocked.
