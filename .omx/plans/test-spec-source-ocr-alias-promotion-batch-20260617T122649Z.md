# Test Spec: Source/OCR/Alias Promotion Queue Batch

## Target Commands

- `pnpm --silent --dir web backend:mvp-e2e-promotion-queue`
- `jq empty docs/data/mvp-e2e-promotion-queue-2026-06-17.json`
- `pnpm --dir web exec vitest run src/lib/__tests__/mvp-e2e-promotion-queue-report-cli.test.ts --pool=forks --maxWorkers=1`
- `pnpm --dir web exec tsc --noEmit`
- `pnpm --dir web test`
- `pnpm --dir web lint`
- `pnpm --dir web smoke:live -- --receipt /Users/ohadstoller/Development/meital-prices-buster/receipts/receipt-sample-20260610-05-rami-levy-long-327.jpg --expect-ocr --expect-live-price-comparison --expect-products 2 --expect-unmatched 7 --browser`

## Required Assertions

- The promotion queue artifact is `mvp_e2e_promotion_queue_report`.
- Current status is blocked-valid, not accepted/promoted.
- Source import readiness keeps DB writes and store-price imports false.
- OCR benchmark readiness keeps runtime-feed and parser acceptance false.
- Alias evaluator prep keeps auto-accept, activation, runtime matching, fuzzy matching, and DB writes false.
- Live proof remains controlled-fixture-only; broad/arbitrary receipt proof remains false.
- The report exposes exact next evidence requirements.

## Regression Guards

- Tests must fail if `mayWriteDb`, `mayActivateAliases`, `mayEnableFuzzyMatching`, `mayFeedRuntimeMatchingFromBenchmark`, or broad live proof becomes true without explicit fixture changes.
- No raw receipt images, OCR provider payloads, Railway secrets, or local receipt paths are committed.
- No unrelated dirty files are staged.
