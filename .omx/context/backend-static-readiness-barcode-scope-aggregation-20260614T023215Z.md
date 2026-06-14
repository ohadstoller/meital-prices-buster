# Context Snapshot: Backend Static Readiness Barcode Scope Aggregation

## Task Statement

Plan and implement the next backend static readiness aggregation slice: integrate the barcode scope finalization handoff into the existing static MVP readiness report as a blocked, DB-independent component.

## Desired Outcome

The static readiness report should expose barcode scope finalization as first-class blocked evidence, including the current 8 barcode-positive cases, the 3/3/2 scope buckets, unresolved `GC-B04`/`GC-B06`, 0 gate-clearable rows, and all downstream capability flags false.

## Known Facts / Evidence

- Task 3 commit `10987bf` added `buildBarcodeScopeFinalizationHandoff`, its CLI, tests, docs, and status notes.
- The Task 3 artifact is blocked-valid and does not clear the barcode gate.
- Architect review for Task 3 returned WATCH because the handoff was not yet consumed by broader static readiness or the evaluator-ready gate.
- `static-mvp-readiness-report.ts` currently aggregates source-of-truth, gold-set static coverage, receipt-line fixtures, seed/import dry-run, receipt-input contract, gold-set decision intake, and false-positive target.
- The evaluator-ready `barcode_placeholders_resolved_or_scoped` gate must remain blocked in this slice.

## Constraints

- Keep this slice DB-independent and read-only.
- Do not implement DB writes/imports, SQL, OCR, API/frontend changes, Railway changes, runtime matching, alias activation, package/dependency changes, or evaluator execution.
- Do not clear barcode or evaluator gates.
- Preserve unrelated dirty work, especially the Railway/client-transfer status hunk.

## Unknowns / Open Questions

- None blocking. The current proof-scope counts are intentionally frozen for this artifact version.

## Likely Touchpoints

- `web/src/lib/backend-readiness/static-mvp-readiness-report.ts`
- `web/src/lib/backend-readiness/types.ts`
- `web/scripts/backend-readiness/static-mvp-readiness-report.ts`
- `web/src/lib/backend-readiness/__tests__/static-mvp-readiness-report*.test.ts`
- `docs/STATUS.md`
