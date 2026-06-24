# Meital 2.0 — Web App

The Next.js full-stack app for Meital 2.0 (Israeli supermarket receipt analyzer). For project background, locked decisions, and the broader plan, start at [`../docs/architecture/00-overview.md`](../docs/architecture/00-overview.md). For current status (what's done, what's open), see [`../docs/STATUS.md`](../docs/STATUS.md).

**Stack:** Next.js 16 (App Router) · React 19 · TypeScript · Tailwind v4 · Motion 12 · Zustand · MSW · Vitest

**Hosting:** Single Railway service. **Not Vercel.** See [`../docs/architecture/04-infra-railway.md`](../docs/architecture/04-infra-railway.md).

---

## Local development

```bash
# From the repo root, then:
cd web
pnpm install
pnpm dev
```

Open http://localhost:3000. The app runs in `dir="rtl"` with Hebrew copy by default.

### Environment

Copy `.env.example` to `.env.local` and fill in only the keys needed for the path
you are running. MSW is now optional local mock mode; the verified Railway path
uses the DB-backed API with `NEXT_PUBLIC_ENABLE_MOCKS=false`.

| Var | Purpose |
|-----|---------|
| `NEXT_PUBLIC_ENABLE_MOCKS` | `true` for local MSW mocks; `false` for DB-backed scan/API paths |
| `DATABASE_URL` | Local or Railway Postgres for runtime/API and non-reset DB scripts |
| `TEST_DATABASE_URL` | Test/staging Postgres for migration verification and `db:reset:test`; reset never uses `DATABASE_URL` |
| `DATABASE_SSL` | Set `true` to enable verified TLS for DB scripts |
| `DATABASE_SSL_CA` | Optional CA certificate for verified DB TLS; `\n` escapes are supported |
| `DATABASE_SSL_INSECURE` | Explicit local/private-test opt-in for unverified DB TLS; do not use for staging or production |
| `GOOGLE_CLOUD_VISION_API_KEY` | Google Vision OCR for controlled OCR paths |
| `ENABLE_TEST_ONLY_GOOGLE_VISION_OCR` | Local/test opt-in for executing Google Vision OCR |
| `OPENAI_API_KEY` | Local `web/experiments` VLM diagnostics only, not normal runtime |
| `ANTHROPIC_API_KEY` | Optional future chat orchestration; not required for current scan flow |
| `NEXT_PUBLIC_SENTRY_DSN` | Optional future error tracking |

## Scripts

```bash
pnpm dev          # next dev
pnpm build        # next build (production)
pnpm start        # next start (after build)
pnpm lint         # eslint
pnpm test         # vitest run
pnpm test:watch   # vitest in watch mode
pnpm db:migrate   # apply SQL migrations to TEST_DATABASE_URL, else DATABASE_URL
pnpm db:status    # print migration ledger status
pnpm db:verify    # verify migrated schema, constraints, indexes, and extensions
pnpm db:reset:test # drop/recreate public schema, requires TEST_DATABASE_URL and NODE_ENV=test or ALLOW_DB_RESET=true
```

`db:reset:test` is destructive by design and is test-only. It never falls back to `DATABASE_URL`.

## Tests

Vitest covers API routes, backend/readiness reports, product identity, OCR,
components, and store behavior. Playwright specs live under `e2e/`. The count
changes often; use this when you need the current list:

```bash
rg --files web | rg '(\\.test|\\.spec)\\.(ts|tsx|js|jsx)$'
```

MSW is wired via `src/mocks/` and `MswProvider`, but it is not the production
default.

## Deploy

Production is at https://web-production-f564a.up.railway.app — single Railway
service, region `sfo`, builder Railpack. The client-owned Railway service is
source-bound to GitHub branch `main` with root `/web`; manual CLI deploy is the
fallback path for explicit out-of-band releases.

```bash
railway up --detach -m "deploy: <short summary>" # fallback only
```

Full runbook (source binding, rollback, logs, env vars, manual fallback) lives
in [`../docs/architecture/04-infra-railway.md`](../docs/architecture/04-infra-railway.md#deployment-operations).

## Important: this is NOT the Next.js you know

See [`AGENTS.md`](./AGENTS.md). Next.js 16 ships breaking changes vs. older docs. When in doubt, read the relevant guide under `node_modules/next/dist/docs/` before writing code.
