# Test Spec: Backend CLI Test Harness Stabilization

## Verification Matrix

### Targeted Report CLI Tests

Run the report CLI test files most affected by duplicated subprocess helpers:

```bash
pnpm --dir web exec vitest run \
  src/lib/product-identity/__tests__/source-of-truth-report-cli.test.ts \
  src/lib/product-identity/__tests__/seed-import-dry-run-report-cli.test.ts \
  src/lib/product-identity/__tests__/gold-set-coverage-report-cli.test.ts \
  src/lib/product-identity/__tests__/gold-set-review-triage-report-cli.test.ts \
  src/lib/product-identity/__tests__/gold-set-evaluator-readiness-report-cli.test.ts \
  src/lib/backend-readiness/__tests__/import-readiness-preflight-report-cli.test.ts \
  src/lib/backend-readiness/__tests__/receipt-input-contract-report-cli.test.ts \
  src/lib/backend-readiness/__tests__/static-mvp-readiness-report-cli.test.ts
```

Expected result: all tests pass with no timeout failures.

### Full Suite Gate

```bash
pnpm --dir web test
```

Expected result: all Vitest files pass.

### Typecheck

```bash
pnpm --dir web exec tsc --noEmit
```

Expected result: no TypeScript errors.

### Lint

```bash
pnpm --dir web lint
```

Expected result: no ESLint failures.

## Regression Checks

- Report CLI stdout remains parseable JSON where expected.
- Existing blocked-valid statuses and explicit false permission flags remain unchanged.
- CLI error-path assertions for missing files, missing flag values, unsupported flags, and unsupported formats remain intact.
- Tests that remove `DATABASE_URL` / `TEST_DATABASE_URL` still prove DB independence.

## Blocker Semantics

The slice is not complete if any of the following remain true:

- `pnpm --dir web test` fails from report CLI timeouts.
- The fix changes report runtime semantics instead of test harness behavior.
- A new broad test-runner setting is introduced without fresh evidence that the narrow helper cannot stabilize the suite.
- `docs/STATUS.md` claims the lane is complete without fresh full-suite evidence.
