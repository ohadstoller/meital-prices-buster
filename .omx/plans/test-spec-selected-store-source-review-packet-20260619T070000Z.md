# Test Spec: Selected-Store Source-Review Packet

## Targeted Verification

- `node --check web/scripts/db/report-selected-store-source-review-packet.mjs`
- `pnpm --dir web exec vitest run src/lib/__tests__/db-selected-store-source-review-packet-cli.test.ts --pool=forks --maxWorkers=1`
- `pnpm --silent --dir web db:report:selected-store-source-review-packet > docs/data/selected-store-source-review-packet-2026-06-19.json`
- `jq empty docs/data/selected-store-source-review-packet-2026-06-19.json`

## Regression Checks

- Pending packets cannot approve imports.
- Identity-risked candidates are blocked.
- Reviewer options are explicit but not auto-selected.
- All write/activation/fuzzy/live flags remain false.
