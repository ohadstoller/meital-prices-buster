# MVP UPC-A Store-Price Import Railway Verification - 2026-06-17

## Scope

This records the strict store-price import rerun after the accepted UPC-A source rows for `884912129512` were seeded into Railway Postgres.

The import upserts selected proof-scope `store_prices` only. It does not write seed rows, activate aliases, run OCR, run runtime matching, enable frontend/API proof, clear evaluator blockers, or promote live proof.

## Source Files

| Chain | Store | Source file | Snapshot date |
| --- | --- | --- | --- |
| Shufersal | `179` | `PriceFull7290027600007-007-179-20260616-030000.gz` | `2026-06-16` |
| Rami Levy | `055` | `PriceFull7290058140886-055-202606170010.gz` | `2026-06-17` |

## Verification

Commands:

```bash
pnpm --dir web db:import:mvp-store-prices -- --dry-run --format=json
DATABASE_URL="<Railway Postgres DATABASE_PUBLIC_URL>" DATABASE_SSL_INSECURE=true pnpm db:import:mvp-store-prices -- --format=json
DATABASE_URL="<Railway Postgres DATABASE_PUBLIC_URL>" DATABASE_SSL_INSECURE=true pnpm db:import:mvp-store-prices -- --verify-only --format=json
pnpm --dir web exec vitest run src/lib/__tests__/db-import-mvp-store-prices-cli.test.ts --pool=forks --maxWorkers=1
```

Results:

| Check | Result |
| --- | ---: |
| Selected source products | 18 |
| Store prices | 18 |
| Missing selected store prices | 0 |
| Import snapshots for store-price import | 1 |
| Active seed aliases | 0 |

The accepted UPC-A product now has selected-store prices in the scoped import:

| Source code | Chain | Price |
| --- | --- | ---: |
| `884912129512` | Shufersal | 26.90 |
| `884912129512` | Rami Levy | 21.90 |

## Decision

The selected proof-scope price import is verified at 18 rows.

This still does not mean OCR/live proof is ready. The next required gate is the DB-backed source-of-truth evaluator rerun against the expanded seed and price set, followed by OCR/parser overlap validation.
