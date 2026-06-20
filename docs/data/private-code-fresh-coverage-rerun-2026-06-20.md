# Private-Code Fresh Coverage Rerun — 2026-06-20

## Inputs

- Fresh offline fuzzy report: [`offline-fuzzy-imported-catalog-candidates-2026-06-20.json`](./offline-fuzzy-imported-catalog-candidates-2026-06-20.json)
- Private-code coverage report: [`private-code-runtime-candidate-coverage-fresh-2026-06-20.json`](./private-code-runtime-candidate-coverage-fresh-2026-06-20.json)
- Catalog fixture source: ignored local offline-fuzzy catalog fixture

## Offline Fuzzy Result

- `parsed_rows=39`
- `receipt_source_contexts_loaded=0`
- `receipt_source_contexts_applied=0`
- `catalog_canonical_products=10389`
- `catalog_source_rows=11402`
- `catalog_current_price_rows=11402`
- `candidate_pairs_scored=405171`
- `rows_with_review_candidates=1`
- `rows_with_strong_review_candidates=0`

The single offline review candidate is not a private-code candidate that can move customer-facing gates.

## Private-Code Coverage Result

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

Compared with the stale-input report, token-overlap hard gates improved from `108` to `84`, but every listed private-code candidate is still blocked.

## Decision

No controlled import, evaluator/import cycle, alias activation, runtime enablement, OCR/API/browser release gate, or live-proof movement is allowed from this evidence.

The source-context scorer path has since been implemented in [`private-code-source-context-scorer-2026-06-20.md`](./private-code-source-context-scorer-2026-06-20.md), but the current sanitized receipt corpus still applies `0` chain/store source contexts to private-code rows. Next useful work is to collect sanitized receipt source context in the OCR corpus pipeline or to focus on broader exact/global-code coverage without weakening false-positive safety.
