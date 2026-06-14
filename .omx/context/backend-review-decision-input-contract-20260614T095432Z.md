# Backend Review Decision Input Contract Context

Created: 2026-06-14T09:54:32Z

## Current State

- The static backend readiness lane has a 52-case MVP gold set and derived decision-intake artifact.
- `gold-set-decision-intake-artifact` records every current human gold-label and source-review decision as missing.
- The project still has no approved human review decisions and no source-review decisions.
- DB writes, imports, OCR, runtime matching, API/frontend integration, Railway changes, alias activation, and evaluator promotion remain out of scope.

## Need

Define the future human-input contract for gold-label and source-review decisions without inventing decisions now. The artifact must make the future row shape explicit while every row remains pending/empty.

## Existing Inputs

- `web/src/lib/backend-readiness/gold-set-decision-intake-artifact.ts`
- `web/scripts/backend-readiness/gold-set-decision-intake-artifact-report.ts`
- `docs/data/mvp-gold-set-decision-intake-artifact.md`
- Static MVP drift contract constants in `web/src/lib/backend-readiness/static-readiness-contract.ts`

## Decision

Add a DB-independent `review-decision-input-contract` layer derived from the current decision-intake report. It should expose:

- 52 pending human gold-label input rows.
- 52 pending source-review input rows.
- Explicit future allowed outcomes.
- Empty reviewer/provenance fields.
- False readiness flags for all downstream gates.
- Blocking semantics that prevent evaluator, alias, runtime, DB, OCR, API/frontend, Railway, and live-proof promotion.
