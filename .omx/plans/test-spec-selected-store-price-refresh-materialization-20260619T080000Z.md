# Test Spec: Selected-Store Price Refresh Materialization

## Targeted Verification

- `node --check web/scripts/db/report-selected-store-staging-drift.mjs`
- `node --check web/scripts/db/report-selected-store-review-queues.mjs`
- `pnpm --dir web exec vitest run src/lib/__tests__/db-selected-store-staging-drift-report-cli.test.ts src/lib/__tests__/db-selected-store-review-queues-report-cli.test.ts --pool=forks --maxWorkers=1`
- Regenerate:
  - `docs/data/selected-store-staging-drift-report-2026-06-19.json`
  - `docs/data/selected-store-review-queues-2026-06-19.json`

## Regression Checks

- Full refresh rows are read-only review rows.
- Legacy sample-only reports still fail closed when refresh details are absent.
- No capability flags are enabled.
