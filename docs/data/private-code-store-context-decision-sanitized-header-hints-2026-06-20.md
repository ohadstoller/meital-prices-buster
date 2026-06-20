# Private-Code Store-Context Decision From Sanitized Header Hints - 2026-06-20

## Summary

This read-only follow-up applies the private-code chain-only evaluator and store-context decision reports to the refreshed OCR corpus that now carries fixed sanitized header hints.

The result is still blocked: the corpus has chain context, including OCR-header-derived chain-only context, but it has no selected-store context. Chain-only private codes are therefore not runtime-eligible.

No DB write, alias activation, runtime candidate enablement, broad fuzzy matching, OCR/browser release-gate rerun, arbitrary Hebrew receipt support claim, or live-proof promotion is allowed by this report.

## Evidence

- Private-code chain-only evaluator: [`private-code-chain-only-evaluator-sanitized-header-hints-2026-06-20.json`](./private-code-chain-only-evaluator-sanitized-header-hints-2026-06-20.json)
- Store-context decision: [`private-code-store-context-decision-sanitized-header-hints-2026-06-20.json`](./private-code-store-context-decision-sanitized-header-hints-2026-06-20.json)
- Upstream coverage: [`private-code-runtime-candidate-coverage-sanitized-header-hints-2026-06-20.json`](./private-code-runtime-candidate-coverage-sanitized-header-hints-2026-06-20.json)
- Upstream source-context overlay: [`receipt-source-context-overlay-sanitized-header-hints-2026-06-20.json`](./receipt-source-context-overlay-sanitized-header-hints-2026-06-20.json)

## Results

- Private/non-global receipt rows: `22`.
- Rows with chain context: `22`.
- Rows with selected-store context: `0`.
- Review-only private-code candidate rows: `1`.
- Evaluator-ready private-code rows: `0`.
- Positive guardrail cases: `0`.
- Negative guardrail cases: `0`.
- Selected-store contexts matching locked proof stores: `0`.

The decision report recommends `collect_selected_store_receipt_or_widen_proof_store_scope`.

## Gate Decisions

- Chain-only private-code candidates remain non-runtime evidence.
- Store-level receipt context is still required before private-code rows can enter an evaluator-ready path.
- If the next product decision is to support the current receipt corpus without selected-store context, that must be a separate proof-store widening or unsupported-chain matching strategy, not a hidden relaxation of this gate.

## Verification

- `pnpm --dir web exec vitest run src/lib/product-identity/__tests__/private-code-chain-only-evaluator-report-cli.test.ts src/lib/product-identity/__tests__/private-code-store-context-decision-report-cli.test.ts --pool=forks --maxWorkers=1`
- `pnpm --silent --dir web identity:private-code-chain-only-evaluator -- --private-code-coverage ../docs/data/private-code-runtime-candidate-coverage-sanitized-header-hints-2026-06-20.json --format=json`
- `pnpm --silent --dir web identity:private-code-store-context-decision -- --source-context-overlay ../docs/data/receipt-source-context-overlay-sanitized-header-hints-2026-06-20.json --private-code-evaluator ../docs/data/private-code-chain-only-evaluator-sanitized-header-hints-2026-06-20.json --format=json`
