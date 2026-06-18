# Test Spec: Source/Canonical Expansion + Alias Manifest Batch

## Targeted Tests

- `pnpm --dir web exec vitest run src/lib/backend/__tests__/db-source-of-truth-evaluator.test.ts --pool=forks --maxWorkers=1`
- `pnpm --dir web exec vitest run src/lib/product-identity/__tests__/alias-promotion-gate-report-cli.test.ts src/lib/product-identity/__tests__/source-backed-alias-candidate-report-cli.test.ts --pool=forks --maxWorkers=1`

## CLI Smokes

- `pnpm --dir web db:evaluate:mvp-source-of-truth -- --db-snapshot <test-snapshot-if-needed>`
- `pnpm --dir web identity:source-backed-alias-candidates -- --staging-report ../docs/data/official-catalog-staging-row-bearing-2026-06-18.json`
- `pnpm --dir web identity:alias-promotion-gate -- --candidate-report ../docs/data/source-backed-alias-candidates-row-bearing-2026-06-18.json`

## Manifest Invariants

- Every active alias group in the DB must map to exactly one manifest group.
- Manifest group row counts must match active source-backed aliases.
- Active alias text, normalized alias, canonical key, source code, chain scope, policy, and activation scope must match the manifest.
- Extra active aliases must invalidate the evaluator.
- Missing manifest groups must keep active-alias readiness false.
- Fuzzy/live-proof capability flags remain false.

## Full Verification

Run when code changes are complete:

- targeted evaluator tests,
- relevant candidate/gate tests,
- `pnpm --dir web exec tsc --noEmit`,
- `pnpm --dir web test -- --pool=forks --maxWorkers=1`,
- `pnpm --dir web lint`.

## Stop Conditions

Stop before DB writes if:

- the manifest does not verify existing active aliases,
- candidate/gate reports show ambiguity or false positives,
- new source/canonical candidates lack official source evidence,
- Railway/GitHub source connection requires unavailable browser/auth state.
