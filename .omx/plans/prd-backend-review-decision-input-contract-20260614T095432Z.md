# PRD: Backend Review Decision Input Contract

Created: 2026-06-14T09:54:32Z

## Objective

Create a blocked, DB-independent review-decision input contract for the MVP gold set. The contract defines the future shape for human gold-label and source-review decisions while keeping all rows pending and empty.

## Scope

- Add typed report generation under `web/src/lib/backend-readiness/`.
- Add a CLI report under `web/scripts/backend-readiness/`.
- Add documentation under `docs/data/`.
- Add tests for report structure, blocked semantics, CLI behavior, documentation consistency, and boundary exclusions.
- Update `docs/STATUS.md` only to reflect completed planning/code reality.

## Required Contract

The report must:

- Derive from the existing `GoldSetDecisionIntakeArtifactReport`.
- Use a dedicated artifact kind and version.
- Preserve all 52 gold-set cases.
- Keep all human gold-label input rows in `pending` state.
- Keep all source-review input rows in `pending` state.
- Keep all outcome, reviewer, timestamp, notes, and evidence fields empty.
- Keep all acceptance/promotion counts at zero.
- Preserve review queues and allowed source-review outcomes.
- Include invalid reasons when upstream reports are invalid, counts drift, current decisions appear, reviewer fields are populated, or readiness flags promote.
- Exit with code `0` only for blocked-valid empty/pending input shape.
- Exit with code `1` for invalid shape or promotion drift.

## Files

- `web/src/lib/backend-readiness/types.ts`
- `web/src/lib/backend-readiness/review-decision-input-contract.ts`
- `web/scripts/backend-readiness/review-decision-input-contract-report.ts`
- `web/src/lib/backend-readiness/index.ts`
- `web/src/lib/backend-readiness/__tests__/review-decision-input-contract.test.ts`
- `web/src/lib/backend-readiness/__tests__/review-decision-input-contract-cli.test.ts`
- `web/src/lib/backend-readiness/__tests__/review-decision-input-contract-doc.test.ts`
- `docs/data/mvp-review-decision-input-contract.md`
- `docs/STATUS.md`

## Exclusions

- No real human review decisions.
- No source-review approvals.
- No DB writes or SQL.
- No seed/import scripts.
- No OCR/provider integration.
- No runtime matching or alias activation.
- No API/frontend changes.
- No Railway/deployment changes.
- No static source-resolution changes.
- No broad matching algorithm work.

## Acceptance Criteria

- The generated report has 52 pending human input rows and 52 pending source-review input rows.
- Every row has null/empty reviewer and decision fields.
- All downstream readiness flags remain false.
- The CLI emits deterministic JSON with semantic exit codes.
- The Markdown artifact is derived documentation and does not claim completed review.
- Targeted tests, full test suite, typecheck, lint, CLI smoke, and diff check pass or any gap is documented.
