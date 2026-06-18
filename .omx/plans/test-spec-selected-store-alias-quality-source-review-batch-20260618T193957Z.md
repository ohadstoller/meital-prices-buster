# Test Spec: Selected-Store Alias Quality And Source-Review Batch

## Required Checks

- Targeted alias-candidate CLI tests pass.
- Candidate report JSON validates and includes:
  - `candidate_counts.activation_relevant_ambiguous_normalized_aliases`,
  - `candidate_quality.pruned_global_barcode_mismatch_candidates`,
  - `candidate_quality.source_backed_rows_without_barcode_compatible_canonical`.
- Promotion gate JSON validates and blocks activation unless:
  - false positives `0`,
  - wrong-canonical matches `0`,
  - ambiguous activation aliases `0`,
  - source-review/gold coverage is complete.
- Alias activation dry-run or write report validates; write mode is allowed only if the gate approves new candidates.
- DB source-of-truth evaluator is rerun when aliases are newly activated.
- OCR benchmark ground-truth and metrics reports validate and keep parser feed disabled unless strict acceptance says otherwise.
- Railway source binding readback records the `web` service repo/branch and deployment state without committing secrets.
- `pnpm --dir web exec tsc --noEmit`, lint, and relevant targeted tests pass unless a documented external blocker prevents a check.

## Non-Goals

- No live DB canonical/source/product/price import.
- No runtime fuzzy matching.
- No broad live-proof gate clearing.
- No raw OCR payloads, receipt paths, or secrets in committed evidence.
