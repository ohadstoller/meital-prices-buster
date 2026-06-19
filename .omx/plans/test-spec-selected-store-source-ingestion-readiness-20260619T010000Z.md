# Test Spec: Selected-Store Source Ingestion Readiness

## Targeted Verification

- `node --check web/scripts/db/stage-official-catalog.mjs`
- `pnpm --dir web exec vitest run src/lib/__tests__/db-stage-official-catalog-cli.test.ts --pool=forks --maxWorkers=1`
- `pnpm --silent --dir web db:stage:official-catalog -- --selected-stores-from-mapping ../docs/data/mvp-canonical-seed-import-mapping-contract.json --report-detail summary`
- `pnpm --silent --dir web db:stage:official-catalog -- --selected-stores-from-mapping ../docs/data/mvp-canonical-seed-import-mapping-contract.json --report-detail summary --write-staging`
- Read-back query: latest `import_snapshots` row has `source='portal'`, row count equal to the artifact staging row count, and `staging_price_rows` rows exist only for that snapshot.

## Regression Checks

- Official rows with `quantity=0` or other non-positive quantity values are preserved as staging rows with `quantity_value=null`.
- Such rows emit `invalid_quantity_value:<value>` warnings.
- The write path batches inserts so a selected-store remote staging write completes without a long one-row-per-query transaction.

## Status Checks

- `docs/STATUS.md` closes the staging/Kaggle/OpenIsraeli adapter TODOs only as evidence/source-reference readiness.
- Capability flags remain false for canonical writes, source truth writes, alias activation, fuzzy matching, store-price writes, and live-proof promotion.
