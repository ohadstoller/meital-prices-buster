# Official Catalog Staging + Alias Promotion Plan - 2026-06-18

## Goal

Expand match coverage safely by using official Shufersal/Rami Levy catalog and price rows as source evidence, then generating and evaluating source-backed aliases before runtime activation.

## Plan

1. **Official catalog ingestion design**
   - Use official/public `PriceFull` rows as evidence.
   - Land broad rows in `staging_price_rows`/reports first.
   - Preserve source file, chain, store, item code, item name, price, update date, and raw row.
   - Do not write canonical/source/alias/store-price truth from OCR-only evidence.

2. **Read-only/staging catalog import**
   - Default mode is read-only JSON/Markdown.
   - Any DB write is staging-only: `import_snapshots` + `staging_price_rows`.
   - No `canonical_products`, `source_products`, `product_aliases`, or `store_prices` writes in the default importer.

3. **Source-backed alias candidate generation**
   - Generate candidates from official staged rows, current canonical seeds, OCR labels, and inactive aliases.
   - Candidate must include source row refs, normalized alias, canonical target, score components, hard-gate blockers, and evaluator eligibility.
   - OCR rows are review hints only.

4. **Alias evaluator + promotion gate**
   - Prove zero false positives and zero wrong canonical matches on the 52-case gold set and near-miss/ambiguous cases.
   - Promote aliases only if candidates are source-backed, unique enough for runtime, and evaluator-approved.

5. **Runtime active-alias exact-name matching**
   - Runtime support can exist before activation, but it must remain dormant until active aliases exist.
   - Runtime order: exact code, active exact normalized alias, unmatched on ambiguity.
   - Fuzzy remains disabled for a later strict gate.

## Acceptance

- Match coverage may improve only through official source-backed evidence.
- Ambiguous candidates stay unmatched.
- Active aliases remain `0` unless the evaluator promotion gate passes.
- Broad fuzzy/name matching remains blocked.
- Local browser E2E and live smoke are rerun only after backend gates improve.

## Execution Artifacts

- `.omx/plans/prd-official-catalog-staging-alias-promotion-20260618T093924Z.md`
- `.omx/plans/test-spec-official-catalog-staging-alias-promotion-20260618T093924Z.md`

## Execution Status

- Task 2 is implemented in [`official-catalog-staging-implementation-2026-06-18.md`](./official-catalog-staging-implementation-2026-06-18.md).
- Tasks 3 and 4 are implemented in [`source-backed-alias-promotion-gate-2026-06-18.md`](./source-backed-alias-promotion-gate-2026-06-18.md).
- Task 5 runtime support is implemented in [`runtime-active-alias-exact-matching-2026-06-18.md`](./runtime-active-alias-exact-matching-2026-06-18.md), but it remains dormant because the current evidence path has 0 unambiguous active aliases.
- The row-bearing execution slice is captured in [`row-bearing-official-staging-alias-gate-2026-06-18.md`](./row-bearing-official-staging-alias-gate-2026-06-18.md): 100 official broader-source rows now feed staging, 27 review-only candidates are generated, 3 are evaluator-eligible, false positives remain 0, and activation remains blocked because the eligible aliases do not yet have true-positive gold-set coverage.

## Next Execution Slice

Extend the gold/source-review coverage for the 3 evaluator-eligible row-bearing candidates, rerun the promotion gate, and only then run a separate activation/import slice if the gate approves. Runtime active-alias support is present but unavailable until active aliases exist; fuzzy matching and broad live-proof promotion remain blocked.
