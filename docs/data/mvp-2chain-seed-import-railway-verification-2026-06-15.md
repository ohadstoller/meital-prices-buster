# MVP 2-Chain Seed Import Railway Verification

**Date:** 2026-06-15  
**Railway project:** Meital  
**Environment:** production  
**Database:** client-owned Railway Postgres  
**Status:** Seed import completed and verify-only passed

## Commands

Commands were run through Railway variables without printing database credentials.

- Schema verification:
  - `railway run --project 428884af-5dee-475e-ad1b-a258aa3add80 --environment production --service Postgres -- sh -lc 'DATABASE_URL="$DATABASE_PUBLIC_URL" DATABASE_SSL_INSECURE=true pnpm --dir web db:verify'`
- Dry-run:
  - `railway run --project 428884af-5dee-475e-ad1b-a258aa3add80 --environment production --service web -- pnpm --dir web db:seed:mvp-proof-scope -- --dry-run --format=json`
- Seed write:
  - `railway run --project 428884af-5dee-475e-ad1b-a258aa3add80 --environment production --service Postgres -- sh -lc 'DATABASE_URL="$DATABASE_PUBLIC_URL" DATABASE_SSL_INSECURE=true pnpm --dir web db:seed:mvp-proof-scope -- --format=json'`
- Verify-only:
  - `railway run --project 428884af-5dee-475e-ad1b-a258aa3add80 --environment production --service Postgres -- sh -lc 'DATABASE_URL="$DATABASE_PUBLIC_URL" DATABASE_SSL_INSECURE=true pnpm --dir web db:seed:mvp-proof-scope -- --verify-only --format=json'`

`DATABASE_SSL_INSECURE=true` was required for the local client because the Railway Postgres public endpoint presents a self-signed certificate chain. This was used only for local verification/import connectivity and did not change Railway configuration.

## Results

Schema verification passed:

- `Phase 1a database schema verification passed.`

Seed write returned:

- `status`: `seed_import_completed`
- `mode`: `write`
- planned non-price seed rows: 41
- all capability flags false for alias activation, store price writes, runtime matching, evaluator readiness, OCR, API/frontend, and live proof

Verify-only returned:

- `status`: `seed_import_verified`
- `mode`: `verify-only`

Verified database counts:

- chains: 2
- stores: 2
- canonical products: 9
- source products: 18
- inactive product aliases: 9
- active product aliases for seed barcodes: 0
- store prices: 0
- import snapshots: 1

## Boundaries

This clears the import-execution and DB count-verification blocker for the constrained seed scope only.

It does not clear:

- store-price import readiness
- alias activation
- barcode/evaluator gates
- receipt-input acceptance
- false-positive evaluator readiness
- runtime matcher readiness
- OCR/provider readiness
- API/frontend integration
- live proof

No destructive reset commands were run against the client Railway Postgres.
