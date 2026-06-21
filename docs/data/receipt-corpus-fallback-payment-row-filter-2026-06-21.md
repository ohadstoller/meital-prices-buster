# Receipt Corpus Fallback/Payment Row Filter - 2026-06-21

Status: `diagnostic_corpus_cleaner_majority_still_blocked`

## Summary

The live OCR corpus smoke harness now excludes unmatched low-confidence fallback rows from accepted product diagnostics:

- fallback labels such as `OCR line 1`, `OCR line 2`, and `OCR line 3`;
- split payment-total labels such as `לת שלום`.

This is a corpus-evidence cleanup only. It does not change `/api/scan` runtime matching, OCR parsing, DB truth, aliases, or customer-facing result behavior.

## Evidence

- Corpus rerun: [`receipt-overlap-coverage-fallback-filter-corpus-rerun-2026-06-21.json`](./receipt-overlap-coverage-fallback-filter-corpus-rerun-2026-06-21.json)
- Match-rate gate: [`receipt-corpus-match-rate-gate-fallback-filter-corpus-rerun-2026-06-21.json`](./receipt-corpus-match-rate-gate-fallback-filter-corpus-rerun-2026-06-21.json)
- Source coverage: [`receipt-corpus-source-coverage-fallback-filter-corpus-rerun-2026-06-21.json`](./receipt-corpus-source-coverage-fallback-filter-corpus-rerun-2026-06-21.json)
- Source-context overlay: [`receipt-source-context-overlay-fallback-filter-2026-06-21.json`](./receipt-source-context-overlay-fallback-filter-2026-06-21.json)
- Offline imported-catalog scorer: [`offline-fuzzy-imported-catalog-fallback-filter-2026-06-21.json`](./offline-fuzzy-imported-catalog-fallback-filter-2026-06-21.json)
- Unsupported-code/name candidates: [`unsupported-code-name-candidates-fallback-filter-2026-06-21.json`](./unsupported-code-name-candidates-fallback-filter-2026-06-21.json)
- Unsupported-code/name evaluator: [`unsupported-code-name-candidate-evaluator-fallback-filter-2026-06-21.json`](./unsupported-code-name-candidate-evaluator-fallback-filter-2026-06-21.json)
- Private-code coverage: [`private-code-runtime-candidate-coverage-fallback-filter-2026-06-21.json`](./private-code-runtime-candidate-coverage-fallback-filter-2026-06-21.json)
- Guardrail-ready runtime smoke: [`guardrail-ready-runtime-candidate-smoke-fallback-filter-2026-06-21.json`](./guardrail-ready-runtime-candidate-smoke-fallback-filter-2026-06-21.json)
- Unmatched clusters: [`receipt-corpus-unmatched-clusters-fallback-filter-2026-06-21.json`](./receipt-corpus-unmatched-clusters-fallback-filter-2026-06-21.json)
- Global exact-code decision: [`receipt-corpus-global-exact-source-decision-fallback-filter-2026-06-21.json`](./receipt-corpus-global-exact-source-decision-fallback-filter-2026-06-21.json)
- MVP coverage actions: [`receipt-corpus-mvp-coverage-actions-fallback-filter-2026-06-21.json`](./receipt-corpus-mvp-coverage-actions-fallback-filter-2026-06-21.json)

## Current Result

- Local receipt images uploaded: `23`
- Accepted parsed product rows: `31`
- Customer-facing cheaper rows: `4`
- Located but not cheaper rows: `6`
- Rows counted as located/matched: `10`
- True unmatched rows: `21`
- Diagnostic match rate: `32.26%`
- Diagnostic majority target: `60%` / `19` located rows
- Additional located rows needed for majority: `9`

The filter moved the diagnostic denominator from `35` accepted parsed rows to `31` by removing low-confidence fallback/payment rows. It did not add new matches: located rows remain `10`.

## Remaining Unmatched Shape

- Exact global-code rows missing official source evidence: `5`
- Private/chain-code rows needing source context or guarded scorer work: `12`
- No-code name-only rows needing parser/scorer work: `3`
- Source-backed but not customer-facing cheaper evidence: `1`
- Already located but not cheaper: `6`

