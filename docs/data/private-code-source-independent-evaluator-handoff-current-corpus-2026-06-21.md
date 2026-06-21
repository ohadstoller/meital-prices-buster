# Private-Code Source-Independent Evaluator Handoff - Current Corpus - 2026-06-21

Machine-readable evidence:
[`private-code-source-independent-evaluator-handoff-current-corpus-2026-06-21.json`](./private-code-source-independent-evaluator-handoff-current-corpus-2026-06-21.json)

This read-only handoff connects the refreshed private-code coverage report to
the unsupported-code/name evaluator. It confirms that private receipt codes stay
non-truth while source-independent name/package candidates can move through the
guardrail evaluator without requiring selected-store receipt context.

## Result

Status: `blocked_evaluator_ready_runtime_smoke_required`.

- Private review candidate rows: `1`
- Evaluator-mapped rows: `1`
- Missing evaluator rows: `0`
- Wrong evaluator-candidate rows: `0`
- Guardrail cases: `6`
- False positives: `0`
- Wrong-canonical matches: `0`
- True-positive matches: `2`
- True-negative blocks: `4`

## Evaluated Candidate

| Receipt row | Receipt name | Receipt code | Candidate | Guardrail status |
| --- | --- | --- | --- | --- |
| `ignored_local_receipt_003:parsed_row_01:3834413` | `גל כביסה פרסיל 2.5 ליטר` | `3834413` | `cp_catalog_search_single_shufersal_179_7290016509786` | `evaluator_guardrails_passed_runtime_smoke_required` |

## Boundaries

- The private receipt code is ignored as source truth.
- Chain/store context is not product identity.
- This report does not enable runtime candidate matching, broad fuzzy matching,
  alias activation, DB writes, arbitrary Hebrew receipt support, or live proof.
- The next gate is local OCR/API/browser smoke with explicit runtime-candidate
  flags, plus continued parser/scorer quality work for the remaining private
  rows.
