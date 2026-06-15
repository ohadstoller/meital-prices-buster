# DB Source-of-Truth Evaluator Plan - 2026-06-16

## Scope

Implement a read-only DB-backed evaluator for the current 2-chain MVP seed rows.

The evaluator must:

- read the 52-case gold set and canonical seed fixture
- read seeded `chains`, `stores`, `source_products`, inactive barcode `product_aliases`, `store_prices`, and `import_snapshots`
- verify seed row counts and active-alias safety
- evaluate only exact source-code/barcode evidence that is executable today
- report positive, missing, unresolved, negative, ambiguous, and blocked cases
- prove zero false positives for the currently executable DB-backed exact-code subset

## Non-Goals

- no DB writes
- no alias activation
- no fuzzy/runtime matcher promotion
- no OCR execution
- no source downloads or price import
- no API/frontend behavior changes
- no live-proof readiness promotion

## Acceptance

- CLI exits 0 for blocked-valid zero-false-positive state
- CLI exits 1 for seed count drift, active seed aliases, wrong-canonical exact matches, or any false positive
- tests cover the pure evaluator, missing DB env failure, and CLI snapshot mode
- `docs/STATUS.md` records the result without clearing downstream gates
