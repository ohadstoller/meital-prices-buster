# Context Snapshot: Official Catalog Staging + Alias Promotion

## Task Statement

Plan the strict backend batch for broader official Shufersal/Rami Levy catalog ingestion, read-only/staging import, source-backed alias candidate generation, evaluator promotion, and runtime active-alias exact-name matching.

## Desired Outcome

Move from the current controlled exact-code OCR proof toward safer broader receipt coverage without manually entering receipt codes into canonical truth and without activating aliases before source evidence plus evaluator proof.

## Known Facts / Evidence

- Current local proof after commit `863be9c`: OCR upload -> exact code+price parser -> DB exact-code matcher -> `1` cheaper finding / `7` unmatched rows.
- DB schema already includes `import_snapshots`, `staging_price_rows`, `source_products`, `canonical_products`, `product_aliases`, `product_match_candidates`, and `store_prices`.
- Existing broad source inspection has found official Shufersal/Rami Levy rows, but current strict import candidate count is `0` for the locked selected proof stores.
- OCR exact code+price runtime feed is accepted only for the controlled exact-code path.
- Active aliases and fuzzy matching remain disabled.

## Constraints

- Do not manually type receipt codes into production truth tables.
- Do not treat OCR text as source evidence.
- Do not write `canonical_products`, activate aliases, write `store_prices`, or enable fuzzy matching from broad source rows until strict gates pass.
- Preserve fail-closed behavior: ambiguous candidates stay unmatched.
- Keep frontend and deployment behavior intact until backend gates improve.

## Unknowns / Open Questions

- Whether broader official source rows can yield enough source-backed alias candidates without changing selected proof stores.
- Whether official rows have enough name/size/unit/brand consistency to safely promote any alias.
- Whether a staging write should be local/test-only first or allowed against Railway as a staging-only audit table.

## Likely Touchpoints

- `docs/STATUS.md`
- `docs/data/*source*`, `docs/data/*alias*`, `docs/data/*evaluator*`
- `web/db/migrations/*.sql`
- `web/scripts/ocr/broader-source-evidence-inspection-report.mjs`
- `web/scripts/product-identity/offline-alias-candidate-report.ts`
- `web/scripts/product-identity/alias-evaluator-prep-report.mjs`
- `web/scripts/db/evaluate-mvp-source-of-truth.ts`
- `web/src/lib/backend/runtime-matcher.ts`
- `web/src/lib/server/mvp-catalog-repository.ts`
