# PRD: Selected-Store Staging Drift Readiness

## Objective

Consume the latest raw `staging_price_rows` snapshot for the locked Shufersal/Rami Levy proof stores and produce a read-only drift/candidate report against the already imported selected-store catalog.

## Scope

- Read the latest or specified `import_snapshots` staging snapshot.
- Compare staged official rows to imported `source_products` and current selected-store `store_prices`.
- Classify source/product/price deltas as review-only evidence:
  - missing imported source product
  - missing selected-store price
  - price or unit-price drift
  - source-name/package metadata drift
  - imported current-price rows no longer present in the staged snapshot
- Update `docs/STATUS.md` and `docs/data` with the actual read-only result.

## Acceptance Criteria

- The report can run from a fixture for tests and from Postgres for Railway evidence.
- Capability flags remain false for canonical/source writes, alias activation, fuzzy matching, store-price writes, and live-proof promotion.
- Report samples are bounded and secret-safe.
- The report is explicit that drift candidates require a later import/evaluator slice before any DB writes.

## Exclusions

- No canonical product writes.
- No source product writes.
- No `store_prices` writes.
- No alias manifest changes or activation.
- No OCR/parser/runtime matching changes.
- No fuzzy matching.
- No deploy/live-proof promotion.
