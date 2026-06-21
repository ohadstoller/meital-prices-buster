# Deposit Row Parser Filter - Current Corpus - 2026-06-21

This slice keeps deposit-style receipt rows out of the product matching feed.
Rows containing `פקדון` or `פיקדון` are receipt charges, not grocery products
that Meital should match against store catalogs.

## Evidence

- OCR corpus after parser filter:
  [`receipt-overlap-coverage-after-deposit-filter-2026-06-21.json`](./receipt-overlap-coverage-after-deposit-filter-2026-06-21.json)
- Match-rate gate:
  [`receipt-corpus-match-rate-gate-after-deposit-filter-2026-06-21.json`](./receipt-corpus-match-rate-gate-after-deposit-filter-2026-06-21.json)
- Source-context overlay:
  [`receipt-source-context-overlay-after-deposit-filter-2026-06-21.json`](./receipt-source-context-overlay-after-deposit-filter-2026-06-21.json)
- Broader source evidence:
  [`receipt-corpus-broader-source-evidence-after-deposit-filter-2026-06-21.json`](./receipt-corpus-broader-source-evidence-after-deposit-filter-2026-06-21.json)
- Offline fuzzy/name report:
  [`offline-fuzzy-imported-catalog-after-deposit-filter-2026-06-21.json`](./offline-fuzzy-imported-catalog-after-deposit-filter-2026-06-21.json)
- Unsupported-code/name candidate report:
  [`unsupported-code-name-candidates-after-deposit-filter-2026-06-21.json`](./unsupported-code-name-candidates-after-deposit-filter-2026-06-21.json)
- Unsupported-code/name evaluator:
  [`unsupported-code-name-candidate-evaluator-after-deposit-filter-2026-06-21.json`](./unsupported-code-name-candidate-evaluator-after-deposit-filter-2026-06-21.json)
- Private-code coverage:
  [`private-code-runtime-candidate-coverage-after-deposit-filter-2026-06-21.json`](./private-code-runtime-candidate-coverage-after-deposit-filter-2026-06-21.json)
- MVP coverage action aggregation:
  [`receipt-corpus-mvp-coverage-actions-after-deposit-filter-2026-06-21.json`](./receipt-corpus-mvp-coverage-actions-after-deposit-filter-2026-06-21.json)

## Current Result

- Accepted parsed product rows: `41` (`42` before this filter)
- Customer-facing cheaper rows: `4`
- Matched-but-not-cheaper rows: `5`
- Rows counted as located/matched: `9`
- Truly unmatched rows: `32`
- Current match rate: `21.95%`
- Diagnostic MVP match-rate target: `60%`
- Rows needed to reach the `60%` target: `16`

The parser filter makes the corpus denominator more honest. It does not create
new product matches and does not clear the match-rate gate.

## Private-Code Impact

The aligned private-code report now has:

- Private/non-global receipt rows: `20`
- Same-corpus offline fuzzy rows missing: `0`
- Rows with review candidates: `1`
- Rows still blocked by candidate quality: `12`
- Composite/option-style rows: `7`

The `פקדון תירוש סגל 1 ליטר` row no longer pressures the private-code scorer
as a product candidate.

## Boundaries

This slice does not write DB rows, activate aliases, enable broad fuzzy
matching, enable default runtime candidate matching, claim arbitrary Hebrew
receipt support, or promote live proof.

## Verification

- `pnpm --dir web exec vitest run src/lib/server/ocr/__tests__/parse-hebrew-receipt.test.ts --pool=forks --maxWorkers=1`
- `pnpm --silent --dir web ocr:receipt-overlap-coverage -- --base-url http://127.0.0.1:3015 --expect-ocr`
- `pnpm --silent --dir web identity:receipt-corpus-match-rate-gate -- --corpus ../docs/data/receipt-overlap-coverage-after-deposit-filter-2026-06-21.json --format=json`
- `pnpm --silent --dir web identity:offline-fuzzy-imported-catalog -- --coverage ../docs/data/receipt-overlap-coverage-after-deposit-filter-2026-06-21.json --catalog-fixture ../tmp/offline-fuzzy-imported-catalog-fixture-2026-06-20.json --receipt-source-context ../docs/data/receipt-source-context-overlay-after-deposit-filter-2026-06-21.json --format=json`
