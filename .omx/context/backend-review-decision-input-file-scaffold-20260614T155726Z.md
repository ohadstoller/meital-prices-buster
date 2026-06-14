# Backend Review Decision Input File Scaffold Context

Created: 2026-06-14T15:57:26Z

## Task

Create the DB-independent review-decision input file scaffold for the current 52-case MVP gold set.

## Desired Outcome

The repository should contain a machine-readable human/source-review input artifact that follows the review-decision input contract and keeps every row pending/empty. The artifact must be safe to hand to future review work without recording real decisions or promoting downstream readiness.

## Known Facts

- `docs/data/mvp-review-decision-input-contract.md` documents the future input contract.
- `web/scripts/backend-readiness/review-decision-input-contract-report.ts` emits 52 pending contract cases.
- The current static proof scope has queue counts 13/22/3/12/2/0.
- No real human gold-label or source-review decision has been accepted.
- DB import, OCR, runtime matching, alias activation, API/frontend changes, Railway changes, evaluator execution, and live proof remain blocked.

## Constraints

- Keep the work DB-independent and read-only.
- Do not invent or accept any decision.
- Do not update source-resolution evidence or gold-set labels.
- Do not change frontend, API routes, DB migrations, Railway config, OCR, imports, or runtime matching.
- Stage only this slice; preserve unrelated dirty worktree files.

## Likely Touchpoints

- `docs/data/mvp-review-decision-inputs.json`
- `docs/data/mvp-review-decision-inputs.schema.json`
- `web/src/lib/backend-readiness/review-decision-input-artifact.ts`
- `web/scripts/backend-readiness/review-decision-input-artifact-report.ts`
- `web/src/lib/backend-readiness/types.ts`
- `web/src/lib/backend-readiness/index.ts`
- `web/src/lib/backend-readiness/__tests__/**`
- `docs/STATUS.md`
