# PRD: Backend Review Decision Input File Scaffold

Created: 2026-06-14T15:57:26Z

## Objective

Add the actual empty/pending review-decision input scaffold for the 52-case MVP proof scope. The artifact is a future human-editable input file, but current rows must remain empty and blocked.

## Scope

- Add `docs/data/mvp-review-decision-inputs.json` with all 52 cases.
- Add a strict schema document for the artifact.
- Add a DB-independent loader/validator/report builder.
- Add a CLI report that validates the artifact against the generated review-decision input contract.
- Add unit, CLI, and static/schema tests.
- Update `docs/STATUS.md` to mark the scaffold complete and keep next gates accurate.

## Artifact Contract

The input artifact must include:

- `artifact_version = "1.0"`
- `artifact_kind = "db_independent_review_decision_inputs"`
- `status = "pending_review_decision_inputs_empty"`
- `source_contract_ref = "docs/data/mvp-review-decision-input-contract.md"`
- `summary.case_count = 52`
- `summary.pending_human_gold_label_inputs = 52`
- `summary.pending_source_review_inputs = 52`
- zero recorded/accepted/rejected/promotion counts
- all 52 rows from the current contract
- per-row `human_gold_label_input.state = "pending"`
- per-row `source_review_input.state = "pending"`
- per-row outcome/reviewer/timestamp/notes as `null`
- per-row `evidence_refs = []`
- per-row downstream promotion flags as false

## Report Semantics

The report must:

- Return blocked-valid status and exit code 0 for the checked-in empty scaffold.
- Return invalid status and exit code 1 when a row is filled, missing, duplicated, out of order, has wrong allowed outcomes, has missing disallowed outcomes, or promotes downstream flags.
- Fail stderr-only for argument/bootstrap/malformed JSON errors.

## Exclusions

- No real review decisions.
- No approval records.
- No source-review acceptance.
- No DB writes or imports.
- No OCR/provider integration.
- No runtime matching or alias activation.
- No API/frontend changes.
- No Railway/deployment changes.
- No source-resolution evidence changes.

## Acceptance Criteria

- The artifact contains exactly 52 rows and all are pending/empty.
- The report validates the artifact against the generated contract.
- Tests prove fail-closed behavior for filled outcomes and drift.
- Targeted tests, full test suite, typecheck, lint, CLI smoke, review, follow-up, commit, and push complete.
