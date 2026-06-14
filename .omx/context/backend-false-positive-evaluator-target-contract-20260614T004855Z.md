# Backend False-Positive Evaluator Target Contract Context

## Task Statement

Plan and implement the next backend DB-independent readiness slice: a false-positive evaluator target contract for the locked Shufersal + Rami Levy MVP proof scope.

## Desired Outcome

The project has a machine-readable static contract that defines the future evaluator false-positive target, near-miss safety policy, required gold-set coverage, and blocked handoff state without running matching, approving labels, activating aliases, writing DB rows, or changing API/frontend/Railway behavior.

## Known Facts / Evidence

- `docs/STATUS.md` says the next backend lane remains data-bearing proof: receipt/gold-label source review, import readiness, evaluator/API proof, then integration.
- The evaluator-ready gate contract already includes the blocked gate `false_positive_evaluator_target_defined`.
- The current gold-set review-decision contract records 52 missing human/source-review decisions and keeps every downstream capability false.
- The gold set has 52 cases with current queue totals 13 static-evidence reviewable, 22 source-evidence missing, 3 barcode live-proof blocked, 12 negative safety, 2 ambiguous manual review, and 0 invalid contracts.
- The offline matcher scorer exists only as a DB-independent review scaffold and cannot accept matches or activate aliases.

## Constraints

- Keep this slice DB-independent, read-only, and non-executable.
- Do not implement DB writes/imports, SQL, OCR, API/frontend changes, Railway changes, runtime matching, alias activation, review-decision recording, gold-label approval, or evaluator promotion.
- Do not mutate source-of-truth fixtures or source-resolution evidence.
- Keep frontend and deployment plans intact.
- Preserve unrelated dirty workspace changes.

## Unknowns / Open Questions

- The exact future runtime evaluator implementation is not selected yet.
- Human review decisions are still missing for all 52 cases.
- Receipt inputs and two unresolved barcode placeholders remain blocked.

## Likely Codebase Touchpoints

- `web/src/lib/backend-readiness/types.ts`
- `web/src/lib/backend-readiness/index.ts`
- New `web/src/lib/backend-readiness/false-positive-evaluator-target-contract.ts`
- New `web/scripts/backend-readiness/false-positive-evaluator-target-contract-report.ts`
- New tests under `web/src/lib/backend-readiness/__tests__/`
- New docs artifact under `docs/data/`
- `docs/STATUS.md`
