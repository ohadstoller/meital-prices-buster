# 04 — Infrastructure: Railway

**Parent:** [00-overview.md](./00-overview.md)

---

## Current Deployment State (live)

> Source of truth for what's actually running. Update this section whenever infra state changes. Last verified: 2026-06-15.

| Field | Value |
|-------|-------|
| Workspace | Daniel/client workspace `My Projects` (`1df06df4-dfe8-482e-9b55-14e85aea5724`), account `manager@studiohess.org` |
| Project | `Meital` (`428884af-5dee-475e-ad1b-a258aa3add80`) |
| Environment | `production` (`fafab17d-556b-4e30-9fae-2afccc140c1a`) |
| Live URL | https://web-production-f564a.up.railway.app |
| Custom domain | _none yet_ (the live URL is a Railway-managed generated service domain) |
| Services deployed | `web` (`ba0564ce-d5dd-4055-9fa6-b746003fabe5`) and `Postgres` (`dc03b052-9a18-4865-ae96-71a15e528029`) |
| Active web deployment | `d84918fe-0017-499f-939e-4d89e2663ddc` — 2026-06-15T14:22:00Z, status SUCCESS / RUNNING |
| Active Postgres deployment | `6adf3b9e-8db0-419f-867d-f61cd5fe45c7` — 2026-06-15T13:29:01Z, status SUCCESS / RUNNING |
| Builder | **Railpack** (Railway has migrated away from Nixpacks; auto-detected for Next.js) |
| Region | `sfo` (single replica) — revisit EU region before production traffic if required |
| Source | Manual `railway up` from local `/web`; GitHub source is not yet connected on the client-owned project |
| Deploy mechanism | **Manual Railway CLI deploy** for the client-owned project. GitHub auto-deploy remains a follow-up before normal production operations. |

### Ownership migration status

Target owner is the client Railway account `manager@studiohess.org` in a client-owned workspace/project named `Meital`.

Verified 2026-06-15:

- Client workspace is on Pro.
- `ohadstoller@gmail.com` was invited by the user as Admin; Ohad should still accept/confirm the invitation before Daniel's 2FA flow is no longer needed.
- A new client-owned Railway project was created instead of transferring the older Ohad-owned project.
- The client-owned app is live and connected to client-owned Postgres.
- The older Ohad-owned `meital-prices-buster` Railway project and `https://meital.up.railway.app` URL may still exist as a legacy deployment until intentionally decommissioned or transferred.

Remaining ownership/deploy follow-up:

1. Accept/confirm Ohad's Admin invitation from `ohadstoller@gmail.com`.
2. Connect the client-owned `web` service to GitHub auto-deploy from `ohadstoller/meital-prices-buster`, branch `main`, root `/web`, or explicitly keep manual CLI deploys as the policy.
3. Decide whether to keep, transfer, or decommission the older Ohad-owned Railway project/URL.
4. Add a custom/client domain when ready.
5. Revisit region selection before production traffic if data-residency or latency requires EU hosting.

### Services NOT yet provisioned

These are part of the v1 plan but have not been created in the Railway project yet. Provision them when their corresponding workstream starts (see [`08-development-roadmap.md`](./08-development-roadmap.md)).

| Service | When to provision | Why |
|---------|-------------------|-----|
| `analytics` (Umami container) | Start of week 3 (after `Postgres`) | Self-hosted analytics, shares Postgres |

---

## Services (target architecture)

Three services on a single Railway project once fully provisioned:

| Service | Type | Image / Builder | Purpose |
|---------|------|----------------|---------|
| `web` | Web Service | Railpack (auto-detected from `package.json`) | Next.js 16 full-stack app |
| `Postgres` | PostgreSQL | Railway managed Postgres (`ghcr.io/railwayapp-templates/postgres-ssl:18`) | Price database, scan sessions, analytics events |
| `analytics` | Docker | `ghcr.io/umami-software/umami:postgresql-latest` | Self-hosted Umami analytics (Postgres-native) |

### Deferred (documented, not deployed in v1)

| Service | Type | When to Add | Trigger |
|---------|------|-------------|---------|
| `redis` | Redis | Phase 2 or if abuse detected | Persistent rate limiting across deploys/instances |

---

## Environment Variables

### `web` service

