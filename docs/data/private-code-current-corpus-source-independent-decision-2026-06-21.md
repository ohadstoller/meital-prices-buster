# Private-Code Current-Corpus Source-Independent Decision - 2026-06-21

Machine-readable evidence:
[`private-code-runtime-candidate-coverage-current-corpus-2026-06-21.json`](./private-code-runtime-candidate-coverage-current-corpus-2026-06-21.json)

This read-only refresh updates the private/chain-code coverage semantics for the
current local receipt corpus. Private receipt codes are still not product truth,
but selected-store receipt context is no longer treated as a prerequisite for
source-independent name/package candidate evaluation. This matches the MVP
strategy where a receipt may come from a store outside Meital's imported store
catalog.

## Result

Status: `review_only_private_code_candidates_present`.

- Private/non-global receipt rows: `22`
- Rows with offline fuzzy rows: `21`
- Rows missing the same-corpus offline fuzzy row: `1`
- Rows with chain context: `21`
- Rows with store context: `0`
- Rows with review candidates: `1`
- Rows needing parser/scorer quality improvement: `20`

## Candidate Ready For Evaluator Packet

| Receipt row | Receipt name | Receipt code | Candidate | Score band | Current prices |
| --- | --- | --- | --- | --- | ---: |
| `ignored_local_receipt_003:parsed_row_01:3834413` | `גל כביסה פרסיל 2.5 ליטר` | `3834413` | `גל כביסה פרסיל 2.5 ליטר` | `review_candidate` | `1` |

## Decision

- The private receipt code is ignored as source truth.
- Chain/store context can help diagnostics, but it is not product identity.
- Store context is not required before a strong source-independent name/package
  candidate can move to evaluator packet work.
- This report does not enable runtime candidate matching, broad fuzzy matching,
  alias activation, DB writes, or broad Hebrew receipt support.

## Next Safe Work

1. Build/evaluate the source-independent evaluator packet for the one
   review-candidate row.
2. Improve parser/scorer quality for the `20` private rows whose current
   candidates remain blocked by token overlap, ambiguity, or weak evidence.
3. Rerun the match-rate gate and local browser smoke only after a safe evaluator
   or scorer gate moves.
