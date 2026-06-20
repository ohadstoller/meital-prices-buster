# Private-Code Source-Context Scorer — 2026-06-20

## What Changed

The offline imported-catalog fuzzy report now supports an explicit sanitized receipt source-context overlay through `--receipt-source-context`.

The scorer now treats private-code evidence more precisely:

- Private receipt code + missing chain/store context remains blocked by `private_code_without_chain_context`.
- Private receipt code + matching chain/store context + global catalog barcode can become review-only name evidence.
- Different private codes in the same chain/store context still block with `private_code_conflict`.

This is an offline evidence improvement only. It does not enable runtime fuzzy matching, runtime candidate matching, DB writes, canonical/source imports, alias activation, OCR/browser release gates, or live-proof promotion.

## Fresh Rerun

Fresh report inputs:

- [`offline-fuzzy-imported-catalog-candidates-2026-06-20.json`](./offline-fuzzy-imported-catalog-candidates-2026-06-20.json)
- [`private-code-runtime-candidate-coverage-fresh-2026-06-20.json`](./private-code-runtime-candidate-coverage-fresh-2026-06-20.json)

Offline fuzzy counts:

- `parsed_rows=39`
- `receipt_source_contexts_loaded=0`
- `receipt_source_contexts_applied=0`
- `catalog_canonical_products=10389`
- `catalog_source_rows=11402`
- `catalog_current_price_rows=11402`
- `candidate_pairs_scored=405171`
- `rows_with_review_candidates=1`
- `rows_with_strong_review_candidates=0`

Private-code coverage counts:

- `status=blocked_no_evaluator_ready_private_code_candidates`
- `private_or_non_global_candidate_codes=19`
- `private_or_non_global_receipt_rows=22`
- `offline_rows_found=22`
- `candidate_pairs_listed=110`
- `blocked_candidate_pairs=110`
- `rows_with_review_candidates=0`
- `rows_with_strong_review_candidates=0`
- `rows_with_all_candidates_blocked=22`
- `private_code_hard_gate_candidate_pairs=110`
- `token_overlap_too_low_candidate_pairs=84`
- `ambiguous_score_tie_candidate_pairs=79`

## Gate Decision

No controlled import/evaluator cycle is allowed from this rerun.

Reason: the current sanitized OCR corpus does not include approved chain/store source context for the private-code receipt rows, so every listed private-code candidate remains blocked. The new source-context path is ready for future sanitized context inputs, but this evidence does not produce strict candidates.

## Next Useful Work

Either collect sanitized receipt source context in the OCR corpus pipeline or focus on broader exact/global-code coverage. Do not infer store context from receipt images as production truth and do not activate runtime fuzzy matching from this report.
