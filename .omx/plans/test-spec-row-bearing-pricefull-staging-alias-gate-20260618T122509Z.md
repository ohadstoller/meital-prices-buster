# Test Spec: Row-Bearing PriceFull Staging + Alias Gate

## Targeted Tests

- `pnpm --dir web exec vitest run src/lib/__tests__/official-source-evidence-fixture-cli.test.ts --pool=forks --maxWorkers=1`
- `pnpm --dir web exec vitest run src/lib/__tests__/db-stage-official-catalog-cli.test.ts src/lib/product-identity/__tests__/source-backed-alias-candidate-report-cli.test.ts src/lib/product-identity/__tests__/alias-promotion-gate-report-cli.test.ts --pool=forks --maxWorkers=1`

## CLI Smokes

1. `pnpm --dir web db:official-source-evidence-fixture`
2. `pnpm --dir web db:stage:official-catalog -- --official-source-evidence <row-bearing-fixture>`
3. `pnpm --dir web identity:source-backed-alias-candidates -- --staging-report <staging-report>`
4. `pnpm --dir web identity:alias-promotion-gate -- --candidate-report <candidate-report>`

## Invariants

- `aliasActivationAllowed=false` in the fixture and staging report.
- `mayActivateAliases=false` in candidate generation unless a later separate activation slice is approved.
- `mayWriteDb=false` in candidate/gate reports.
- Any gate approval means only "eligible for separate activation slice", not automatic DB writes.

## Wider Verification

Run typecheck/lint/full tests if implementation changes shared TypeScript or runtime behavior. For this slice, expected changes are a read-only CLI, tests, generated evidence, and docs/status.
