# Test Spec: Private-Code Runtime Candidate Coverage

## Targeted Tests

Run:

```bash
pnpm --dir web exec vitest run src/lib/product-identity/__tests__/private-code-runtime-candidate-coverage-report-cli.test.ts --pool=forks --maxWorkers=1
```

## Artifact Checks

Run:

```bash
pnpm --dir web identity:private-code-runtime-candidates -- --format=json > docs/data/private-code-runtime-candidate-coverage-2026-06-19.json
jq empty docs/data/private-code-runtime-candidate-coverage-2026-06-19.json
jq '{status, counts, capability_flags}' docs/data/private-code-runtime-candidate-coverage-2026-06-19.json
```

## Assertions

- Private/non-global receipt rows are counted and joined to offline fuzzy rows where available.
- Blocked fuzzy candidates cannot become runtime matches.
- Review-only candidates do not activate aliases or fuzzy matching.
- Capability flags remain false for DB writes, alias activation, runtime matching, fuzzy matching, live proof, and arbitrary Hebrew receipt claims.

## Standard Checks

Run:

```bash
pnpm --dir web exec tsc --noEmit --pretty false
pnpm --dir web lint
pnpm --dir web test -- --pool=forks --maxWorkers=1
git diff --check
```
