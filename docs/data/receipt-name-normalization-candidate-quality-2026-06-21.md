# Receipt Name Normalization Candidate Quality - 2026-06-21

This slice tightens product-name normalization for OCR receipt artifacts that
were polluting offline candidate scoring:

- compressed bag-count shorthand such as `100ש` now normalizes to
  `100 שקיות`;
- trailing receipt multiplier fragments such as `1.5*` are removed from product
  identity text;
- orphan final-letter OCR fragments at the end of a product label, such as the
  `ם` in `קמח חיטה לבן +ם`, are removed.

## Evidence

- Offline imported-catalog candidate refresh:
  [`offline-fuzzy-imported-catalog-name-normalization-2026-06-21.json`](./offline-fuzzy-imported-catalog-name-normalization-2026-06-21.json)
- Unsupported-code/name candidate refresh:
  [`unsupported-code-name-candidates-name-normalization-2026-06-21.json`](./unsupported-code-name-candidates-name-normalization-2026-06-21.json)
- Unsupported-code/name evaluator refresh:
  [`unsupported-code-name-candidate-evaluator-name-normalization-2026-06-21.json`](./unsupported-code-name-candidate-evaluator-name-normalization-2026-06-21.json)
- Private-code runtime-candidate coverage refresh:
  [`private-code-runtime-candidate-coverage-name-normalization-2026-06-21.json`](./private-code-runtime-candidate-coverage-name-normalization-2026-06-21.json)
- MVP coverage action refresh:
  [`receipt-corpus-mvp-coverage-actions-name-normalization-2026-06-21.json`](./receipt-corpus-mvp-coverage-actions-name-normalization-2026-06-21.json)

## Current Result

The normalization improved diagnostic quality but did not unlock new safe
runtime coverage:

- Candidate pairs scored: `9,746` (`9,734` before)
- Ambiguous offline candidate pairs: `153` (`172` before)
- Private-code ambiguous listed pairs: `63` (`68` before)
- Private-code token-overlap blockers: `81` (`83` before)
- Rows with review candidates: `1` unchanged
- Rows with strong review candidates: `0` unchanged
- Unsupported/name evaluator-ready rows: `0` unchanged
- Corpus rows counted as located: `9` unchanged
- Diagnostic `60%` target gap: `16` additional located rows unchanged

Examples affected by normalization:

- `ליפטון ילו לייבל100ש1.5*` now normalizes as
  `ליפטון ילו לייבל 100 שקיות`.
- `קמח חיטה לבן +ם` now normalizes as `קמח חיטה לבן`.

The remaining block is evidence quality, not just string cleanup. Several rows
still lack a safe two-sided source candidate, selected-store context, or enough
non-ambiguous product-distinguishing evidence.

## Boundaries

This slice does not write DB rows, activate aliases, enable broad fuzzy
matching, enable default runtime candidate matching, claim arbitrary Hebrew
receipt support, or promote live proof.

## Verification

- `pnpm --dir web exec vitest run src/lib/product-identity/__tests__/normalize-product-name.test.ts --pool=forks --maxWorkers=1`
- `pnpm --dir web exec vitest run src/lib/product-identity/__tests__/offline-match-scorer.test.ts src/lib/product-identity/__tests__/offline-fuzzy-imported-catalog-report-cli.test.ts src/lib/product-identity/__tests__/private-code-runtime-candidate-coverage-report-cli.test.ts src/lib/product-identity/__tests__/unsupported-code-name-candidate-report-cli.test.ts src/lib/product-identity/__tests__/unsupported-code-name-candidate-evaluator-report-cli.test.ts --pool=forks --maxWorkers=1`
- `pnpm --silent --dir web identity:offline-fuzzy-imported-catalog -- --coverage ../docs/data/receipt-overlap-coverage-after-deposit-filter-2026-06-21.json --catalog-fixture ../tmp/offline-fuzzy-imported-catalog-fixture-2026-06-20.json --receipt-source-context ../docs/data/receipt-source-context-overlay-after-deposit-filter-2026-06-21.json --format=json`
- `pnpm --silent --dir web identity:unsupported-code-name-candidates -- --offline-fuzzy-report ../docs/data/offline-fuzzy-imported-catalog-name-normalization-2026-06-21.json --format=json`
- `pnpm --silent --dir web identity:unsupported-code-name-candidate-evaluator -- --offline-fuzzy-report ../docs/data/offline-fuzzy-imported-catalog-name-normalization-2026-06-21.json --format=json`
- `pnpm --silent --dir web identity:private-code-runtime-candidates -- --broader-source-evidence ../docs/data/receipt-corpus-broader-source-evidence-after-deposit-filter-2026-06-21.json --offline-fuzzy-report ../docs/data/offline-fuzzy-imported-catalog-name-normalization-2026-06-21.json --format=json`
- `pnpm --silent --dir web identity:receipt-corpus-mvp-coverage-actions -- --match-rate-report ../docs/data/receipt-corpus-match-rate-gate-after-deposit-filter-2026-06-21.json --source-coverage-report ../docs/data/receipt-corpus-source-coverage-after-private-code-guard-2026-06-20.json --offline-fuzzy-report ../docs/data/offline-fuzzy-imported-catalog-name-normalization-2026-06-21.json --unsupported-name-candidate-report ../docs/data/unsupported-code-name-candidates-name-normalization-2026-06-21.json --format=json`
