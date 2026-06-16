# MVP UPC-A Seed Import Railway Verification - 2026-06-17

## Scope

This records the non-destructive Railway Postgres seed rerun after the approved UPC-A fixture expansion for `884912129512`.

The seed step writes only:

- chain/store prerequisites,
- canonical product rows,
- source product rows,
- inactive barcode aliases,
- one manual seed import snapshot.

It does not write `store_prices`, activate aliases, run OCR, run matching, enable API/frontend capability, clear evaluator blockers, or promote live proof.

## Verification

Target:

- Railway project: client-owned `Meital`
- Environment: `production`
- Database: Railway Postgres via `DATABASE_PUBLIC_URL`

Local connection note:

- Railway internal host was not resolvable from the local workstation.
- Public Railway Postgres connection required `DATABASE_SSL_INSECURE=true` because `PGSSLMODE=require` failed on the local TLS certificate chain.
- No database URL or credentials are recorded in this artifact.

Commands:

```bash
pnpm --dir web db:seed:mvp-proof-scope -- --dry-run --format=json
DATABASE_URL="<Railway Postgres DATABASE_PUBLIC_URL>" DATABASE_SSL_INSECURE=true pnpm db:seed:mvp-proof-scope -- --format=json
DATABASE_URL="<Railway Postgres DATABASE_PUBLIC_URL>" DATABASE_SSL_INSECURE=true pnpm db:seed:mvp-proof-scope -- --verify-only --format=json
pnpm --dir web exec vitest run src/lib/__tests__/db-seed-mvp-proof-scope-cli.test.ts --pool=forks --maxWorkers=1
```

Results:

| Check | Result |
| --- | ---: |
| Chains | 2 |
| Stores | 2 |
| Canonical products | 10 |
| Source products | 20 |
| Inactive seed aliases | 10 |
| Active seed aliases | 0 |
| Store prices written by seed step | 0 |
| Pre-existing store prices attached to seeded source products | 16 |
| Seed import snapshots for this seed id | 1 |

## Decision

The UPC-A source rows and inactive alias are present in Railway Postgres. The seed gate is complete for the controlled OCR-demo UPC-A bridge.

Next required gates:

1. Import the two approved store-price rows for the UPC-A source products.
2. Rerun the DB-backed source-of-truth evaluator.
3. Validate OCR/parser overlap against the local receipt fixtures.
4. Only then allow the browser/live proof path to claim image-based receipt matching.
