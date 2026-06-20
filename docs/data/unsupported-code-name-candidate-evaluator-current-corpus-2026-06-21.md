# Unsupported-Code Name Candidate Evaluator - Current Corpus - 2026-06-21

Machine-readable evidence:
[`unsupported-code-name-candidate-evaluator-current-corpus-2026-06-21.json`](./unsupported-code-name-candidate-evaluator-current-corpus-2026-06-21.json)

This read-only evaluator checks the single unsupported/private-code
name-package candidate produced from the current `42`-row receipt corpus.

## Result

- Unsupported candidate rows: `1`
- Guardrail cases: `6`
- Positive cases: `2`
- Negative cases: `4`
- False positives: `0`
- Wrong-canonical matches: `0`
- True-positive matches: `2`
- True-negative blocks: `4`

Status: `blocked_guardrails_ready_runtime_smoke_required`.

The evaluated row is the Persil laundry gel candidate:

- receipt row: `ignored_local_receipt_003:parsed_row_01:3834413`
- candidate: `cp_catalog_search_single_shufersal_179_7290016509786`
- candidate name: `גל כביסה פרסיל 2.5 ליטר`
- score band: `review_candidate`

## Boundaries

The evaluator passes its guardrail cases, but this artifact still does not
enable runtime candidate matching, broad fuzzy matching, alias activation, DB
writes, arbitrary Hebrew receipt support, or live-proof promotion. The next gate
is local OCR/API/browser smoke with the explicit runtime candidate flags enabled.
Machine consumers must treat top-level `capability_flags` as authoritative;
nested guardrail capability flags are readiness-only and cannot enable runtime
matching without the local smoke gate.
