# Hebrew Token Variant Candidate Quality Refresh

Date: 2026-06-21

This refresh keeps the imported-catalog fuzzy/name path offline and review-only, but
reduces a false blocker caused by Hebrew full-plural vs construct-plural product
category tokens.

## Change

- Added candidate-scoring token variants for the product-category token pair
  `חטיפים` / `חטיפי`.
- Applied the same token semantics to the offline imported-catalog prefilter so a
  plausible row is not filtered before scorer guardrails run.
- Did not enable runtime fuzzy matching, active aliases, DB writes, controlled
  import, OCR acceptance, or live-proof promotion.

## Evidence

- Offline fuzzy report:
  [`offline-fuzzy-imported-catalog-hebrew-token-variants-2026-06-21.json`](./offline-fuzzy-imported-catalog-hebrew-token-variants-2026-06-21.json)
- Unsupported-code/name report:
  [`unsupported-code-name-candidates-hebrew-token-variants-2026-06-21.json`](./unsupported-code-name-candidates-hebrew-token-variants-2026-06-21.json)
- Unsupported-code/name evaluator:
  [`unsupported-code-name-candidate-evaluator-hebrew-token-variants-2026-06-21.json`](./unsupported-code-name-candidate-evaluator-hebrew-token-variants-2026-06-21.json)
- Private-code runtime-candidate coverage:
  [`private-code-runtime-candidate-coverage-hebrew-token-variants-2026-06-21.json`](./private-code-runtime-candidate-coverage-hebrew-token-variants-2026-06-21.json)
- MVP coverage action aggregation:
  [`receipt-corpus-mvp-coverage-actions-hebrew-token-variants-2026-06-21.json`](./receipt-corpus-mvp-coverage-actions-hebrew-token-variants-2026-06-21.json)

## Result

- Receipt row `חטיפים מתוקים עלית 390 גרם` vs official
  `מיקס מיני חטיפי עלית390ג` moved from `token_overlap_too_low` blocked to a
  weak source-backed diagnostic candidate.
- Private/non-global rows with all candidates blocked dropped from `17` to `16`.
- Review candidates remain `1`.
- Strong review candidates remain `0`.
- Evaluator-ready unsupported/name rows remain `0`.
- Corpus located rows remain `9 / 41`, still below the diagnostic `60%` majority
  target; `16` additional located rows are still needed.

## Verification

- `pnpm --dir web exec vitest run src/lib/product-identity/__tests__/offline-match-scorer.test.ts --pool=forks --maxWorkers=1`
- `pnpm --dir web exec vitest run src/lib/product-identity/__tests__/offline-fuzzy-imported-catalog-report-cli.test.ts src/lib/product-identity/__tests__/private-code-runtime-candidate-coverage-report-cli.test.ts src/lib/product-identity/__tests__/unsupported-code-name-candidate-report-cli.test.ts src/lib/product-identity/__tests__/unsupported-code-name-candidate-evaluator-report-cli.test.ts src/lib/product-identity/__tests__/receipt-corpus-mvp-coverage-action-report-cli.test.ts --pool=forks --maxWorkers=1`

## Next

Continue improving guarded name/package scorer quality for the remaining private
and no-code rows, then rerun the match-rate gate and local browser smoke only
after a safe import or scorer gate actually moves located-row coverage.
