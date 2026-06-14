# PRD: Backend Receipt Input Acceptance Scaffold

Created: 2026-06-14T16:24:43Z

## Objective

Add a DB-independent receipt-input acceptance scaffold for the existing local receipt image surrogates. The scaffold should map four test-only candidate surrogates to the four official MVP receipt placeholders while keeping acceptance blocked.

## Scope

- Add `docs/data/mvp-receipt-input-acceptance-scaffold.json`.
- Add `docs/data/mvp-receipt-input-acceptance-scaffold.schema.json`.
- Add a loader/validator/report builder and CLI.
- Add tests covering the blocked-valid path and fail-closed drift/promotion cases.
- Update `docs/STATUS.md` to mark the scaffold complete while keeping real receipt acceptance pending.

## Artifact Contract

The scaffold must include:

- `artifact_version = "1.0"`
- `artifact_kind = "db_independent_receipt_input_acceptance_scaffold"`
- `status = "blocked_acceptance_scaffold_no_receipts_accepted"`
- refs to the receipt collection contract, intake manifest, surrogate artifact, and source-resolution evidence
- four candidate rows, one per official receipt placeholder
- candidate surrogate IDs:
  - `receipt_surrogate_shufersal_uploaded_20260610_01`
  - `receipt_surrogate_shufersal_uploaded_20260610_02`
  - `receipt_surrogate_rami_levy_uploaded_20260610_04`
  - `receipt_surrogate_rami_levy_uploaded_20260610_05`
- excluded surrogate ID:
  - `receipt_surrogate_unknown_uploaded_20260610_03`
- future input fields for `real_redacted_receipt` and `manual_demo_lines`
- future OCR/manual line fields as empty placeholders only
- all acceptance, matching-demo, OCR benchmark, evaluator, live-proof, DB/import, API/frontend, Railway, and source-resolution update flags false

## Report Semantics

The report must:

- return blocked-valid status and exit code 0 for the checked-in scaffold
- validate scaffold rows against the official receipt placeholders and surrogate artifact
- reject row count drift, duplicate/missing receipt refs, unknown/other-chain candidate promotion, raw locator fields, line/manual/OCR content, acceptance flags, source-resolution update permission, and upstream receipt contract drift
- fail stderr-only for argument/bootstrap/malformed JSON errors

## Exclusions

- No accepted receipt evidence.
- No OCR execution or provider integration.
- No manual-demo line generation.
- No source-resolution evidence/schema updates.
- No DB writes, imports, seed data, runtime matching, API/frontend changes, Railway/Postgres changes, or evaluator/live-proof promotion.

## Acceptance Criteria

- The scaffold covers exactly four official receipt placeholders.
- The unknown/other-chain local surrogate is explicitly excluded.
- No raw image locator data is committed.
- All downstream readiness and acceptance flags stay false.
- Tests prove malformed or promoted scaffold rows fail closed.
- Targeted tests, full test suite, typecheck, lint, CLI smoke, review, follow-up, commit, and push complete.
