# Test Spec: Selected-Store Stale-Price Policy

## Targeted Verification

- `node --check web/scripts/db/report-selected-store-stale-price-policy.mjs`
- `pnpm --dir web exec vitest run src/lib/__tests__/db-selected-store-stale-price-policy-cli.test.ts --pool=forks --maxWorkers=1`
- `pnpm --silent --dir web db:report:selected-store-stale-price-policy > docs/data/selected-store-stale-price-policy-2026-06-19.json`
- `jq empty docs/data/selected-store-stale-price-policy-2026-06-19.json`

## Regression Checks

- No stale row becomes runtime eligible.
- No DB write/delete/retirement flag is enabled.
- The policy is explicit about audit retention.
