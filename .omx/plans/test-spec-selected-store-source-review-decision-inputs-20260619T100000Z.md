# Test Spec: Selected-Store Source-Review Decision Inputs

Date: 2026-06-19

## Targeted Tests

- `node --check web/scripts/db/report-selected-store-source-review-decision-inputs.mjs`
- `pnpm --dir web exec vitest run src/lib/__tests__/db-selected-store-source-review-decision-inputs-cli.test.ts --pool=forks --maxWorkers=1`
- `pnpm --silent --dir web db:report:selected-store-source-review-decision-inputs > docs/data/selected-store-source-review-decision-inputs-2026-06-19.json`
- `jq empty docs/data/selected-store-source-review-decision-inputs-2026-06-19.json`

## Regression Coverage

- A packet with one pending identity-risked candidate produces exactly one pending decision row.
- The row preserves reviewer options from the packet.
- No row can be marked import eligible by this report.
- Capability flags remain false.

## Broader Verification

- `pnpm --dir web exec tsc --noEmit`
- `pnpm --dir web lint`
- `pnpm --dir web test -- --pool=forks --maxWorkers=1`
