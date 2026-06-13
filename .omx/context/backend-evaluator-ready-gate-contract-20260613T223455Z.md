# Backend Evaluator-Ready Gate Contract Context

## Task Statement

Create the next backend MVP readiness slice: a DB-independent evaluator-ready gate contract that defines what must be true before any 52-case MVP gold-set row can be promoted to evaluator-ready.

## Desired Outcome

The repository should expose a deterministic blocked-valid contract/report showing that evaluator-ready promotion is currently disallowed, why it is disallowed, and which future evidence artifacts must exist before a later promotion slice can change any gold-set readiness flags.

## Known Facts / Evidence

- `GoldSetEvaluatorReadinessReport` already reports the 52 draft cases as blocked-valid with 0 evaluator-ready rows.
- The source-review packet now enriches triage queues with static source-row evidence for manual review only.
- Receipt-input contract readiness still reports all four official matching-demo receipt placeholders missing.
- Current static source-of-truth fixtures are DB-independent and not import-ready.
- Current barcode evidence still keeps live proof blocked and aliases inactive.

## Constraints

- Planning/code must remain DB-independent and read-only.
- Do not promote `ready_for_evaluator`, `ready_for_live_proof`, `auto_accept_allowed`, aliases, imports, runtime matching, OCR, API/frontend, or Railway changes.
- Do not implement source downloads, seed DB writes, or evaluator execution.
- Keep the frontend and deployment plans intact.
- Leave unrelated dirty Railway/client workspace and DB/docs changes untouched.

## Unknowns / Open Questions

- A future human-review decision artifact does not exist yet.
- The exact future shape of accepted receipt/manual-demo lines is still blocked by missing official inputs.
- Barcode placeholder scoping/resolution remains a later data-bearing slice.

## Likely Codebase Touchpoints

- `web/src/lib/backend-readiness/**`
- `web/scripts/backend-readiness/**`
- `web/src/lib/product-identity/gold-set-evaluator-readiness-report.ts`
- `web/src/lib/product-identity/gold-set-source-review-packet.ts`
- `docs/data/`
- `docs/STATUS.md`
