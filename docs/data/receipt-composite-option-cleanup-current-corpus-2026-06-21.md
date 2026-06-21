# Receipt Composite/Option Cleanup - 2026-06-21

## Summary

The OCR parser now separates two slash-related receipt cases:

- a single dangling trailing slash is treated as OCR noise and stripped from the product name;
- multi-slash private/source-code rows are filtered out before matching because they look like option/composite receipt lines, not safe single product evidence.

This is a parser-quality improvement only. It does not split one receipt line into invented products and does not activate fuzzy/runtime matching.

## Evidence

- Corpus rerun: [`receipt-overlap-coverage-composite-cleanup-corpus-rerun-2026-06-21.json`](./receipt-overlap-coverage-composite-cleanup-corpus-rerun-2026-06-21.json)
- Match-rate gate: [`receipt-corpus-match-rate-gate-composite-cleanup-corpus-rerun-2026-06-21.json`](./receipt-corpus-match-rate-gate-composite-cleanup-corpus-rerun-2026-06-21.json)
- Source coverage: [`receipt-corpus-source-coverage-composite-cleanup-corpus-rerun-2026-06-21.json`](./receipt-corpus-source-coverage-composite-cleanup-corpus-rerun-2026-06-21.json)
- Source-context overlay: [`receipt-source-context-overlay-composite-cleanup-2026-06-21.json`](./receipt-source-context-overlay-composite-cleanup-2026-06-21.json)
- Offline imported-catalog scorer: [`offline-fuzzy-imported-catalog-composite-cleanup-2026-06-21.json`](./offline-fuzzy-imported-catalog-composite-cleanup-2026-06-21.json)
- Unsupported-code/name candidates: [`unsupported-code-name-candidates-composite-cleanup-2026-06-21.json`](./unsupported-code-name-candidates-composite-cleanup-2026-06-21.json)
- Unsupported-code/name evaluator: [`unsupported-code-name-candidate-evaluator-composite-cleanup-2026-06-21.json`](./unsupported-code-name-candidate-evaluator-composite-cleanup-2026-06-21.json)
- Broader source evidence: [`receipt-corpus-broader-source-evidence-composite-cleanup-2026-06-21.json`](./receipt-corpus-broader-source-evidence-composite-cleanup-2026-06-21.json)
- Private-code coverage: [`private-code-runtime-candidate-coverage-composite-cleanup-2026-06-21.json`](./private-code-runtime-candidate-coverage-composite-cleanup-2026-06-21.json)
- Private-code evaluator handoff: [`private-code-source-independent-evaluator-composite-cleanup-2026-06-21.json`](./private-code-source-independent-evaluator-composite-cleanup-2026-06-21.json)
- Unmatched clusters: [`receipt-corpus-unmatched-clusters-composite-cleanup-corpus-rerun-2026-06-21.json`](./receipt-corpus-unmatched-clusters-composite-cleanup-corpus-rerun-2026-06-21.json)
- Global exact-code decision: [`receipt-corpus-global-exact-source-decision-composite-cleanup-corpus-rerun-2026-06-21.json`](./receipt-corpus-global-exact-source-decision-composite-cleanup-corpus-rerun-2026-06-21.json)
- MVP coverage actions: [`receipt-corpus-mvp-coverage-actions-composite-cleanup-corpus-rerun-2026-06-21.json`](./receipt-corpus-mvp-coverage-actions-composite-cleanup-corpus-rerun-2026-06-21.json)

## Current Result

- Accepted parsed receipt rows: `35`
- Customer-facing cheaper rows: `4`
- Located but not cheaper rows: `6`
- Rows counted as located/matched: `10`
- True unmatched rows: `25`
- Diagnostic match rate: `28.57%`
- Diagnostic majority target: `60%` / `21` located rows
- Additional located rows needed for majority: `11`
- Composite/option unmatched rows: `0`

The cleanup moved the corpus from `10/41` located rows to `10/35` located rows by removing unsafe composite/option rows from the accepted-product feed. It did not add new matches.

## Remaining Blockers

- `9` exact-global rows still miss official imported source/runtime coverage.
- `12` private/chain-code rows need source context or guarded name/package scorer improvements.
- `3` no-code rows need parser/scorer improvements.
- The broader source evidence report has `0` strict import candidates for this cleaned corpus.
- The offline scorer still has `3` review-only candidates, `0` strong candidates, and `94` ambiguous pair ties.

## Capability Boundaries

This slice does not:

- write DB rows,
- activate aliases,
- enable broad fuzzy/default runtime matching,
- use private receipt codes as product truth,
- split one composite receipt line into invented products,
- claim arbitrary Hebrew receipt support,
- promote live proof, or
- make the example corpus majority-matched.