```env
# Database
DATABASE_URL=${{Postgres.DATABASE_URL}}            # Railway internal reference in the client-owned project

# OCR (GLM / Zhipu)
ZHIPU_API_KEY=<secret>
ZHIPU_MODEL=glm-4v-flash                          # TBD: glm-4v, glm-4.5v

# Chat (Claude)
ANTHROPIC_API_KEY=<secret>
ANTHROPIC_MODEL=claude-haiku-4-5-20250506          # Upgradable to sonnet

# Analytics (Umami)
NEXT_PUBLIC_UMAMI_WEBSITE_ID=<uuid>                  # From Umami dashboard after site creation
NEXT_PUBLIC_UMAMI_HOST=https://analytics.meital.app  # Umami instance URL

# Error tracking
NEXT_PUBLIC_SENTRY_DSN=https://<key>@o<org>.ingest.sentry.io/<project>
SENTRY_AUTH_TOKEN=<secret>                          # For source map uploads

# App config
NEXT_PUBLIC_ENABLE_MOCKS=true                       # keep true until real backend/API flow is ready
RATE_LIMIT_BUCKET_SIZE=10
RATE_LIMIT_REFILL_RATE=2

# Node
NODE_ENV=production
```

### `Postgres` service

Railway manages these automatically:

```env
PGHOST=<auto>
PGPORT=5432
PGUSER=postgres
PGPASSWORD=<auto-generated>
PGDATABASE=railway
```

### `analytics` (Umami) service

```env
DATABASE_URL=postgres://postgres:${UMAMI_DB_PASSWORD}@${UMAMI_DB_HOST}:5432/umami
APP_SECRET=<64-char-random>                         # openssl rand -hex 32
TRACKER_SCRIPT_NAME=script.js                      # Default tracker script name
```

> Umami uses Postgres natively (no ClickHouse required). It can share the Railway Postgres instance via a separate database, or use a dedicated DB instance. On first boot, Umami auto-creates its schema and a default admin account (`admin` / `umami` — change immediately).

### Secrets Management

- **Railway Secret Manager:** All secrets stored as Railway environment variables (encrypted at rest, not exposed in build logs).
- **`.env.example`:** Checked into repo with placeholder values and comments. No real secrets.
- **`.env.local`:** Local development only. Listed in `.gitignore`.

---

## Deploy Flow

### Current client-owned deployment (manual CLI)

```
Developer deploys from local /web with Railway CLI
        |
        v
Railway uploads the /web app to the client-owned web service
        |
        v
Railway builds via Railpack
  - Auto-detects Next.js from web/package.json
        |
        v
Traffic serves from https://web-production-f564a.up.railway.app
```

**Workflow rule until GitHub auto-deploy is connected:** keep normal code work on feature/infra branches and merge to `main`, then deploy from a clean `/web` checkout with `railway up --detach -m "<summary>"`. Do not treat the current client project as webhook-backed until the Railway source connection is explicitly verified.

### Fallback (manual CLI)

`railway up --detach -m "<summary>"` from the `/web` directory is the current client-owned deploy path until GitHub auto-deploy is connected. Use it for:
- Hotfixes when GitHub is unreachable
- One-off previews from a non-main branch (not recommended once PR previews are wired)

### PR Previews

Railway supports "Preview Environments" on Pro plan:
- Each PR gets a temporary deploy with its own URL
- Shares the same database (read-only access recommended for previews)
- Auto-deleted when PR is merged or closed
- Useful for client review of UI changes

### Build Configuration

```toml
# railway.toml (optional — Railpack auto-detects most settings)
[build]
builder = "railpack"

[deploy]
healthcheckPath = "/api/health"   # wire after /api/health includes the planned DB check
healthcheckTimeout = 300
restartPolicyType = "ON_FAILURE"
restartPolicyMaxRetries = 3
```

> `/api/health` currently exists as a basic liveness route. Railway `healthcheckPath` is still unset; wire it after the backend lands and the route includes the planned database connectivity check.

---

## Deployment Operations

Day-to-day Railway operations go through the `use-railway` skill (available to Codex/Claude agents at `.agents/skills/use-railway/SKILL.md`). The skill handles auth, context resolution, deploy, logs, metrics, rollback, and Agent chat. Prefer it over hand-rolled CLI in most cases — but for muscle memory, the commands below are the ones you'll use most.

