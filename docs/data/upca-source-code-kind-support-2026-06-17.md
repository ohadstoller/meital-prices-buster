# UPC-A Source-Code-Kind Support - 2026-06-17

## Purpose

Record the narrow source-code-kind follow-up after the OCR source-coverage realignment found a cleaner both-store OCR-demo candidate with a valid 12-digit UPC-A-style code.

This artifact records capability support only. It is not source-review approval, fixture expansion approval, import approval, OCR benchmark acceptance, alias activation, runtime fuzzy matching permission, or live proof.

## Implemented

- `classifySourceCode` now treats valid UPC-A checksum values as `global_upca`.
- Invalid 12-digit numeric values remain `chain_private`, preserving the conservative source-code fallback.
- Runtime exact-code matching can display already accepted `global_upca` catalog rows as barcode matches.
- Migration `002_add_global_upca_barcode_kind` updates `source_products.barcode_kind` to include `global_upca`.
- Schema verification now requires both migration ledger rows and inserts a rollback-only `global_upca` source row probe.

## Live DB Evidence

Secret-safe Railway public Postgres verification ran on the client-owned `Meital` production Postgres service without printing the connection string.

Commands executed through a wrapper:

- `pnpm --dir web db:migrate`
- `pnpm --dir web db:verify`

Result:

- `Applied 002_add_global_upca_barcode_kind.sql`
- `Database migrations are up to date.`
- `Phase 1a database schema verification passed.`

## Local Verification

- `pnpm --dir web exec vitest run src/lib/product-identity/__tests__/classify-source-code.test.ts src/lib/backend/__tests__/runtime-matcher.test.ts src/lib/__tests__/db-migration-static.test.ts --pool=forks --maxWorkers=1`
- `pnpm --dir web exec tsc --noEmit`
- `pnpm --dir web lint`
- `pnpm --dir web test`
- `git diff --check`

## Gates That Stay Closed

- `may_expand_seed_fixture`: `false`
- `may_write_source_products`: `false`
- `may_write_store_prices`: `false`
- `may_activate_aliases`: `false`
- `may_use_ocr_as_evidence`: `false`
- `may_run_runtime_matching_from_ocr`: `false`
- `may_promote_live_proof`: `false`

## Next Lane

Create a strict source-review and fixture-expansion approval artifact for the cleaner both-store UPC-A candidate using official selected-store PriceFull rows only. The package-mismatch candidate remains blocked.
