# Test Spec: Store-Price Canonical Cache Consistency

## Verification Matrix

- Static evidence: `docs/data/store-price-canonical-cache-consistency-2026-06-19.md` cites the evaluator/report/test paths.
- Status guard: `web/src/lib/__tests__/mvp-canonical-seed-fixture-static.test.ts` continues to pass after status update.
- Existing behavioral guard: `web/src/lib/backend/__tests__/db-source-of-truth-evaluator.test.ts` includes a canonical-cache-mismatch fail-closed test.

## Commands

- `pnpm --dir web exec vitest run src/lib/__tests__/mvp-canonical-seed-fixture-static.test.ts src/lib/backend/__tests__/db-source-of-truth-evaluator.test.ts --pool=forks --maxWorkers=1`
- `pnpm --dir web exec tsc --noEmit`
- `pnpm --dir web lint`

## Out Of Scope

- DB writes/imports.
- Schema changes.
- Runtime matching changes.
- Alias activation or fuzzy matching.
- OCR/API/frontend/Railway changes.
