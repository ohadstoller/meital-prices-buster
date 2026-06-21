# Receipt Product-Family Granularity Candidate Quality - 2026-06-21

Status: `candidate_quality_improved_majority_still_blocked`

## Summary

The offline and runtime-shared product-name signal layer now keeps several receipt-overlap product families more specific:

- `פתיתים` and `פסטה` are no longer collapsed into one broad pantry family.
- `חלה` / `חלת` is recognized as bread, so it cannot look compatible with butter.
- `שניצל ... מן הצומח` is recognized as plant-based, while ordinary/fresh schnitzel remains meat.

This is a fail-closed scorer-quality improvement. It reduces unsafe fuzzy/name candidate pressure and does not enable runtime fuzzy matching, default runtime candidates, aliases, DB writes, or customer-facing live proof.

## Evidence

- Offline imported-catalog scorer: [`offline-fuzzy-imported-catalog-family-granularity-2026-06-21.json`](./offline-fuzzy-imported-catalog-family-granularity-2026-06-21.json)
- Source coverage: [`receipt-corpus-source-coverage-family-granularity-2026-06-21.json`](./receipt-corpus-source-coverage-family-granularity-2026-06-21.json)
- Unsupported-code/name candidates: [`unsupported-code-name-candidates-family-granularity-2026-06-21.json`](./unsupported-code-name-candidates-family-granularity-2026-06-21.json)
- Unsupported-code/name evaluator: [`unsupported-code-name-candidate-evaluator-family-granularity-2026-06-21.json`](./unsupported-code-name-candidate-evaluator-family-granularity-2026-06-21.json)
- Private-code coverage: [`private-code-runtime-candidate-coverage-family-granularity-2026-06-21.json`](./private-code-runtime-candidate-coverage-family-granularity-2026-06-21.json)
- Guardrail-ready runtime smoke: [`guardrail-ready-runtime-candidate-smoke-family-granularity-2026-06-21.json`](./guardrail-ready-runtime-candidate-smoke-family-granularity-2026-06-21.json)
- Unmatched clusters: [`receipt-corpus-unmatched-clusters-family-granularity-2026-06-21.json`](./receipt-corpus-unmatched-clusters-family-granularity-2026-06-21.json)
- Global exact-code decision: [`receipt-corpus-global-exact-source-decision-family-granularity-2026-06-21.json`](./receipt-corpus-global-exact-source-decision-family-granularity-2026-06-21.json)
- MVP coverage actions: [`receipt-corpus-mvp-coverage-actions-family-granularity-2026-06-21.json`](./receipt-corpus-mvp-coverage-actions-family-granularity-2026-06-21.json)

## Result

- Category conflict gates increased from `184` to `272`.
- Offline ambiguous pair count dropped from `88` to `78`.
- Private-code ambiguous listed candidate pairs dropped from `39` to `34`.
- Private-code token-overlap blockers dropped from `49` to `48`.
- Review candidates remain `3`; strong review candidates remain `0`.
- Rows counted as located remain `10` out of `31`.
- The diagnostic match rate remains `32.26%`.
- The corpus still needs `9` additional located rows to hit the `60%` target.

Examples from the current corpus:

- `פתיתים אפויים אסם 400-500` no longer has `פסטה אסם תלתלים 500 גרם` as its top candidate; it now prefers another ptitim candidate but remains blocked because the evidence is still not strong enough.
- `שניצל דק טרי פרימיום קג` no longer prefers a plant-based schnitzel candidate; it remains blocked rather than becoming a risky no-code match.
- Butter/bread category confusion is covered by regression tests so future candidate work cannot promote that class of near miss.

## Capability Boundaries

This slice does not:

- write DB rows,
- activate aliases,
- enable broad fuzzy/default runtime matching,
- enable runtime candidates by default,
- use private receipt codes as product truth,
- claim arbitrary Hebrew receipt support,
- rerun Railway/live proof, or
- make the example corpus majority-matched.

## Verification

- `pnpm --dir web exec vitest run src/lib/product-identity/__tests__/product-name-signals.test.ts src/lib/product-identity/__tests__/offline-match-scorer.test.ts --pool=forks --maxWorkers=1`
- `pnpm --silent --dir web identity:offline-fuzzy-imported-catalog -- --coverage ../docs/data/receipt-overlap-coverage-fallback-filter-corpus-rerun-2026-06-21.json --catalog-fixture ../tmp/offline-fuzzy-imported-catalog-fixture-2026-06-20.json --receipt-source-context ../docs/data/receipt-source-context-overlay-fallback-filter-2026-06-21.json --format=json`
- `pnpm --silent --dir web identity:receipt-corpus-source-coverage -- --corpus ../docs/data/receipt-overlap-coverage-fallback-filter-corpus-rerun-2026-06-21.json --source-backed-report ../docs/data/source-backed-alias-candidates-name-cleanup-2026-06-19.json --format=json`
- `pnpm --silent --dir web identity:unsupported-code-name-candidates -- --offline-fuzzy-report ../docs/data/offline-fuzzy-imported-catalog-family-granularity-2026-06-21.json --format=json`
- `pnpm --silent --dir web identity:unsupported-code-name-candidate-evaluator -- --offline-fuzzy-report ../docs/data/offline-fuzzy-imported-catalog-family-granularity-2026-06-21.json --format=json`
- `pnpm --silent --dir web identity:private-code-runtime-candidates -- --broader-source-evidence ../docs/data/receipt-corpus-broader-source-evidence-composite-cleanup-2026-06-21.json --offline-fuzzy-report ../docs/data/offline-fuzzy-imported-catalog-family-granularity-2026-06-21.json --format=json`
- `pnpm --silent --dir web identity:receipt-corpus-unmatched-clusters -- --match-rate-report ../docs/data/receipt-corpus-match-rate-gate-fallback-filter-corpus-rerun-2026-06-21.json --source-coverage-report ../docs/data/receipt-corpus-source-coverage-family-granularity-2026-06-21.json --offline-fuzzy-report ../docs/data/offline-fuzzy-imported-catalog-family-granularity-2026-06-21.json --format=json`
- `pnpm --silent --dir web identity:guardrail-ready-runtime-smoke -- --unsupported-name-candidate-evaluator-report ../docs/data/unsupported-code-name-candidate-evaluator-family-granularity-2026-06-21.json --format=json`
- `pnpm --silent --dir web identity:receipt-corpus-global-exact-source-decision -- --unmatched-cluster-report ../docs/data/receipt-corpus-unmatched-clusters-family-granularity-2026-06-21.json --broader-source-evidence ../docs/data/receipt-corpus-broader-source-evidence-composite-cleanup-2026-06-21.json --format=json`
- `pnpm --silent --dir web identity:receipt-corpus-mvp-coverage-actions -- --match-rate-report ../docs/data/receipt-corpus-match-rate-gate-fallback-filter-corpus-rerun-2026-06-21.json --source-coverage-report ../docs/data/receipt-corpus-source-coverage-family-granularity-2026-06-21.json --offline-fuzzy-report ../docs/data/offline-fuzzy-imported-catalog-family-granularity-2026-06-21.json --unsupported-name-candidate-report ../docs/data/unsupported-code-name-candidates-family-granularity-2026-06-21.json --unsupported-name-candidate-evaluator-report ../docs/data/unsupported-code-name-candidate-evaluator-family-granularity-2026-06-21.json --guardrail-runtime-smoke-report ../docs/data/guardrail-ready-runtime-candidate-smoke-family-granularity-2026-06-21.json --format=json`
