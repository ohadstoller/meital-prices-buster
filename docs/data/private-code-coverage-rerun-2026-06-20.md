# Private-Code Coverage Rerun — 2026-06-20

## Result

The private-code runtime coverage join was rerun and wrote machine-readable evidence to [`private-code-runtime-candidate-coverage-2026-06-20.json`](./private-code-runtime-candidate-coverage-2026-06-20.json).

The report remains blocked:

- `status=blocked_no_evaluator_ready_private_code_candidates`
- `private_or_non_global_candidate_codes=19`
- `private_or_non_global_receipt_rows=22`
- `offline_rows_found=22`
- `candidate_pairs_listed=110`
- `blocked_candidate_pairs=110`
- `rows_with_review_candidates=0`
- `rows_with_strong_review_candidates=0`

## Freshness Caveat

This is not a fresh DB-backed offline fuzzy rerun after the parser/scorer quality change. The local shell currently has no `DATABASE_URL` or `TEST_DATABASE_URL`, and no expanded imported-catalog fixture exists in the repo for `identity:offline-fuzzy-imported-catalog --catalog-fixture`.

Because of that, the rerun used the latest committed offline fuzzy artifact:

- `docs/data/offline-fuzzy-imported-catalog-candidates-2026-06-19.json`

## Decision

Keep controlled evaluator/import and OCR/browser release gates blocked. The stale-input report still has no review/strong-review private-code candidates, and the missing DB-backed rerun means there is no safe basis to import, activate, or present new customer-facing matches.

## Next

Restore a usable local or Railway `DATABASE_URL`, or add a sanitized expanded-catalog fixture, then regenerate the offline fuzzy report and rerun this coverage gate.
