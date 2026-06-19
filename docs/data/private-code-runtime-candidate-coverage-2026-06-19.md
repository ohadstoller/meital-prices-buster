# Private-Code Runtime Candidate Coverage — 2026-06-19

Machine-readable evidence:

- [`private-code-runtime-candidate-coverage-2026-06-19.json`](./private-code-runtime-candidate-coverage-2026-06-19.json)

## Result

Status: `blocked_no_evaluator_ready_private_code_candidates`

This read-only report joins the private/non-global receipt-code rows from the broader source-evidence inspection to the offline fuzzy imported-catalog candidate report. It does not enable runtime matching or write truth data.

## Counts

- Private/non-global candidate codes: `19`
- Private/non-global receipt rows: `22`
- Offline fuzzy rows found: `22`
- Offline fuzzy rows missing: `0`
- Candidate pairs listed: `110`
- Blocked candidate pairs: `110`
- Rows with all candidates blocked: `22`
- Rows with review candidates: `0`
- Rows with strong review candidates: `0`

## Main Blockers

- `110` candidate pairs still carry `private_code_without_chain_context`.
- `108` candidate pairs still carry `token_overlap_too_low`.
- `67` candidate pairs still carry `ambiguous_score_tie`.

The report preserves receipt unit-price fields for downstream safety, but none of the current private-code candidates are evaluator-ready or customer-facing match evidence.

## Gates Kept Closed

- No DB writes.
- No canonical/source/store-price import.
- No alias activation.
- No runtime candidate enablement.
- No fuzzy matching.
- No live-proof promotion.
- No arbitrary Hebrew receipt support claim.

## Next Tasks

1. Improve private-code/name candidate quality by adding better chain-context, package/quantity, and noisy-prefix handling in offline evaluation.
2. Rerun the private-code coverage report after any scorer/parser improvement.
3. Only if review/evaluator-ready candidates appear, run a separate strict evaluator/import/live-smoke gate.
