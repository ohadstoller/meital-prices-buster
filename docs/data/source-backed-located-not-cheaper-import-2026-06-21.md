# Source-Backed Located-Not-Cheaper Import - 2026-06-21

Status: `local_db_import_verified_majority_still_blocked`

## Summary

This slice imports one official-source-backed exact-code receipt row as located coverage only:

- receipt code: `7296073515357`
- receipt OCR label: `פיתו אסליות 5ית`
- official source row: `פיתות אסליות 5*100גרם`
- chain/store evidence: Shufersal selected-store source row
- runtime price: `10.00`
- customer-facing cheaper eligibility: `false`

The row can help Meital say "we located this product, but did not find cheaper evidence." It must not produce a customer-facing cheaper card.

The runtime guard is code-enforced: rows carrying `customer_facing_cheaper_eligible=false` are loaded into the DB-backed runtime catalog as located-only rows and are never promoted into customer-facing cheaper cards, even when a later receipt line has a higher paid price.

## Evidence

- Dry run: [`source-backed-located-not-cheaper-import-dry-run-2026-06-21.json`](./source-backed-located-not-cheaper-import-dry-run-2026-06-21.json)
- Local DB write: [`source-backed-located-not-cheaper-import-local-write-2026-06-21.json`](./source-backed-located-not-cheaper-import-local-write-2026-06-21.json)
- Local DB verify: [`source-backed-located-not-cheaper-import-local-verify-2026-06-21.json`](./source-backed-located-not-cheaper-import-local-verify-2026-06-21.json)
- Local DB counts after import: [`local-e2e-db-after-source-backed-located-import-2026-06-21.json`](./local-e2e-db-after-source-backed-located-import-2026-06-21.json)
- Local browser smoke: [`local-full-catalog-after-source-backed-located-import-ocr-browser-smoke-2026-06-21.json`](./local-full-catalog-after-source-backed-located-import-ocr-browser-smoke-2026-06-21.json)
- OCR corpus rerun: [`receipt-overlap-coverage-after-source-backed-located-import-2026-06-21.json`](./receipt-overlap-coverage-after-source-backed-located-import-2026-06-21.json)
- Source coverage: [`receipt-corpus-source-coverage-after-source-backed-located-import-2026-06-21.json`](./receipt-corpus-source-coverage-after-source-backed-located-import-2026-06-21.json)
- Match-rate gate: [`receipt-corpus-match-rate-gate-after-source-backed-located-import-2026-06-21.json`](./receipt-corpus-match-rate-gate-after-source-backed-located-import-2026-06-21.json)
- Unmatched clusters: [`receipt-corpus-unmatched-clusters-after-source-backed-located-import-2026-06-21.json`](./receipt-corpus-unmatched-clusters-after-source-backed-located-import-2026-06-21.json)
- MVP coverage actions: [`receipt-corpus-mvp-coverage-actions-after-source-backed-located-import-2026-06-21.json`](./receipt-corpus-mvp-coverage-actions-after-source-backed-located-import-2026-06-21.json)

## Current Result

- Accepted source-backed located-not-cheaper candidates: `1`
- Rejected rows: `30`
- Local DB after import: `2` chains, `5` stores, `10,909` canonical products, `12,512` source products, `12,511` store prices
- Local browser smoke on the main demo receipt: `3` customer-facing cheaper products plus `4` located-not-cheaper rows
- Full local receipt corpus: `31` accepted parsed rows
- Customer-facing cheaper rows: `4`
- Located but not cheaper rows: `7`
- Rows counted as located/matched: `11`
- True unmatched rows: `20`
- Diagnostic match rate: `35.48%`
- Diagnostic majority target: `60%` / `19` located rows
- Additional located rows needed for majority: `8`

The import increases corpus located coverage from `10` rows to `11` rows. It does not increase customer-facing cheaper findings.

## Remaining Unmatched Shape