**Agent tooling preference:** use `use-railway` + Railway CLI as the source of truth for deploy/release operations. Railway MCP is useful for read/status/config checks when authenticated; if MCP returns an auth error, fall back to CLI. For mutations, resolve project/environment/service first and prefer explicit IDs:

- Project: `428884af-5dee-475e-ad1b-a258aa3add80`
- Environment: `fafab17d-556b-4e30-9fae-2afccc140c1a`
- Services: `web` / `ba0564ce-d5dd-4055-9fa6-b746003fabe5`; `Postgres` / `dc03b052-9a18-4865-ae96-71a15e528029`

### One-time setup on a new machine

```bash
# Install
brew install railway              # macOS
# or: bash <(curl -fsSL https://railway.com/install.sh)

# Auth + link
railway login
railway link \
  --project 428884af-5dee-475e-ad1b-a258aa3add80 \
  --environment production \
  --service web
```

### Deploy from local (fallback)

```bash
# Preferred deploy path is PR -> merge to main -> Railway webhook.
# Use this only for an explicit out-of-band deploy:
railway up --detach -m "deploy: <short summary>"

# Tail logs as it boots:
railway logs --service web --lines 200
```

### Inspect / debug

```bash
railway status --json                          # current linked context
railway deployment list --json | head -50      # recent deploys
railway variable list --service web --json     # env vars
railway metrics --service web --since 1h --json
railway logs --service web --lines 200 --json
```

### Rollback

```bash
# List deployments, find a known-good ID, then:
railway redeploy --deployment <DEPLOYMENT_ID>
# Or via dashboard: web service → Deployments → "Rollback" on the desired entry.
```

### Set / unset env vars

```bash
railway variable set ANTHROPIC_API_KEY=sk-... --service web
railway variable unset OLD_VAR --service web
```

> **Reminder:** never commit real secrets. Use `railway variable set` (encrypted at rest) and keep `web/.env.example` updated with placeholder names.

---

## Custom Domain Setup

