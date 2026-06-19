# PRD: Selected-Store Source Ingestion Readiness

## Objective

Close the next non-human source-ingestion readiness slice after the name-cleanup alias deployment by validating current external source options and loading the locked Shufersal/Rami Levy selected-store official rows into raw staging only.

## Scope

- Verify current Kaggle/OpenIsraeliSupermarkets freshness and coverage posture for Shufersal + Rami Levy.
- Review OpenIsraeliSupermarkets scraper/parser/product-matching repositories as reference adapters, not as canonical truth.
- Exercise the existing `db:stage:official-catalog` selected-store portal path against the locked mapping contract.
- If safe, write only `import_snapshots` plus `staging_price_rows` to Railway Postgres.
- Update `docs/STATUS.md` and `docs/data` evidence to close only the staging/source-reference TODOs that are actually satisfied.

## Acceptance Criteria

- Evidence records current Kaggle dataset metadata and OpenIsraeliSupermarkets repo freshness.
- Selected-store staging evidence includes source files, snapshot dates, row counts, warnings, code-kind counts, and write snapshot ID.
- Database write is limited to raw staging tables and explicitly does not write `canonical_products`, `source_products`, `product_aliases`, or `store_prices`.
- Malformed official quantity values cannot break staging writes and are reported as warnings with nullable staged quantity metadata.
- Existing exact-code, active-alias, OCR, fuzzy, and broad live-proof gates remain unchanged.

## Exclusions

- No canonical/source truth expansion.
- No alias activation.
- No fuzzy runtime matching.
- No OCR/parser promotion.
- No broad source-of-truth import from Kaggle.
- No Railway source/auth cleanup.
