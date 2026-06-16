# Test Spec: Backend Price Readiness Batch - 2026-06-16

## Task 1 Verification

- `pnpm --dir web db:import:mvp-store-prices -- --dry-run --format=json`
  - Expected before scope adjustment: non-zero exit with explicit missing selected price row(s).
  - The command must not require a DB connection and must not write DB rows.
- Static inspection of the decision artifact:
  - records the current missing row;
  - records whether the recommended path is exclusion, replacement, store switch, wait, or blocked;
  - does not mark live comparison ready.

## Task 2 Verification

- Dry-run must pass after the approved target scope is updated.
- Write mode must run only after dry-run passes.
- Verify-only mode must confirm:
  - one portal import snapshot for the price import id;
  - expected `store_prices` rows;
  - zero active seed aliases;
  - no missing selected store prices.

## Task 3 Verification

- Price verification report must show:
  - selected source-product count;
  - store-price row count;
  - source files and snapshot dates;
  - orphan/missing row counts;
  - freshness status;
  - live price comparison still blocked.

## Task 4 Verification

- DB-backed evaluator must pass with 0 false positives for executable exact-code cases.
- Near-miss negative cases remain unmatched.
- Ambiguous/barcode/alias/fuzzy/OCR cases remain blocked unless separately promoted.
- Output must not set `livePriceComparisonReady=true` unless the evaluator has an explicit promotion result.

## Global Regression Checks

- Targeted import/evaluator tests after code changes.
- `pnpm --dir web test` for implementation slices that change code.
- `pnpm --dir web lint` after TypeScript/application changes.
- `git diff --check` before commit.
