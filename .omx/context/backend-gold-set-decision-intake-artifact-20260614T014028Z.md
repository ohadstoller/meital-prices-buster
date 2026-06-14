# Backend Gold-Set Decision Intake Artifact Context

Generated: 2026-06-14T01:40:28Z

## Repository State

- Branch: `main`
- Existing backend readiness lane is DB-independent and static.
- `docs/STATUS.md` has unrelated unstaged Railway/client-transfer checklist text that must be preserved and not mixed into this slice.
- Several unrelated architecture/DB files are dirty from earlier work; this slice must stage only its own files.

## Existing Contracts

- `web/src/lib/backend-readiness/gold-set-review-decision-contract.ts` projects the 52-case gold-set review handoff from the source-review packet and evaluator-ready gate.
- Current decision contract totals:
  - 52 cases
  - 52 required human gold-label decisions
  - 52 required source-review decisions
  - 0 recorded decisions
  - queue totals 13/22/3/12/2/0
  - all downstream capability flags false
- `docs/data/mvp-gold-set-review-decision-contract.md` documents the derived projection only. It explicitly says no human decisions are recorded.
- The next missing artifact is a concrete intake ledger shape that can later receive human/source decisions, while representing the current state as all decisions missing.

## User Request

Handle Task 1 in the overnight batch:

1. Plan with Ralplan.
2. Implement with Ralph.
3. Review with Code Review.
4. Apply review follow-up.
5. Commit and update docs/status.

Task 1: Gold-Set Decision Intake Artifact.

## Scope

Create a DB-independent, read-only, non-promoting decision-intake artifact for the 52-case MVP gold set. It must:

- Derive rows from the existing gold-set review-decision contract.
- Represent every current case as `missing`.
- Record no real human decisions.
- Approve no labels or source evidence.
- Keep evaluator/runtime/alias/DB/import/OCR/API/frontend/Railway/live-proof permissions false.
- Provide a CLI JSON report and documentation.

## Exclusions

- No DB writes/imports, SQL, migrations, package/dependency changes, scraping/downloads, OCR, runtime matching, API/frontend changes, Railway changes, alias activation, seed data, or real human decision recording.
