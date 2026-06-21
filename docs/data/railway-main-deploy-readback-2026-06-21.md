# Railway Main Deploy Readback

Status: `code_deployed_db_parity_blocked`

Machine-readable evidence:
[`railway-main-deploy-readback-2026-06-21.json`](./railway-main-deploy-readback-2026-06-21.json)

## Result

Railway is serving `main` at commit
`9d62b1f5294f12b81745a04d6074e0a706ea6b8f`.

The deployed code matches the current pushed branch state, and `/api/version`
reports:

- branch: `main`
- deployment id: `0ff1f34e-b03c-488f-951a-526d386cabe3`
- service: `web`
- environment: `production`

## DB Parity

Production Railway Postgres is reachable and schema-ready, but it is not
materialized with the expanded local full-catalog runtime dataset.

Current production counts:

- chains: `2`
- stores: `4`
- canonical products: `1599`
- source products: `3195`
- store prices: `3216`

Current local expanded E2E DB counts:

- chains: `2`
- stores: `5`
- canonical products: `10909`
- source products: `12512`
- store prices: `12511`

## Blocker

`production_db_not_materialized_with_expanded_local_catalog`

This means the live app has the latest code guardrails and smoke counters, but
live receipt coverage remains lower than local expanded-catalog coverage until
the production DB is safely materialized or an equivalent production import path
is verified.

## Non-Goals

This readback did not:

- import local expanded catalog rows into production,
- activate aliases,
- enable broad fuzzy matching,
- claim arbitrary Hebrew receipt support,
- clear the receipt-corpus majority gate.

