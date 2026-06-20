# Private-Code Name Candidate Quality Improvement — 2026-06-20

## Scope

This slice improves offline private-code/name candidate quality without changing any product-truth, import, alias, fuzzy, runtime, or live-proof gate.

## Implemented

- Leading receipt noise is stripped only when it appears as a deal or personal-coupon prefix, such as `מבצע:` or `קופ. אישי הנחה`.
- A narrow catalog abbreviation is normalized from `כב.` to `כביסה` so laundry product names compare more consistently.
- The Hebrew gram abbreviation `גר` now normalizes to `גרם`.
- Scorer coverage now asserts that a better-normalized private-code candidate remains blocked by `private_code_without_chain_context` and cannot activate aliases or runtime matching.

## Verification

- `pnpm --dir web exec vitest run src/lib/product-identity/__tests__/normalize-product-name.test.ts src/lib/product-identity/__tests__/offline-match-scorer.test.ts --pool=forks --maxWorkers=1`

Result: passed, 2 files / 39 tests.

## Gates

No safety gate moved in this slice:

- `mayActivateAliases=false`
- `mayEnableFuzzyMatching=false`
- `mayMatchRuntime=false`
- `mayWriteDbTruth=false`
- `mayPromoteLiveProof=false`

Next required step: rerun the private-code coverage report after these parser/scorer improvements and decide from evidence whether strict import/evaluator work is still blocked.