1. Purchase domain (e.g., `meital.app` or client-provided domain)
2. In Railway dashboard: Settings > Domains > Add Custom Domain
3. Railway provides CNAME record: `web-production-xxxx.up.railway.app`
4. Add CNAME in DNS registrar
5. Railway automatically provisions TLS certificate (Let's Encrypt)
6. Add subdomain for Umami: `analytics.meital.app` -> Umami service

**HTTPS:** Automatic via Railway. No manual cert management. Force-redirects HTTP to HTTPS.

---

## Cost Monitoring

### Railway Costs

| Service | Estimated Monthly | Notes |
|---------|------------------|-------|
| `web` (Next.js) | $5-10 | Hobby/Pro tier. ~256MB RAM, shared CPU |
| `db` (Postgres) | $5-15 | Based on storage: ~2.7 GB data + indexes |
| `analytics` (Umami) | $1-3 | Small container, ~128MB RAM, Postgres-native |
| **Railway total** | **$11-28/month** | |

### External Provider Costs

| Provider | Estimated Monthly | Hard Cap | Notes |
|----------|------------------|----------|-------|
| Zhipu (GLM OCR) | $0-15 | Set in Zhipu console | Flash tier may be free |
| Anthropic (Claude Haiku) | $2-30 | Set in Anthropic console | ~$0.002-0.005/session |
| Sentry | $0 | Free tier 5K events/mo | |
| **External total** | **$2-45/month** | | |

### Pessimistic Cost Scenario

If GLM OCR Hebrew quality is insufficient and we fall back to Gemini 2.5 Flash for OCR + Claude Sonnet for chat formatting:

| Component | Pessimistic Monthly | Notes |
|-----------|-------------------|-------|
| Railway (web + db + Umami) | $11-28 | Same as baseline |
| Gemini 2.5 Flash (OCR) | $15-40 | ~$0.01-0.03/receipt at scale |
| Claude Sonnet (chat) | $20-40 | ~$0.01-0.02/session (vs $0.002 for Haiku) |
| Sentry | $0 | Free tier |
| **Pessimistic total** | **$46-108/month** | |

**Trigger conditions for entering the pessimistic scenario:**
1. GLM Hebrew OCR accuracy fails the 10-receipt benchmark (<80%) AND Gemini Flash is selected as fallback.
2. Claude Haiku chat quality is deemed insufficient by client review AND Sonnet is required.
3. Both conditions simultaneously represent the worst case. If only one triggers, costs stay in the $25-55/mo range.

> If pessimistic costs exceed the $50 Railway re-evaluation threshold from ADR-1, discuss with client before proceeding.

### Hard Caps (Financial Failsafe)

1. **Anthropic console:** Set monthly spending limit to $50. API returns 429 if exceeded.
2. **Zhipu console:** Set monthly spending limit to equivalent of $30. API returns error if exceeded.
3. **Railway:** Set usage alerts at $30 and $50 thresholds. Railway does not auto-scale beyond plan limits.

### Monitoring Dashboard

- **Railway:** Built-in usage dashboard shows CPU, memory, network, storage per service.
- **Cost alerts:** Railway sends email when approaching plan limits.
- **Recommendation:** Check Railway dashboard weekly during first month post-launch to baseline costs.

---

## Backup / Restore

### PostgreSQL Backups

- **Railway automatic backups:** Railway Pro plan includes daily backups with 7-day retention.
- **Manual backup:** `railway run pg_dump -Fc meital > backup-$(date +%Y%m%d).dump`
- **Restore:** `railway run pg_restore -d meital backup-20260420.dump`

### Data Reproducibility

The price dataset is reproducible from the original sources (Kaggle CSV + chain portals). If the database is lost:

1. Re-run the import script (`scripts/import-prices.ts`)
2. Re-load the insight bank (`scripts/load-insights.ts`)
3. Scan sessions are ephemeral (30-min TTL) — no meaningful data loss.

Backups are **nice-to-have**, not critical. The import script is the authoritative source. Railway's daily backups provide defense-in-depth.

### What is NOT backed up

- Receipt images (never persisted — by design)
- Umami analytics data (self-hosted Umami uses Postgres; backed up by Railway if on Pro plan)
- Sentry data (SaaS, managed by Sentry)

---

## Rollback

### Application Rollback

Railway supports one-click rollback via the dashboard:

1. Navigate to Railway > `web` service > Deployments tab
2. Find the last known-good deployment
3. Click "Rollback" — Railway re-deploys that exact build artifact
4. Health check (`GET /api/health`) must pass before traffic switches

### Database Migration Rollback Policy

**Expand-then-contract pattern:** Never drop columns or rename columns in the same release that stops reading them.

- **Adding a column:** Safe. New code reads it; old code ignores it. No rollback concern.
- **Renaming a column:** Two-step release. (1) Add new column, write to both, read from new. (2) After confirming rollback window has passed, drop the old column in a subsequent release.
- **Dropping a column:** Only after confirming no running code reads it. Never in the same release that stops reading it.

**Failed migration handling:**

1. `node-pg-migrate` tracks applied migrations in a `pgmigrations` table.
2. If a migration fails mid-execution, check which statements succeeded (Postgres DDL is transactional for most operations).
3. Run `npx node-pg-migrate down` to reverse the last migration if the down-migration is defined.
4. If the down-migration is not defined or fails, manually reverse the change using Railway's `railway run psql` CLI.
5. If the database is in an unrecoverable state, restore from Railway's daily backup (Pro plan: 7-day retention).

---

## Staging Environment

Railway supports multiple environments per project:

- **Production:** `main` branch auto-deploys
- **Staging:** Create a separate Railway environment linked to a `staging` branch (or PR previews serve this purpose)

For a solo developer on a 4-week timeline, **PR previews are sufficient** as a staging mechanism. A dedicated staging environment is optional.

---

## Acceptance Criteria

- [x] Client-owned `web` service is deployed and returns HTTP 200
- [x] Client-owned Railway Postgres is provisioned and Phase 1a `db:verify` passes
- [ ] Push to `main` branch triggers client-owned Railway build and deploy
- [ ] Health check (`GET /api/health`) returns 200 with `db: "connected"` after the health route includes the planned DB check
- [ ] HTTPS is live on custom domain (no mixed content warnings)
- [ ] Umami is accessible at analytics subdomain
- [ ] Environment variables are set and not exposed in build logs
- [ ] `.env.example` is in repo with all variable names and placeholder values
- [ ] Railway usage dashboard shows resource consumption
- [ ] Anthropic and Zhipu spend caps are configured in their respective consoles
- [ ] `pg_dump` produces a valid backup file
