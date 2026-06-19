# Store-Price Canonical Cache Consistency - 2026-06-19

## Result

The `store_prices.canonical_product_id` cache is now treated as verified derived data for the current controlled MVP lane. No DB writes or schema changes were needed in this slice because the existing evaluator and readiness report already fail closed on canonical-cache drift.

## Existing Verification

- `web/scripts/db/evaluate-mvp-source-of-truth.ts` loads latest `store_prices` rows and compares `store_prices.canonical_product_id` against the expected canonical product derived from inactive global barcode aliases.
- `web/scripts/db/report-mvp-store-price-readiness.mjs` also reports `canonicalCacheMismatches` for store-price readiness.
- `web/src/lib/backend/__tests__/db-source-of-truth-evaluator.test.ts` has a regression case that invalidates the evaluator on canonical-cache mismatch.
- Latest Railway DB evaluator evidence in [`db-source-of-truth-evaluator-after-name-cleanup-pesek-alias-activation-2026-06-19.json`](./db-source-of-truth-evaluator-after-name-cleanup-pesek-alias-activation-2026-06-19.json) reports `storePriceProof.counts.canonicalCacheMismatches=0`.

## Boundary

This does not promote broad live proof. It only closes the stale TODO that asked for consistency verification before runtime price reads depend on cached canonical IDs.