The current exact-global source decision found `0` new selected-store import candidates. The next meaningful coverage work is private/chain-code and no-code source-context/scorer quality, plus any source-backed not-cheaper rows that can be safely counted as located without being shown as cheaper evidence.

## Capability Boundaries

This slice does not:

- write DB rows,
- activate aliases,
- enable broad fuzzy/default runtime matching,
- use private receipt codes as product truth,
- change `/api/scan` runtime behavior,
- claim arbitrary Hebrew receipt support,
- promote Railway/live proof, or
- make the example corpus majority-matched.

## Verification

- `pnpm --dir web exec vitest run src/lib/__tests__/live-ocr-corpus-smoke-static.test.ts --pool=forks --maxWorkers=1`
- `pnpm --silent --dir web ocr:receipt-overlap-coverage -- --base-url http://127.0.0.1:3015 --expect-ocr`
- `pnpm --silent --dir web identity:receipt-corpus-match-rate-gate -- --corpus ../docs/data/receipt-overlap-coverage-fallback-filter-corpus-rerun-2026-06-21.json --minimum-match-rate 0.6 --format=json`
- `pnpm --silent --dir web identity:receipt-corpus-source-coverage -- --corpus ../docs/data/receipt-overlap-coverage-fallback-filter-corpus-rerun-2026-06-21.json --source-backed-report ../docs/data/source-backed-alias-candidates-name-cleanup-2026-06-19.json --format=json`
- `pnpm --silent --dir web identity:receipt-source-context-overlay -- --corpus ../docs/data/receipt-overlap-coverage-fallback-filter-corpus-rerun-2026-06-21.json --receipts-dir ../receipts --source-manifest ../receipts/receipt-online-grocery-20260614-sources.json --format=json`
- `pnpm --silent --dir web identity:offline-fuzzy-imported-catalog -- --coverage ../docs/data/receipt-overlap-coverage-fallback-filter-corpus-rerun-2026-06-21.json --catalog-fixture ../tmp/offline-fuzzy-imported-catalog-fixture-2026-06-20.json --receipt-source-context ../docs/data/receipt-source-context-overlay-fallback-filter-2026-06-21.json --format=json`
- `pnpm --silent --dir web identity:receipt-corpus-unmatched-clusters -- --match-rate-report ../docs/data/receipt-corpus-match-rate-gate-fallback-filter-corpus-rerun-2026-06-21.json --source-coverage-report ../docs/data/receipt-corpus-source-coverage-fallback-filter-corpus-rerun-2026-06-21.json --offline-fuzzy-report ../docs/data/offline-fuzzy-imported-catalog-fallback-filter-2026-06-21.json --format=json`
- `pnpm --silent --dir web identity:receipt-corpus-global-exact-source-decision -- --unmatched-cluster-report ../docs/data/receipt-corpus-unmatched-clusters-fallback-filter-2026-06-21.json --broader-source-evidence ../docs/data/receipt-corpus-broader-source-evidence-composite-cleanup-2026-06-21.json --format=json`
- `pnpm --silent --dir web identity:receipt-corpus-mvp-coverage-actions -- --match-rate-report ../docs/data/receipt-corpus-match-rate-gate-fallback-filter-corpus-rerun-2026-06-21.json --source-coverage-report ../docs/data/receipt-corpus-source-coverage-fallback-filter-corpus-rerun-2026-06-21.json --offline-fuzzy-report ../docs/data/offline-fuzzy-imported-catalog-fallback-filter-2026-06-21.json --unsupported-name-candidate-report ../docs/data/unsupported-code-name-candidates-fallback-filter-2026-06-21.json --unsupported-name-candidate-evaluator-report ../docs/data/unsupported-code-name-candidate-evaluator-fallback-filter-2026-06-21.json --guardrail-runtime-smoke-report ../docs/data/guardrail-ready-runtime-candidate-smoke-fallback-filter-2026-06-21.json --format=json`
