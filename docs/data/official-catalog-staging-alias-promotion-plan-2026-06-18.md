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
   - Implement only after promotion succeeds.
   - Runtime order: exact code, active barcode alias, active exact normalized alias, unmatched on ambiguity.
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

## Next Execution Slice

Implement Task 2 first: a read-only official catalog staging report/importer with fixture-backed tests and all capability flags false for canonical writes, alias activation, fuzzy matching, and live proof.
