# PRD — Private-Code Name Candidate Quality

## Objective

Improve offline name candidate signal for private/non-global OCR rows while preserving every fail-closed gate.

## Requirements

- Normalize only clearly mechanical receipt/catalog text noise.
- Keep private-code rows blocked unless they have valid source context.
- Do not change thresholds, runtime flags, DB import behavior, alias activation, fuzzy matching, or live-proof semantics.
- Add tests proving the improved normalization and unchanged private-code blocking behavior.

## Acceptance

- Targeted normalizer/scorer tests pass.
- Status/docs describe this as a signal-quality slice only.
- The next step remains an evidence rerun before any controlled import/evaluator decision.
