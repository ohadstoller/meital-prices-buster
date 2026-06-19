# Test Spec: Selected-Store Staging Drift Readiness

## Targeted Verification

- `node --check web/scripts/db/report-selected-store-staging-drift.mjs`
- Fixture-mode CLI test for missing source rows, price drift, package/name drift, removed imported rows, and fail-closed capability flags.
- Railway/Postgres read-only run:

```bash
pnpm --silent --dir web db:report:selected-store-staging-drift -- --snapshot-id 23
```

## Regression Checks

- The CLI fails closed without `TEST_DATABASE_URL` or `DATABASE_URL` in DB mode.
- Fixture mode does not require a DB URL.
- Any report with drift candidates still sets all write/activation/fuzzy/live capability flags to false.
- Output does not include raw provider payloads, secrets, or database URLs.

## Status Checks

- `docs/STATUS.md` records only read-only drift readiness.
- The new evidence doc points to the JSON report and keeps later import/evaluator work open.