- Exact global-code rows missing official source evidence: `5`
- Private/chain-code rows needing source context or guarded scorer work: `12`
- No-code name-only rows needing parser/scorer work: `3`
- Already located but not cheaper: `7`

## Capability Boundaries

This slice does not:

- write aliases as active,
- activate broad fuzzy/default runtime matching,
- use private receipt codes as product truth,
- turn source-backed not-cheaper rows into cheaper findings,
- claim arbitrary Hebrew receipt support,
- promote Railway/live proof, or
- make the example corpus majority-matched.

The next safe lane is exact-code official source coverage for the `5` remaining global-code source misses, then private/chain-code and no-code source-context/scorer work.

## Commands

- `pnpm --silent --dir web db:import:source-backed-located-not-cheaper -- --source-coverage-report ../docs/data/receipt-corpus-source-coverage-family-granularity-2026-06-21.json --runtime-snapshot-date 2026-06-19 --report-detail full`
- `DATABASE_URL=postgresql:///meital_runtime_candidate_e2e_20260619_2008 pnpm --silent --dir web db:import:source-backed-located-not-cheaper -- --source-coverage-report ../docs/data/receipt-corpus-source-coverage-family-granularity-2026-06-21.json --runtime-snapshot-date 2026-06-19 --write --report-detail full`
- `DATABASE_URL=postgresql:///meital_runtime_candidate_e2e_20260619_2008 pnpm --silent --dir web db:verify:source-backed-located-not-cheaper -- --source-coverage-report ../docs/data/receipt-corpus-source-coverage-family-granularity-2026-06-21.json --runtime-snapshot-date 2026-06-19`
- `pnpm --silent --dir web smoke:local:e2e -- --port 3016 --include-scan-details`
- `MEITAL_LIVE_BASE_URL=http://127.0.0.1:3017 pnpm --silent --dir web ocr:receipt-overlap-coverage -- --base-url http://127.0.0.1:3017 --include-parsed-rows`
- `pnpm --silent --dir web identity:receipt-corpus-match-rate-gate -- --corpus ../docs/data/receipt-overlap-coverage-after-source-backed-located-import-2026-06-21.json --minimum-match-rate 0.6`
- `pnpm --silent --dir web identity:receipt-corpus-source-coverage -- --corpus ../docs/data/receipt-overlap-coverage-after-source-backed-located-import-2026-06-21.json --source-backed-report ../docs/data/source-backed-alias-candidates-name-cleanup-2026-06-19.json`
- `pnpm --silent --dir web identity:receipt-corpus-unmatched-clusters -- --match-rate-report ../docs/data/receipt-corpus-match-rate-gate-after-source-backed-located-import-2026-06-21.json --source-coverage-report ../docs/data/receipt-corpus-source-coverage-after-source-backed-located-import-2026-06-21.json --offline-fuzzy-report ../docs/data/offline-fuzzy-imported-catalog-family-granularity-2026-06-21.json --format=json`
- `pnpm --silent --dir web identity:receipt-corpus-mvp-coverage-actions -- --match-rate-report ../docs/data/receipt-corpus-match-rate-gate-after-source-backed-located-import-2026-06-21.json --source-coverage-report ../docs/data/receipt-corpus-source-coverage-after-source-backed-located-import-2026-06-21.json --offline-fuzzy-report ../docs/data/offline-fuzzy-imported-catalog-family-granularity-2026-06-21.json --unsupported-name-candidate-report ../docs/data/unsupported-code-name-candidates-family-granularity-2026-06-21.json --unsupported-name-candidate-evaluator-report ../docs/data/unsupported-code-name-candidate-evaluator-family-granularity-2026-06-21.json --guardrail-runtime-smoke-report ../docs/data/guardrail-ready-runtime-candidate-smoke-family-granularity-2026-06-21.json --format=json`

`--runtime-snapshot-date` is required by the importer so this dated local runtime evidence cannot silently fall back to the older source-file snapshot date.
