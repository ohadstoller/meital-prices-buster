# Real Postgres Verification And Migrations Evidence

**Date:** 2026-06-15
**Lane:** Strict
**Status:** superseded_by_client_railway_verification

> Supersession note: this document records the earlier missing-local-DB state. It is superseded by [`railway-client-deployment-verification-2026-06-15.md`](./railway-client-deployment-verification-2026-06-15.md), where `db:migrate` and `db:verify` passed against the client-owned Railway Postgres, and by [`mvp-2chain-seed-import-railway-verification-2026-06-15.md`](./mvp-2chain-seed-import-railway-verification-2026-06-15.md), where the constrained 2-chain seed import and verify-only checks passed.

## Summary

The Phase 1a migration foundation is ready for a real non-production Postgres target, but real database execution was not run in this environment because neither `TEST_DATABASE_URL` nor `DATABASE_URL` is set.

This is an intentional blocker. It keeps seed/import implementation, evaluator promotion, runtime matching, API/frontend migration, and live proof blocked until a configured database target is verified.

## Implemented Tooling

- `web/db/migrations/001_phase1a_schema.sql`
- `web/scripts/db/migrate.mjs`
- `web/scripts/db/verify-schema.mjs`
- `web/src/lib/__tests__/db-migration-static.test.ts`
- `web/package.json` DB scripts:
  - `db:migrate`
  - `db:status`
  - `db:verify`
  - `db:reset:test`

## Expected Database Environment

| Variable | Required for | Notes |
| --- | --- | --- |
| `TEST_DATABASE_URL` | Non-production migrate/verify/reset | Preferred target for this strict lane. Reset never falls back to `DATABASE_URL`. |
| `DATABASE_URL` | Future non-reset migrate/status/verify | Not used for test reset. Avoid production until explicitly approved. |
| `DATABASE_SSL` | Verified TLS opt-in | Set `true` when the target requires SSL and system roots are enough. |
| `DATABASE_SSL_CA` | Verified TLS CA | Optional CA certificate; escaped `\n` sequences are supported. |
| `DATABASE_SSL_INSECURE` | Local/private test only | Explicit opt-in for unverified TLS. Do not use for staging or production. |

## Missing-Env Smoke

With both `TEST_DATABASE_URL` and `DATABASE_URL` absent:

- `pnpm --dir web db:status` must exit nonzero with an explicit missing database URL message.
- `pnpm --dir web db:verify` must exit nonzero with an explicit missing database URL message.

Observed local result:

| Command | Result |
| --- | --- |
| `env -u TEST_DATABASE_URL -u DATABASE_URL pnpm --dir web db:status` | exited 1 with `Set TEST_DATABASE_URL or DATABASE_URL before running database migrations.` |
| `env -u TEST_DATABASE_URL -u DATABASE_URL pnpm --dir web db:verify` | exited 1 with `Set TEST_DATABASE_URL or DATABASE_URL before verifying the database schema.` |

This behavior is also locked by `web/src/lib/__tests__/db-migration-cli.test.ts`.

## Static Verification

Observed local result:

| Command | Result |
| --- | --- |
| `pnpm --dir web exec vitest run src/lib/__tests__/db-migration-static.test.ts src/lib/__tests__/db-migration-cli.test.ts` | passed |
| `pnpm --dir web exec tsc --noEmit` | passed |
| `pnpm --dir web test` | passed, 89 files / 518 tests |
| `pnpm --dir web lint` | passed with the existing generated MSW warning only |
| `git diff --check` | passed |

## Real DB Verification Blocker

The following remain not run:

- `pnpm --dir web db:migrate`
- `pnpm --dir web db:verify` against a real target
- `pnpm --dir web db:status` against a real target
- `NODE_ENV=test pnpm --dir web db:reset:test` against a disposable `TEST_DATABASE_URL`

## Downstream Gate

Task 7, 2-chain seed/import implementation, must not run until:

1. a non-production `TEST_DATABASE_URL` is configured,
2. `pnpm --dir web db:migrate` succeeds,
3. `pnpm --dir web db:verify` succeeds,
4. reset behavior is tested only against a disposable test database, and
5. import scripts continue to reject the static dry-run artifact as a seed payload.
