# Backend Decision-Intake Static Readiness Aggregation Context

Generated: 2026-06-14T02:02:30Z

## Repository State

- Branch: `main`
- Previous Task 1 commit: `0dd3ee9` (`Create a missing-decision intake ledger before evaluator work`) pushed to `origin/main`.
- Existing unrelated dirty files remain outside this task: architecture docs, project spec, web package/db files, and an unstaged Railway/client-transfer checklist hunk in `docs/STATUS.md`.
- Task 2 must stage only its own files/hunks.

## Current Backend Readiness Chain

- `web/src/lib/backend-readiness/gold-set-decision-intake-artifact.ts` now emits a blocked-valid 52-case decision-intake report:
  - 52 missing human gold-label decisions
  - 52 missing source-review decisions
  - 0 recorded/accepted decisions
  - all downstream capability flags false
- `web/src/lib/backend-readiness/static-mvp-readiness-report.ts` currently aggregates source-of-truth, gold-set static coverage, receipt-line fixtures, seed/import dry run, receipt-input contract, and false-positive target.
- Static readiness does not yet expose the decision-intake artifact as a first-class component.

## User Request

Handle Task 2 in the overnight batch:

1. Plan with Ralplan.
2. Implement with Ralph.
3. Review with Code Review.
4. Apply Review Follow-up.
5. Commit and update docs/status.

Task 2: Gold-Set Decision Readiness Aggregation.

## Scope

Integrate the Task 1 gold-set decision-intake artifact into the static MVP readiness report as a blocked, non-executable readiness component.

## Exclusions

- No real decision recording.
- No evaluator execution.
- No DB writes/imports, SQL, migrations, package/dependency changes, scraping/downloads, OCR, runtime matching, API/frontend changes, Railway changes, alias activation, or seed data changes.
