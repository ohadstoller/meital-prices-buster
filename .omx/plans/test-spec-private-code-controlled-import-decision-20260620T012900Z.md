# Test Spec — Private-Code Controlled Import Decision

## Verification

Parse [`docs/data/private-code-runtime-candidate-coverage-2026-06-20.json`](../../docs/data/private-code-runtime-candidate-coverage-2026-06-20.json) and confirm:

- `rows_with_review_candidates=0`
- `rows_with_strong_review_candidates=0`
- capability flags are all false

No import/evaluator command should run unless those conditions change in a fresh evidence artifact.
