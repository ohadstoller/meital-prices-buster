# Backend Static Readiness Barcode Successor Aggregation Context

Generated: 2026-06-14T18:11:56Z

## Task Statement

Plan and implement static readiness aggregation for the DB-independent barcode scope successor decision.

## Desired Outcome

`static-mvp-readiness-report` should include the barcode scope successor report as a blocked readiness component. It must preserve the existing barcode scope finalization component for continuity, expose successor counts and blockers in aggregate readiness, and make future consumers inspect false capability flags/blockers rather than treating CLI exit 0 as readiness.

## Known Facts / Evidence

- The existing static readiness report currently aggregates `barcodeScopeFinalization` only.
- The successor report exists as `db_independent_barcode_scope_successor_decision`.
- Current successor state is blocked-valid:
  - `GC-B01`, `GC-B03`, `GC-B08`: kept blocked future evaluator-preflight candidates.
  - `GC-B02`, `GC-B05`, `GC-B07`: require more source evidence or future human decisions.
  - `GC-B04`, `GC-B06`: excluded from MVP live proof until replacement/scope.
  - all barcode gate/runtime/evaluator/live-proof/DB/import/OCR/API/frontend/Railway capability flags are false.
- `docs/STATUS.md` currently says the successor decision exists but still needs later aggregation.
- The worktree has unrelated pre-existing dirty files; stage only this slice's files/hunks.

## Constraints

- DB-independent and read-only only.
- Do not clear `barcode_placeholders_resolved_or_scoped`.
- Do not activate aliases.
- Do not run matching, evaluator logic, OCR, imports, DB writes, source downloads, API/frontend changes, Railway changes, or dependency changes.
- Keep frontend and deployment plans intact.
- Preserve unrelated dirty work.

## Unknowns / Open Questions

- Future human/source-review decisions may later change barcode scope policy, but not in this slice.
- Future import/evaluator code may consume this component; this slice should only add static blocked aggregation and fail-closed invariants.

## Likely Codebase Touchpoints

- `web/src/lib/backend-readiness/static-mvp-readiness-report.ts`
- `web/src/lib/backend-readiness/types.ts`
- `web/src/lib/backend-readiness/static-readiness-contract.ts`
- `web/src/lib/backend-readiness/__tests__/static-mvp-readiness-report.test.ts`
- `web/src/lib/backend-readiness/__tests__/static-mvp-readiness-report-cli.test.ts`
- `web/src/lib/backend-readiness/__tests__/static-readiness-contract.test.ts`
- `docs/STATUS.md`
- `docs/data/backend-static-readiness-verification-2026-06-14.md` only if static evidence is refreshed by this slice
