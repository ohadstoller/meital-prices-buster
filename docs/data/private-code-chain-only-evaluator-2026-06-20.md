# Private-Code Chain-Only Evaluator — 2026-06-20

This strict read-only evaluator consumes the chain-only private-code coverage
refresh and decides whether any review-only private-code candidate is eligible
for runtime candidate matching, fuzzy matching, alias activation, DB writes, or
live proof.

## Evidence

- Machine-readable report:
  [`private-code-chain-only-evaluator-2026-06-20.json`](./private-code-chain-only-evaluator-2026-06-20.json)
- Input coverage report:
  [`private-code-runtime-candidate-coverage-chain-only-private-context-2026-06-20.json`](./private-code-runtime-candidate-coverage-chain-only-private-context-2026-06-20.json)

## Result

- Private/non-global receipt rows: `22`
- Rows with chain context: `22`
- Rows with selected-store context: `0`
- Review-only candidate rows: `1`
- Evaluator-ready rows: `0`
- Positive guardrail cases: `0`
- Negative guardrail cases: `0`

The single review-only row is
`ignored_local_receipt_003:parsed_row_01:3834413`, parsed as
`גל כביסה פרסיל 2.5 ליטר`. It remains blocked because the evidence is
chain-only and not selected-store-specific. The report also requires explicit
positive and near-miss negative guardrail cases before this candidate class can
be considered for any runtime path.

## Gate Status

All capability flags remain false:

- no runtime candidate matching enablement;
- no fuzzy matching enablement;
- no alias activation;
- no DB writes;
- no live proof promotion;
- no arbitrary Hebrew receipt support claim.

## Next Step

The next useful slice is to improve store-level source context for private-code
rows or build explicit positive/negative evaluator cases from selected-store
evidence. If that does not produce evaluator-ready rows, controlled import and
OCR/browser release gates should stay skipped.
