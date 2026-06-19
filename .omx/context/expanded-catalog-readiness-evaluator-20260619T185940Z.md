# Expanded Catalog Readiness Evaluator Context

## Task Statement

Continue the backend databases rethink work after the controlled selected-store catalog-search local import. Start the next strict slice: expanded-catalog evaluator/readiness semantics.

## Desired Outcome

Add a read-only readiness/evaluator report that treats the broad selected-store catalog-search import as searchable DB evidence while keeping alias activation, fuzzy matching, broad live proof, and arbitrary Hebrew receipt support blocked.

## Known Facts / Evidence

- The controlled local import materialized `10,303` inactive imported barcode aliases, `11,304` source rows, and `11,304` store-price rows in a disposable local Postgres database.
- The import evidence is documented in `docs/data/selected-store-catalog-search-import-local-2026-06-19.md` and machine-readable JSON files under `docs/data/`.
- The existing MVP DB source-of-truth evaluator intentionally exits invalid against the expanded catalog because it still expects old proof-scope counts and 52-case exact-code semantics.
- The next gate should not weaken the old evaluator; it should add expanded-catalog readiness semantics.

## Constraints

- Read-only report only. No DB writes/imports/alias activation.
- Do not enable fuzzy matching.
- Do not claim arbitrary Hebrew receipt support.
- Do not clear live proof or release gates from this report alone.
- Preserve unrelated dirty files.

## Unknowns / Open Questions

- Railway/live DB execution may remain unavailable; local fixture and local DB verification should still be useful.
- The skipped-conflict sample from the import remains review-blocked for later work.

## Likely Codebase Touchpoints

- `web/scripts/db/`
- `web/package.json`
- `web/src/lib/__tests__/`
- `docs/data/`
- `docs/STATUS.md`
