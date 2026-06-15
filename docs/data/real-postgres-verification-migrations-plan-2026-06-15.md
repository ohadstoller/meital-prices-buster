# Real Postgres Verification And Migrations Plan

**Date:** 2026-06-15
**Lane:** Strict
**Status:** superseded by client Railway Postgres verification

> Supersession note: this plan captured the pre-Railway-verification state. It is superseded by [`railway-client-deployment-verification-2026-06-15.md`](./railway-client-deployment-verification-2026-06-15.md), where the client-owned Railway Postgres was created and Phase 1a migration verification passed, and by [`mvp-2chain-seed-import-railway-verification-2026-06-15.md`](./mvp-2chain-seed-import-railway-verification-2026-06-15.md), where non-reset seed/import verification passed. Destructive reset tests still require a separate `TEST_DATABASE_URL`.

## Objective

Commit the Phase 1a Postgres migration foundation and verification tooling needed before any seed/import slice can write data.

This slice must prove the migration surface is explicit, auditable, and fail-closed when no database target is configured. It must not provision infrastructure or run against production by accident.

## Scope

- Add `web/db/migrations/001_phase1a_schema.sql`.
- Add migration runner/status/reset tooling under `web/scripts/db/`.
- Add schema verification tooling under `web/scripts/db/`.
- Add package scripts for migration/status/reset/verify.
- Add static tests that lock the schema, constraints, indexes, ledger, and destructive reset guardrails.
- Document the required database environment variables.
- Record whether real `db:migrate` and `db:verify` were run.

## Required Schema Surface

- Enable `pg_trgm` and `pgcrypto`.
- Create `schema_migrations` with a sha256 checksum ledger.
- Create the Phase 1a application tables:
  - `chains`
  - `stores`
  - `import_snapshots`
  - `staging_price_rows`
  - `source_products`
  - `canonical_products`
  - `product_aliases`
  - `store_prices`
  - `promotions`
  - `product_match_candidates`
  - `insights`
  - `scan_sessions`
  - `analytics_events`
- Preserve chain-scoped source product identity.
- Preserve active-alias uniqueness per source product.
- Add trigram GIN indexes on normalized product names and active aliases.
- Add nonnegative numeric checks, enum-like checks, and expiring scan sessions.

## Safety Contract

- `db:reset:test` must require `TEST_DATABASE_URL`; it must never fall back to `DATABASE_URL`.
- Destructive reset must require `NODE_ENV=test` or `ALLOW_DB_RESET=true`.
- Migration runs must be serialized with a Postgres advisory lock.
- DB TLS must verify certificates by default; `DATABASE_SSL_INSECURE=true` is local/private-test only.
- `db:migrate`, `db:status`, and `db:verify` may use `TEST_DATABASE_URL` first, then `DATABASE_URL` for future non-reset environments.
- Do not provision Railway Postgres or use production credentials in this slice.

## Verification Matrix

Required in this slice:

- `pnpm --dir web exec vitest run src/lib/__tests__/db-migration-static.test.ts`
- `pnpm --dir web exec tsc --noEmit`
- `pnpm --dir web test`
- `pnpm --dir web lint`
- `git diff --check`
- Missing-env smoke for DB commands must fail clearly when neither `TEST_DATABASE_URL` nor `DATABASE_URL` is set.

Deferred until a real non-production Postgres target is provided:

- `pnpm --dir web db:migrate`
- `pnpm --dir web db:verify`
- `pnpm --dir web db:status` against a configured target
- Optional `NODE_ENV=test pnpm --dir web db:reset:test` against a disposable `TEST_DATABASE_URL`

## Acceptance Criteria

- Static tests prove the expected migration surface and guardrails.
- Missing database environment produces explicit nonzero failures, not silent success.
- Status documentation records that real DB execution is still blocked when the URL is unavailable.
- Seed/import implementation remains blocked until real migration apply and schema verification pass.

## Exclusions

- No seed/import implementation.
- No source downloads or scraping.
- No OCR.
- No runtime matching.
- No alias activation.
- No API/frontend changes.
- No Railway provisioning or production deployment changes.
