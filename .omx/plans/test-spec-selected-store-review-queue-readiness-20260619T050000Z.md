# Test Spec: Selected-Store Review Queue Readiness

## Targeted Verification

- `node --check web/scripts/db/report-selected-store-review-queues.mjs`
- `pnpm --dir web exec vitest run src/lib/__tests__/db-selected-store-review-queues-report-cli.test.ts --pool=forks --maxWorkers=1`
- `pnpm --silent --dir web db:report:selected-store-review-queues > docs/data/selected-store-review-queues-2026-06-19.json`
- `jq empty docs/data/selected-store-review-queues-2026-06-19.json`

## Regression Checks

- Candidate queues never approve imports or writes.
- Identity risks remain blockers.
- Price-refresh counts without row details are explicitly blocked.
- Stale-current-price detail completeness is validated against report counts.
- All capability flags remain false.
