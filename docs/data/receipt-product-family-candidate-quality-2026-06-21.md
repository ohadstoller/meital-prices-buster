# Receipt Product-Family Candidate Quality - 2026-06-21

## Summary

The offline product-candidate scorer now infers coarse product-family/category evidence from clear Hebrew product names when explicit category data is missing. This is used only as evidence for candidate scoring and blocking:

- shared clear families, such as `גל כביסה`, `חטיפים`, or `שעועית`, can remove the generic `missing_category_evidence` blocker;
- conflicting clear families, such as a receipt `טורטיה זרעי ציה` row against a catalog `זרעי ציה` row, now produce a `category_conflict` hard gate;
- one-sided flour/product-processing descriptors, such as receipt `קמח חיטה לבן סיבים` against catalog `קמח חיטה מלאה`, `קמח חיטה לבן מנופה`, or plain `קמח לבן`, now produce a `variant_token_conflict` hard gate instead of remaining weak candidates;
- runtime fuzzy/default matching remains disabled, and these reports still cannot write DB rows or activate aliases.

## Evidence

- Offline imported-catalog scorer: [`offline-fuzzy-imported-catalog-product-family-2026-06-21.json`](./offline-fuzzy-imported-catalog-product-family-2026-06-21.json)
- Unsupported-code/name candidates: [`unsupported-code-name-candidates-product-family-2026-06-21.json`](./unsupported-code-name-candidates-product-family-2026-06-21.json)
- Unsupported-code/name evaluator: [`unsupported-code-name-candidate-evaluator-product-family-2026-06-21.json`](./unsupported-code-name-candidate-evaluator-product-family-2026-06-21.json)
- Private-code coverage: [`private-code-runtime-candidate-coverage-product-family-2026-06-21.json`](./private-code-runtime-candidate-coverage-product-family-2026-06-21.json)
- Private-code evaluator handoff: [`private-code-source-independent-evaluator-product-family-2026-06-21.json`](./private-code-source-independent-evaluator-product-family-2026-06-21.json)
- MVP coverage actions: [`receipt-corpus-mvp-coverage-actions-product-family-2026-06-21.json`](./receipt-corpus-mvp-coverage-actions-product-family-2026-06-21.json)
- Post-smoke MVP coverage actions: [`receipt-corpus-mvp-coverage-actions-after-runtime-smoke-2026-06-21.json`](./receipt-corpus-mvp-coverage-actions-after-runtime-smoke-2026-06-21.json)

## Current Result

- Accepted parsed receipt rows: `35`
- Customer-facing cheaper rows: `4`
- Located but not cheaper rows: `6`
- Rows counted as located/matched: `10`
- True unmatched rows: `25`
- Diagnostic match rate: `28.57%`
- Diagnostic majority target: `60%` / `21` located rows
- Additional located rows needed for majority: `11`

Candidate-quality changes versus the prior composite/option cleanup evidence:

- Offline ambiguous pair count dropped from `94` to `88`.
- Private-code ambiguous listed candidate pairs remain `39`.
- Private-code token-overlap blockers remain `49`.
- Offline scorer now reports `184` explicit `category_conflict` hard gates instead of leaving these as generic missing-category diagnostics.
- Offline weak candidates dropped from `3` to `0`; the flour/fiber receipt row is now blocked by `variant_token_conflict` against whole-wheat, sifted, and plain flour candidates.
- Offline `variant_token_conflict` hard gates are now `1347`.
- Private-code rows with all candidates blocked increased from `11` to `12`, review-only candidates remain `2`, strong-review candidates remain `0`, and source-independent evaluator handoff still requires local OCR/browser smoke before runtime use.

## Capability Boundaries

This slice does not:

- write DB rows,
- activate aliases,
- enable broad fuzzy/default runtime matching,
- treat private receipt codes as product truth,
- promote review-only candidates into customer-facing matches,
- claim arbitrary Hebrew receipt support,
- promote live proof, or
- make the example corpus majority-matched.

## Verification

- `pnpm --dir web exec vitest run src/lib/product-identity/__tests__/offline-match-scorer.test.ts --pool=forks --maxWorkers=1`
- `pnpm --dir web exec vitest run src/lib/product-identity/__tests__/product-name-signals.test.ts src/lib/product-identity/__tests__/offline-match-scorer.test.ts src/lib/product-identity/__tests__/runtime-candidate-scorer.test.ts src/lib/product-identity/__tests__/receipt-corpus-mvp-coverage-action-report-cli.test.ts --pool=forks --maxWorkers=1`
- `pnpm --silent --dir web identity:offline-fuzzy-imported-catalog -- --coverage ../docs/data/receipt-overlap-coverage-composite-cleanup-corpus-rerun-2026-06-21.json --catalog-fixture ../tmp/offline-fuzzy-imported-catalog-fixture-2026-06-20.json --receipt-source-context ../docs/data/receipt-source-context-overlay-composite-cleanup-2026-06-21.json --format=json`
- `pnpm --silent --dir web identity:unsupported-code-name-candidates -- --offline-fuzzy-report ../docs/data/offline-fuzzy-imported-catalog-product-family-2026-06-21.json --format=json`
- `pnpm --silent --dir web identity:unsupported-code-name-candidate-evaluator -- --offline-fuzzy-report ../docs/data/offline-fuzzy-imported-catalog-product-family-2026-06-21.json --format=json`
- `pnpm --silent --dir web identity:private-code-runtime-candidates -- --broader-source-evidence ../docs/data/receipt-corpus-broader-source-evidence-composite-cleanup-2026-06-21.json --offline-fuzzy-report ../docs/data/offline-fuzzy-imported-catalog-product-family-2026-06-21.json --format=json`
- `pnpm --silent --dir web identity:private-code-source-independent-evaluator -- --private-code-coverage ../docs/data/private-code-runtime-candidate-coverage-product-family-2026-06-21.json --unsupported-code-name-evaluator ../docs/data/unsupported-code-name-candidate-evaluator-product-family-2026-06-21.json --format=json`
- `pnpm --silent --dir web identity:receipt-corpus-mvp-coverage-actions -- --match-rate-report ../docs/data/receipt-corpus-match-rate-gate-composite-cleanup-corpus-rerun-2026-06-21.json --source-coverage-report ../docs/data/receipt-corpus-source-coverage-composite-cleanup-corpus-rerun-2026-06-21.json --offline-fuzzy-report ../docs/data/offline-fuzzy-imported-catalog-product-family-2026-06-21.json --unsupported-name-candidate-report ../docs/data/unsupported-code-name-candidates-product-family-2026-06-21.json --format=json`
- `pnpm --silent --dir web identity:receipt-corpus-mvp-coverage-actions -- --match-rate-report ../docs/data/receipt-corpus-match-rate-gate-composite-cleanup-corpus-rerun-2026-06-21.json --source-coverage-report ../docs/data/receipt-corpus-source-coverage-composite-cleanup-corpus-rerun-2026-06-21.json --offline-fuzzy-report ../docs/data/offline-fuzzy-imported-catalog-product-family-2026-06-21.json --unsupported-name-candidate-report ../docs/data/unsupported-code-name-candidates-product-family-2026-06-21.json --unsupported-name-candidate-evaluator-report ../docs/data/unsupported-code-name-candidate-evaluator-product-family-2026-06-21.json --guardrail-runtime-smoke-report ../docs/data/guardrail-ready-runtime-candidate-smoke-product-family-2026-06-21.json --format=json`
