# Backend Static Readiness False-Positive Aggregation Context

## Task Statement

Plan and implement the next backend DB-independent readiness aggregation slice: integrate the false-positive evaluator target contract into the existing static MVP readiness report.

## Desired Outcome

`backend:static-mvp-readiness-report` includes a blocked, non-executable false-positive target component so the aggregate readiness view reflects the new zero-false-positive target contract without satisfying evaluator readiness or enabling matching.

## Known Facts / Evidence

- `docs/data/mvp-false-positive-evaluator-target-contract.md` and its CLI report define the future zero-false-positive target.
- The false-positive target contract is blocked-valid, allows 0 false positives, has 0 executed evaluator runs, and keeps the evaluator-ready `false_positive_evaluator_target_defined` gate blocked.
- The current static MVP readiness report already aggregates source-of-truth, seed/import dry-run, receipt-input contract, gold-set static coverage, and receipt-line fixture diagnostics.
- The static readiness report's aggregate flags are all false and must remain false.

## Constraints

- Keep this slice DB-independent, read-only, and non-executable.
- Do not implement DB writes/imports, SQL, OCR, API/frontend changes, Railway changes, runtime matching, alias activation, review-decision recording, gold-label approval, or evaluator promotion.
- Do not mutate source-of-truth fixtures, gold-set data, source-resolution evidence, receipt artifacts, or frontend/deployment plans.
- Preserve unrelated dirty workspace changes.

## Unknowns / Open Questions

- Later evaluator execution and human review intake are still separate future slices.
- The aggregate report should expose the false-positive target but continue treating it as blocked-valid static evidence only.

## Likely Codebase Touchpoints

- `web/src/lib/backend-readiness/static-mvp-readiness-report.ts`
- `web/src/lib/backend-readiness/types.ts`
- Existing static readiness CLI `web/scripts/backend-readiness/static-mvp-readiness-report.ts`
- Existing static readiness tests under `web/src/lib/backend-readiness/__tests__/`
- `docs/data/backend-static-readiness-verification-2026-06-13.md` or a new docs/status note if implementation reality changes
- `docs/STATUS.md`
