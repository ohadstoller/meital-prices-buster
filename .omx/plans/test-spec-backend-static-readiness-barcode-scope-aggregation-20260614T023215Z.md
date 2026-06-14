# Test Spec: Backend Static Readiness Barcode Scope Aggregation

## Targeted Unit Tests

Update `web/src/lib/backend-readiness/__tests__/static-mvp-readiness-report.test.ts` to verify:

- `components.barcodeScopeFinalization.status = blocked_barcode_scope_finalization_handoff`
- `components.barcodeScopeFinalization.unresolvedCaseIds = ["GC-B04", "GC-B06"]`
- aggregate counts for 8/3/3/2 and all zero readiness counts
- aggregate readiness flags remain false
- blockers include `barcode_scope:barcode_scope_finalization_blocked`
- static readiness remains `blocked_static_backend_mvp_readiness` with exit 0

## Fail-Closed Tests

Add component-drift coverage showing static readiness becomes invalid when a supplied barcode scope component has:

- invalid status,
- nonzero exit code or wrong expected state,
- invalid/failure reasons,
- wrong bucket totals or unresolved IDs,
- gate-clearable rows,
- nonzero alias/runtime/evaluator/live-proof ready counts,
- promoted aggregate or row capability flags.

## CLI Tests

Update `web/src/lib/backend-readiness/__tests__/static-mvp-readiness-report-cli.test.ts` to verify:

- CLI JSON includes `components.barcodeScopeFinalization`
- aggregate barcode scope counts are present and current
- `DATABASE_URL` / `TEST_DATABASE_URL` are not required
- semantic invalid JSON exits 1 when upstream barcode evidence is promoted through artifact override, if the existing CLI exposes the required artifact flags; otherwise keep this as unit-only and document the CLI limitation.

## Boundary Tests

Extend existing static readiness boundary tests so the barcode scope builder and CLI are scanned for forbidden direct usage:

- DB/Postgres env/client usage,
- OCR/provider imports,
- API/frontend imports,
- mocks/MSW,
- network fetch/axios,
- scraping/download code,
- runtime matching solver/algorithm implementation,
- Railway command/config usage.

## Verification Commands

```bash
pnpm --dir web exec vitest run src/lib/backend-readiness/__tests__/static-mvp-readiness-report.test.ts src/lib/backend-readiness/__tests__/static-mvp-readiness-report-cli.test.ts
pnpm --dir web exec tsx scripts/backend-readiness/static-mvp-readiness-report.ts --format=json
pnpm --dir web test
pnpm --dir web exec tsc --noEmit
pnpm --dir web lint
git diff --check
```

## Expected Current State

The static readiness report remains blocked-valid. Barcode scope finalization is visible as blocked evidence only and does not clear the barcode/evaluator gate.
