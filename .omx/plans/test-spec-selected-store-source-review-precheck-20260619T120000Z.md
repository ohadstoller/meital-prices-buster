# Test Spec: Selected-Store Source-Review Precheck

Date: 2026-06-19

## Targeted Tests

- `node --check web/scripts/db/report-selected-store-source-review-precheck.mjs`
- `pnpm --dir web exec vitest run src/lib/__tests__/db-selected-store-source-review-precheck-cli.test.ts --pool=forks --maxWorkers=1`
- `pnpm --silent --dir web db:report:selected-store-source-review-precheck > docs/data/selected-store-source-review-precheck-2026-06-19.json`
- `jq empty docs/data/selected-store-source-review-precheck-2026-06-19.json`

## Broader Verification

- `pnpm --dir web exec tsc --noEmit`
- `pnpm --dir web lint`
- `pnpm --dir web test -- --pool=forks --maxWorkers=1`

## Expected Safety

- No DB access required.
- No approval/import/evaluator/live-proof flags may become true.
