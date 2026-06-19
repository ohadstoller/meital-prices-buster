# PRD: Store-Price Canonical Cache Consistency

## Task

Close the stale open backend TODO for treating `store_prices.canonical_product_id` as derived/cache data by documenting the existing verification path and updating status if the evidence already proves the gate.

## Scope

- Read-only/status evidence only unless a missing verifier is discovered.
- Inspect the DB evaluator, store-price readiness report, and tests for canonical-cache mismatch handling.
- Update `docs/STATUS.md` and add a short evidence note under `docs/data/`.

## Decision

Existing implementation is sufficient for the current MVP lane:

- `web/scripts/db/evaluate-mvp-source-of-truth.ts` loads latest store prices and compares cached `store_prices.canonical_product_id` against the expected canonical product derived from inactive global barcode aliases.
- `web/scripts/db/report-mvp-store-price-readiness.mjs` also reports `canonicalCacheMismatches`.
- `web/src/lib/backend/__tests__/db-source-of-truth-evaluator.test.ts` fails closed when canonical cache mismatches exist.
- Latest evaluator evidence reports `canonicalCacheMismatches=0`.

Do not add a duplicate verifier in this slice.

## Acceptance

- Evidence note exists.
- `docs/STATUS.md` stale TODO is closed with references.
- Static status guard test passes.
- No DB writes, imports, alias activation, runtime fuzzy matching, OCR changes, API/frontend changes, or Railway changes.