## Verification

- `pnpm --dir web exec vitest run src/lib/server/ocr/__tests__/parse-hebrew-receipt.test.ts --pool=forks --maxWorkers=1`
- `pnpm --silent --dir web ocr:receipt-overlap-coverage -- --base-url http://127.0.0.1:3015 --expect-ocr`
- `pnpm --silent --dir web identity:receipt-corpus-match-rate-gate -- --corpus ../docs/data/receipt-overlap-coverage-composite-cleanup-corpus-rerun-2026-06-21.json --format=json`
- `pnpm --silent --dir web identity:receipt-corpus-source-coverage -- --corpus ../docs/data/receipt-overlap-coverage-composite-cleanup-corpus-rerun-2026-06-21.json --source-backed-report ../docs/data/source-backed-alias-candidates-name-cleanup-2026-06-19.json --format=json`
- `pnpm --silent --dir web identity:receipt-source-context-overlay -- --corpus ../docs/data/receipt-overlap-coverage-composite-cleanup-corpus-rerun-2026-06-21.json --format=json`
- `pnpm --silent --dir web identity:offline-fuzzy-imported-catalog -- --coverage ../docs/data/receipt-overlap-coverage-composite-cleanup-corpus-rerun-2026-06-21.json --catalog-fixture ../tmp/offline-fuzzy-imported-catalog-fixture-2026-06-20.json --receipt-source-context ../docs/data/receipt-source-context-overlay-composite-cleanup-2026-06-21.json --format=json`
- `pnpm --silent --dir web identity:unsupported-code-name-candidates -- --offline-fuzzy-report ../docs/data/offline-fuzzy-imported-catalog-composite-cleanup-2026-06-21.json --format=json`
- `pnpm --silent --dir web identity:unsupported-code-name-candidate-evaluator -- --offline-fuzzy-report ../docs/data/offline-fuzzy-imported-catalog-composite-cleanup-2026-06-21.json --format=json`
- `pnpm --silent --dir web ocr:broader-source-evidence -- --coverage ../docs/data/receipt-overlap-coverage-composite-cleanup-corpus-rerun-2026-06-21.json --source-import-readiness ../docs/data/receipt-source-import-readiness-2026-06-17.json --fixture ../docs/data/mvp-canonical-seed-fixture.json --official-source-evidence ../docs/data/official-source-row-bearing-fixture-2026-06-18.json`
- `pnpm --silent --dir web identity:private-code-runtime-candidates -- --broader-source-evidence ../docs/data/receipt-corpus-broader-source-evidence-composite-cleanup-2026-06-21.json --offline-fuzzy-report ../docs/data/offline-fuzzy-imported-catalog-composite-cleanup-2026-06-21.json --format=json`
- `pnpm --silent --dir web identity:private-code-source-independent-evaluator -- --private-code-coverage ../docs/data/private-code-runtime-candidate-coverage-composite-cleanup-2026-06-21.json --unsupported-code-name-evaluator ../docs/data/unsupported-code-name-candidate-evaluator-composite-cleanup-2026-06-21.json --format=json`
- `pnpm --silent --dir web identity:receipt-corpus-unmatched-clusters -- --match-rate-report ../docs/data/receipt-corpus-match-rate-gate-composite-cleanup-corpus-rerun-2026-06-21.json --offline-fuzzy-report ../docs/data/offline-fuzzy-imported-catalog-composite-cleanup-2026-06-21.json --source-coverage-report ../docs/data/receipt-corpus-source-coverage-composite-cleanup-corpus-rerun-2026-06-21.json --format=json`
- `pnpm --silent --dir web identity:receipt-corpus-global-exact-source-decision -- --unmatched-cluster-report ../docs/data/receipt-corpus-unmatched-clusters-composite-cleanup-corpus-rerun-2026-06-21.json --broader-source-evidence ../docs/data/receipt-corpus-broader-source-evidence-composite-cleanup-2026-06-21.json --format=json`
- `pnpm --silent --dir web identity:receipt-corpus-mvp-coverage-actions -- --match-rate-report ../docs/data/receipt-corpus-match-rate-gate-composite-cleanup-corpus-rerun-2026-06-21.json --source-coverage-report ../docs/data/receipt-corpus-source-coverage-composite-cleanup-corpus-rerun-2026-06-21.json --offline-fuzzy-report ../docs/data/offline-fuzzy-imported-catalog-composite-cleanup-2026-06-21.json --unsupported-name-candidate-report ../docs/data/unsupported-code-name-candidates-composite-cleanup-2026-06-21.json --format=json`
