# Test Spec: Selected-Store Source-Review Human Worksheet

Date: 2026-06-19

## Targeted Tests

- `node --check web/scripts/db/report-selected-store-source-review-human-worksheet.mjs`
- `pnpm --dir web exec vitest run src/lib/__tests__/db-selected-store-source-review-human-worksheet-cli.test.ts --pool=forks --maxWorkers=1`
- `pnpm --silent --dir web db:report:selected-store-source-review-human-worksheet > docs/data/selected-store-source-review-human-worksheet-2026-06-19.md`

## Regression Coverage

- A pending decision-input row renders source rows and identity risks.
- The worksheet renders A/B/C choices.
- The worksheet says no decisions are recorded and no import is approved.

## Broader Verification

- `pnpm --dir web exec tsc --noEmit`
- `pnpm --dir web lint`
- `pnpm --dir web test -- --pool=forks --maxWorkers=1`
