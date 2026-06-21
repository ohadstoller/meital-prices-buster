# Expanded Catalog-Search DB Evaluator Alignment

Date: 2026-06-21

Machine-readable evidence: [`db-source-of-truth-evaluator-expanded-catalog-search-2026-06-21.json`](./db-source-of-truth-evaluator-expanded-catalog-search-2026-06-21.json)

## Summary

The DB source-of-truth evaluator now understands the current expanded selected-store catalog-search materialization. Deterministic `cp_catalog_search_*_<code>` canonical keys are accepted only for accepted exact-code barcode-positive gold cases when every matched source row uses the same executable source code and the same catalog-search canonical key.

The live Railway Postgres evaluator exits blocked-valid:

- Status: `blocked_db_source_of_truth_evaluator`
- False positives: `0`
- Wrong canonical matches: `0`
- Count failures: `0`
- Exact positive pass: `6`
- Store-price proof: `verified_first_live_subset`
- Active-alias proof: `verified_approved_active_aliases`

## Command

```bash
RAILWAY_CALLER=skill:use-railway@1.2.1 \
RAILWAY_AGENT_SESSION=railway-skill-20260621-db-refresh \
railway run --service Postgres --environment production -- sh -lc \
'DATABASE_URL="$DATABASE_PUBLIC_URL" DATABASE_SSL_INSECURE=true pnpm --silent --dir web db:evaluate:mvp-source-of-truth -- --format=json --selected-store-expansion-report ../docs/data/selected-store-catalog-expansion-railway-verify-2026-06-18.json --selected-store-expansion-report ../docs/data/selected-store-auto-decision-import-verify-2026-06-19.json --one-store-exact-code-import-report ../docs/data/one-store-exact-code-cheaper-import-railway-verify-2026-06-19.json --broader-store-exact-code-import-report ../docs/data/broader-store-exact-code-cheaper-import-verify-2026-06-19.json --selected-store-catalog-search-import-report ../docs/data/selected-store-catalog-search-import-railway-verify-2026-06-21.json --store-price-refresh-report ../docs/data/shufersal-online-store-price-refresh-current-staging-verify-2026-06-21.json'
```

## What Did Not Move

This is evaluator-contract evidence only. It does not:

- claim arbitrary Hebrew receipt support;
- activate new aliases;
- enable broad/default fuzzy matching;
- promote live proof;
- change OCR/parser behavior;
- write DB rows.
