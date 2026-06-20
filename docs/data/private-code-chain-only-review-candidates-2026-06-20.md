# Private-Code Chain-Only Review Candidate Refresh — 2026-06-20

This strict diagnostic slice relaxes one offline scorer gate only:
chain-private receipt rows with matching chain context but no selected-store
context may now surface as review-only name/package candidates. It does not
make those rows runtime-matchable, fuzzy-matchable, alias-approved, importable,
or customer-facing.

## Evidence

- Offline imported-catalog candidate report:
  [`offline-fuzzy-imported-catalog-candidates-chain-only-private-context-2026-06-20.json`](./offline-fuzzy-imported-catalog-candidates-chain-only-private-context-2026-06-20.json)
- Private-code runtime-candidate coverage:
  [`private-code-runtime-candidate-coverage-chain-only-private-context-2026-06-20.json`](./private-code-runtime-candidate-coverage-chain-only-private-context-2026-06-20.json)

## Result

- Parsed receipt rows scored: `40`
- Catalog canonical products scored: `10,389`
- Catalog source rows scored: `11,402`
- Candidate pairs scored: `415,560`
- Review candidates: `1`
- Strong review candidates: `0`
- Private/non-global receipt rows: `22`
- Private/non-global rows with chain context: `22`
- Private/non-global rows with store context: `0`
- Private/non-global rows with review candidates: `1`
- Private/non-global rows with all candidates blocked: `21`

The single review-only private-code candidate is
`ignored_local_receipt_003:parsed_row_01:3834413`, parsed as
`מבצע: גל כביסה פרסיל 2.5 ליטר`, with matching chain context and no selected
store context. It carries the explicit non-hard blocker
`private_code_chain_only_review_only` and remains a diagnostic candidate only.

## Gate Status

All capability flags remain false:

- no alias activation;
- no DB writes;
- no runtime candidate matching enablement;
- no fuzzy matching enablement;
- no arbitrary Hebrew receipt support claim;
- no live proof promotion.

Private-code conflicts still hard-block when both sides carry different
chain-private source codes. Valid global barcode misses still require exact-code
matching and do not fall back to fuzzy/name matching.

## Next Step

The next useful slice is an evaluator-focused review of this new review-only
candidate class. That slice must add explicit positive/negative guardrail cases
before any runtime candidate path or controlled import can be considered.
