# Receipt Kg Unit Normalization Candidate Quality - 2026-06-21

This slice fixes a scorer-only unit normalization gap found in the current
receipt corpus candidate reports. Official `PriceFull` rows may expose package
unit metadata as full Hebrew unit names such as `קילוגרם`, while OCR receipt
names usually normalize the same package as `קג`. The offline scorer now treats
those as the same kilogram unit before comparing package evidence.

The motivating row is the no-code receipt line `שעועית לבנה 1ק'ג` versus the
official Shufersal catalog row `שעועית לבנה 1 ק"ג סוגת`. Before this fix, the
candidate was incorrectly hard-gated as `quantity_unit_conflict`. It is now a
weak diagnostic candidate with no hard gates. It is still not customer-facing
evidence because brand/category evidence is missing and the score remains below
the review/evaluator threshold.

## Evidence

- Offline imported-catalog candidate refresh:
  [`offline-fuzzy-imported-catalog-kg-unit-normalization-2026-06-21.json`](./offline-fuzzy-imported-catalog-kg-unit-normalization-2026-06-21.json)
- Unsupported-code/name candidate refresh:
  [`unsupported-code-name-candidates-kg-unit-normalization-2026-06-21.json`](./unsupported-code-name-candidates-kg-unit-normalization-2026-06-21.json)
- Unsupported-code/name evaluator refresh:
  [`unsupported-code-name-candidate-evaluator-kg-unit-normalization-2026-06-21.json`](./unsupported-code-name-candidate-evaluator-kg-unit-normalization-2026-06-21.json)
- Private-code runtime-candidate coverage refresh:
  [`private-code-runtime-candidate-coverage-kg-unit-normalization-2026-06-21.json`](./private-code-runtime-candidate-coverage-kg-unit-normalization-2026-06-21.json)
- MVP coverage action refresh:
  [`receipt-corpus-mvp-coverage-actions-kg-unit-normalization-2026-06-21.json`](./receipt-corpus-mvp-coverage-actions-kg-unit-normalization-2026-06-21.json)

## Current Result

The fix improves candidate quality but does not unlock a new safe runtime match:

- Candidate pairs scored: `9,746` unchanged
- Quantity-unit hard gates: `386` (`501` before)
- Weak candidate pairs: `9` (`4` before)
- Review candidates: `1` unchanged
- Strong review candidates: `0` unchanged
- Unsupported/name evaluator-ready rows: `0` unchanged
- Corpus rows counted as located: `9` unchanged
- Diagnostic `60%` target gap: `16` additional located rows unchanged

The bean row now ranks first for its receipt line:

- Candidate: `שעועית לבנה 1 ק"ג סוגת`
- Score: `0.5395`
- Score band: `weak_candidate`
- Hard gates: none
- Remaining blockers: offline/read-only report semantics plus missing
  brand/category evidence

## Boundaries

This slice does not write DB rows, activate aliases, enable broad fuzzy
matching, enable default runtime candidate matching, claim arbitrary Hebrew
receipt support, or promote live proof.

## Verification

- `pnpm --dir web exec vitest run src/lib/product-identity/__tests__/offline-match-scorer.test.ts src/lib/product-identity/__tests__/normalize-product-name.test.ts src/lib/product-identity/__tests__/product-name-signals.test.ts --pool=forks --maxWorkers=1`
- `pnpm --silent --dir web identity:offline-fuzzy-imported-catalog -- --coverage ../docs/data/receipt-overlap-coverage-after-deposit-filter-2026-06-21.json --catalog-fixture ../tmp/offline-fuzzy-imported-catalog-fixture-2026-06-20.json --receipt-source-context ../docs/data/receipt-source-context-overlay-after-deposit-filter-2026-06-21.json --format=json`
- `pnpm --silent --dir web identity:unsupported-code-name-candidates -- --offline-fuzzy-report ../docs/data/offline-fuzzy-imported-catalog-kg-unit-normalization-2026-06-21.json --format=json`
- `pnpm --silent --dir web identity:unsupported-code-name-candidate-evaluator -- --offline-fuzzy-report ../docs/data/offline-fuzzy-imported-catalog-kg-unit-normalization-2026-06-21.json --format=json`
- `pnpm --silent --dir web identity:private-code-runtime-candidates -- --broader-source-evidence ../docs/data/receipt-corpus-broader-source-evidence-after-deposit-filter-2026-06-21.json --offline-fuzzy-report ../docs/data/offline-fuzzy-imported-catalog-kg-unit-normalization-2026-06-21.json --format=json`
- `pnpm --silent --dir web identity:receipt-corpus-mvp-coverage-actions -- --match-rate-report ../docs/data/receipt-corpus-match-rate-gate-after-deposit-filter-2026-06-21.json --source-coverage-report ../docs/data/receipt-corpus-source-coverage-after-private-code-guard-2026-06-20.json --offline-fuzzy-report ../docs/data/offline-fuzzy-imported-catalog-kg-unit-normalization-2026-06-21.json --unsupported-name-candidate-report ../docs/data/unsupported-code-name-candidates-kg-unit-normalization-2026-06-21.json --format=json`
- `pnpm --dir web test`
- `pnpm --dir web exec tsc --noEmit`
- `pnpm --dir web lint` (passes with the existing `web/public/mockServiceWorker.js` unused eslint-disable warning)
