# Backend Static Report Drift Hardening Context

## Task Statement

Harden the DB-independent backend static report layer so gold-set queue IDs, evaluator gate IDs, barcode scope counts, unresolved barcode case IDs, and core blocked-readiness counts cannot silently drift between backend reports.

## Desired Outcome

Backend readiness report builders consume a shared invariant contract for repeated expected IDs/counts, and tests fail when report output drifts from that contract.

## Known Facts / Evidence

- `web/src/lib/backend-readiness/gold-set-review-decision-contract.ts` owns review decision queues and hard-codes gold-set queue IDs plus expected queue totals.
- `web/src/lib/backend-readiness/gold-set-evaluator-ready-gate-contract.ts` owns evaluator-ready gates and hard-codes both queue IDs and gate IDs.
- `web/src/lib/backend-readiness/gold-set-decision-intake-artifact.ts` owns the missing-decision intake artifact and hard-codes expected queue totals.
- `web/src/lib/backend-readiness/barcode-scope-finalization-handoff.ts` owns barcode scope finalization and hard-codes barcode count and unresolved IDs.
- `web/src/lib/backend-readiness/static-mvp-readiness-report.ts` re-validates barcode scope counts/IDs and currently duplicates barcode scope unresolved IDs and numeric expectations.
- Current expected proof-scope invariants are 52 gold-set cases, queue totals 13/22/3/12/2/0, 8 barcode cases, 3 two-store non-live candidates, 3 partial one-chain cases, and unresolved IDs `GC-B04`, `GC-B06`.

## Constraints

- Keep the work DB-independent and read-only.
- Do not implement DB writes/imports, SQL, OCR, API/frontend changes, Railway changes, runtime matching, alias activation, evaluator execution, source downloads, or package/dependency changes.
- Preserve existing report semantics: reports should remain blocked-valid when upstream static artifacts match the MVP proof scope.
- Avoid touching unrelated dirty files or status edits unless implementation reality changes.

## Unknowns / Open Questions

- Product-identity reports also repeat some queue IDs. This slice should not broaden into a cross-package refactor unless required for backend static report coherence.

## Likely Codebase Touchpoints

- `web/src/lib/backend-readiness/static-readiness-contract.ts` (new shared contract)
- `web/src/lib/backend-readiness/gold-set-review-decision-contract.ts`
- `web/src/lib/backend-readiness/gold-set-evaluator-ready-gate-contract.ts`
- `web/src/lib/backend-readiness/gold-set-decision-intake-artifact.ts`
- `web/src/lib/backend-readiness/barcode-scope-finalization-handoff.ts`
- `web/src/lib/backend-readiness/static-mvp-readiness-report.ts`
- `web/src/lib/backend-readiness/index.ts`
- Focused backend-readiness tests under `web/src/lib/backend-readiness/__tests__/`
