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

Copy `.env.example` to `.env.local` and fill in any keys you need locally. During the frontend-only phase, MSW serves all backend responses from `src/mocks/`, so most env vars aren't required to run the UI.

| Var | Purpose |
|-----|---------|
| `NEXT_PUBLIC_ENABLE_MOCKS` | `true` to route fetches through MSW (current default in prod too) |
| `ANTHROPIC_API_KEY` | Chat orchestration (Claude Haiku) — not yet wired |
| `ZHIPU_API_KEY` | OCR (GLM) — not yet wired |
| `DATABASE_URL` | Postgres on Railway — not yet provisioned |
| `TEST_DATABASE_URL` | Test/staging Postgres for migration verification and `db:reset:test`; reset never uses `DATABASE_URL` |
| `DATABASE_SSL` | Set `true` to enable verified TLS for DB scripts |
| `DATABASE_SSL_CA` | Optional CA certificate for verified DB TLS; `\n` escapes are supported |
| `DATABASE_SSL_INSECURE` | Explicit local/private-test opt-in for unverified DB TLS; do not use for staging or production |
| `NEXT_PUBLIC_SENTRY_DSN` | Error tracking — not yet wired |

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

22 Vitest specs cover components (`src/components/__tests__/`), utilities (`src/lib/__tests__/`), and the scan-session store (`src/store/__tests__/`). MSW is wired via `src/mocks/` and the `MswProvider` component.

## Deploy

Production is at https://web-production-a3b3d.up.railway.app — single Railway service, region `sfo`, builder Railpack. **Deploys are currently manual.** From a clean `main` checkout:

```bash
railway up --detach -m "deploy: <short summary>"
```

Full runbook (link, rollback, logs, env vars, GitHub auto-deploy migration) lives in [`../docs/architecture/04-infra-railway.md`](../docs/architecture/04-infra-railway.md#deployment-operations).

## Important: this is NOT the Next.js you know

See [`AGENTS.md`](./AGENTS.md). Next.js 16 ships breaking changes vs. older docs. When in doubt, read the relevant guide under `node_modules/next/dist/docs/` before writing code.
