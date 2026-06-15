# MVP 2-Chain Seed Import Implementation Evidence

**Date:** 2026-06-15
**Status:** implemented, run, and verified on client Railway Postgres

## Implemented

- Added strict mini-plan:
  - `.omx/plans/prd-backend-2chain-seed-import-20260615T173313Z.md`
  - `.omx/plans/test-spec-backend-2chain-seed-import-20260615T173313Z.md`
- Added successor approval artifact:
  - `docs/data/mvp-2chain-seed-import-approval.json`
- Added DB seed/import CLI:
  - `pnpm --dir web db:seed:mvp-proof-scope`
  - dry-run: `pnpm --dir web db:seed:mvp-proof-scope -- --dry-run --format=json`
  - verify-only: `pnpm --dir web db:seed:mvp-proof-scope -- --verify-only --format=json`

## Scope

The importer is non-destructive and idempotent for the current seed stage. It writes only:

- 2 chains
- 2 stores
- 9 canonical products with `review_status='needs_review'`
- 18 source products
- 9 inactive barcode alias candidates with `active=false`, `source_product_id=null`, and `confidence=0`
- 1 manual import snapshot audit row

It does not write `store_prices`, activate aliases, run matching/evaluator/OCR, touch APIs/frontend, reset DB state, or change Railway config.

## Verification Run

- `pnpm --dir web db:seed:mvp-proof-scope -- --dry-run --format=json`
  - passed
  - planned 41 non-price seed rows
  - all downstream capability flags false
- `pnpm --dir web test`
  - passed: 91 files, 524 tests
- `pnpm --dir web exec tsc --noEmit`
  - passed
- `pnpm --dir web lint`
  - passed with the existing generated `web/public/mockServiceWorker.js` unused-disable warning
- `git diff --check`
  - passed

## Real DB Write Status

The real client-owned Railway Postgres write was completed after Railway CLI re-auth. See [mvp-2chain-seed-import-railway-verification-2026-06-15.md](./mvp-2chain-seed-import-railway-verification-2026-06-15.md).

Verified database counts:

- 2 chains
- 2 stores
- 9 canonical products
- 18 source products
- 9 inactive product aliases
- 0 active seed barcode aliases
- 0 store prices
- 1 import snapshot

No reset commands were run against the client Railway Postgres.

## Remaining Gates

This implementation does not clear:

- store-price import readiness
- alias activation
- barcode/evaluator gates
- receipt-input acceptance
- runtime matcher readiness
- OCR/provider readiness
- API/frontend integration
- live proof
