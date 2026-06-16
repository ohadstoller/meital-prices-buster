# Runtime Live Price Comparison Evidence - 2026-06-17

## Scope

This slice promotes only the first verified runtime price-comparison path:

- exact seeded source-code matches only;
- verified `store_prices` rows loaded through the MVP runtime catalog;
- cheapest priced row selected inside one canonical product group;
- unpriced exact source matches excluded from financial math as unmatched;
- matched-only summary totals.

It does not activate aliases, enable fuzzy matching, accept OCR benchmark proof, expand source coverage, import more prices, or declare live proof ready.

## Implemented Changes

- `web/src/lib/backend/runtime-matcher.ts`
  - adds an explicit `enableLivePriceComparison` input gate;
  - uses cheapest verified catalog price only when the gate is enabled;
  - keeps old no-diff behavior when the gate is disabled;
  - fails closed to unmatched when an exact source-code match has no price while the gate is enabled;
  - adds matched/unmatched paid totals and uses matched paid total as the `frayerTaxPct` denominator.
- `web/src/app/api/scan/route.ts`
  - opts the DB-backed manual/OCR exact-code path into the first live price subset.
- `web/src/types/api.ts`
  - exposes optional matched/unmatched total fields without breaking the existing frontend fields.
- `web/src/lib/server/mvp-catalog-repository.ts`
  - rehydrates persisted sessions with the same matched-only percentage math.
- `web/scripts/smoke/live-railway-smoke.mjs`
  - replaces the old hardcoded `livePriceComparisonReady=false` assertion with an explicit `--expect-live-price-comparison` option.

## Safety Gates Preserved

- `activeAliasMatchingEnabled=false`
- `fuzzyMatchingEnabled=false`
- OCR output remains `ocr_output_test_only_not_benchmark_accepted`
- Receipt-image evidence remains blocked until OCR benchmark/parser acceptance
- The live comparison path is first-subset-only and records `live_price_comparison_first_subset_only_no_live_proof`
- Products without verified prices do not affect `paidTotal`, `fairTotal`, `frayerTax`, `frayerTaxPct`, or top outliers

## Verification

- `pnpm --dir web exec vitest run src/lib/backend/__tests__/runtime-matcher.test.ts src/app/api/scan/__tests__/route.test.ts src/lib/server/__tests__/mvp-catalog-repository.test.ts src/lib/server/__tests__/mvp-catalog-repository-sessions.test.ts --pool=forks --maxWorkers=1` -> 4 files, 19 tests passed
- `pnpm --dir web test` -> 103 files, 580 tests passed
- `pnpm --dir web exec tsc --noEmit` -> passed
- `pnpm --dir web lint` -> passed with the existing `web/public/mockServiceWorker.js` unused-disable warning
- `pnpm --dir web build` -> passed
- `git diff --check` -> passed
- Railway deployment `d79dd70a-ee42-4f8c-b24e-32a68fe61cea` -> `SUCCESS`
- `pnpm --dir web smoke:live -- --expect-live-price-comparison --browser` -> passed against `https://web-production-f564a.up.railway.app`; evidence in [`live-railway-smoke-2026-06-17-335ddb6.md`](./live-railway-smoke-2026-06-17-335ddb6.md)

## Decision

The runtime can now compute live price comparison for exact-source products covered by the verified 16-row first live subset. This is enough for an end-to-end proof-of-concept path using the manual seed-demo and exact-code OCR output, but it is still not a broad production matcher, not OCR benchmark acceptance, and not a live-proof claim for arbitrary receipts.
