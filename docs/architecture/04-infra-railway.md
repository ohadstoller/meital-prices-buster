# 04 — Infrastructure: Railway

**Parent:** [00-overview.md](./00-overview.md)

> [!WARNING]
> This file contains a **partly stale 2026-06-30 infrastructure snapshot and
> target architecture**. It is not the current operator runbook. For the live
> domain, service/deployment identity, safe variable handling, release proof,
> logging commands, and rollback caveats verified on 2026-08-04, use
> [`../../INSTRUCTIONS.md`](../../INSTRUCTIONS.md#10-railway-production) first.
> Reconcile every state-changing command here with current CLI help and live
> Railway state before use.

---

## Historical deployment snapshot (2026-06-30)

> Operational summary. Update this section only when infra reality changes.
> Last docs reconciliation: 2026-06-30. Latest cited Railway auth/source
> readback: 2026-06-30. Latest cited public smoke: 2026-06-21.

| Field | Value |
|-------|-------|
| Workspace | Daniel/client workspace `My Projects` (`1df06df4-dfe8-482e-9b55-14e85aea5724`), account `manager@studiohess.org` |
| Project | `Meital` (`428884af-5dee-475e-ad1b-a258aa3add80`) |
| Environment | `production` (`fafab17d-556b-4e30-9fae-2afccc140c1a`) |
| Live URL | https://web-production-f564a.up.railway.app |
| Custom domain | `fuckda.store` is added in Railway but pending domain registration, DNS, and ownership validation |
| Services deployed | `web` (`ba0564ce-d5dd-4055-9fa6-b746003fabe5`), `Postgres` (`dc03b052-9a18-4865-ae96-71a15e528029`), and `Redis` (`9e7d097c-56bd-4ef9-ad2d-ff7dd45f299c`) |
| Builder | **Railpack** (Railway has migrated away from Nixpacks; auto-detected for Next.js) |
| Region | `sfo` (single replica) — revisit EU region before production traffic if required |
| Source | GitHub repo `ohadstoller/meital-prices-buster`, branch `main`, root `/web`; authenticated readback is in [`../data/railway-auth-deploy-readback-current-2026-06-20.md`](../data/railway-auth-deploy-readback-current-2026-06-20.md) |
| Deploy mechanism | PR -> merge to `main` -> Railway source deploy. Manual `railway up` is fallback only. |
| Latest smoke anchor | [`../data/live-guarded-unknown-market-main-merge-smoke-2026-06-21.md`](../data/live-guarded-unknown-market-main-merge-smoke-2026-06-21.md) |

### Ownership migration status

Target owner is the client Railway account `manager@studiohess.org` in a client-owned workspace/project named `Meital`.

Verified in the current evidence set:

- Client workspace is on Pro.
- A new client-owned Railway project was created instead of transferring the older Ohad-owned project.
- The client-owned app is live and connected to client-owned Postgres.
- A client-owned Redis service is provisioned for shared app-level rate limiting.
- Ohad can manage/read the client-owned project after the 2026-06-20 Railway auth repair.
- The client-owned `web` service source is bound to GitHub branch `main`, root `/web`.
- The older Ohad-owned `meital-prices-buster` Railway project and `https://meital.up.railway.app` URL may still exist as a legacy deployment until intentionally decommissioned or transferred.

Remaining ownership/deploy follow-up:

1. Decide whether to keep, transfer, or decommission the older Ohad-owned Railway project/URL.
2. Register `fuckda.store`, put it behind Cloudflare or an equivalent CDN/WAF,
   and complete the required DNS records for the pending Railway custom domain.
3. Revisit region selection before production traffic if data-residency or latency requires EU hosting.
4. Keep authenticated Railway CLI/API readback healthy enough to verify deploy metadata after source deploys.

### Services NOT yet provisioned

These are part of the v1 plan but have not been created in the Railway project yet. Provision them when their corresponding workstream starts (see [`08-development-roadmap.md`](./08-development-roadmap.md)).

| Service | When to provision | Why |
|---------|-------------------|-----|
| `analytics` (Umami container) | Start of week 3 (after `Postgres`) | Self-hosted analytics, shares Postgres |

---

## Services (target architecture)

Four services on a single Railway project once fully provisioned:

| Service | Type | Image / Builder | Purpose |
|---------|------|----------------|---------|
| `web` | Web Service | Railpack (auto-detected from `package.json`) | Next.js 16 full-stack app |
| `Postgres` | PostgreSQL | Railway managed Postgres (`ghcr.io/railwayapp-templates/postgres-ssl:18`) | Price database, scan sessions, analytics events |
| `Redis` | Redis | Railway managed Redis (`redis:8.2.1`) | Shared app-level rate-limit bucket state |
| `analytics` | Docker | `ghcr.io/umami-software/umami:postgresql-latest` | Self-hosted Umami analytics (Postgres-native) |

---

## Environment Variables

### `web` service

```env
# Database
DATABASE_URL=${{Postgres.DATABASE_URL}}            # Railway internal reference in the client-owned project
REDIS_URL=${{Redis.REDIS_URL}}                     # Railway internal reference for shared rate-limit buckets

# OCR
GOOGLE_CLOUD_VISION_API_KEY=<secret>
ENABLE_TEST_ONLY_GOOGLE_VISION_OCR=false          # true only for explicit local/test OCR execution
GOOGLE_VISION_OCR_ALLOW_PRODUCTION_TESTS=false    # production test escape hatch; keep false by default
OCR_GOOGLE_VISION_TEST_ONLY_ENABLE_EXECUTION=false

# Chat (Claude)
ANTHROPIC_API_KEY=<secret>                         # optional future chat orchestration

# Analytics (Umami)
NEXT_PUBLIC_UMAMI_WEBSITE_ID=<uuid>                  # From Umami dashboard after site creation
NEXT_PUBLIC_UMAMI_HOST=https://analytics.meital.app  # Umami instance URL

# Error tracking
NEXT_PUBLIC_SENTRY_DSN=https://<key>@o<org>.ingest.sentry.io/<project>
SENTRY_AUTH_TOKEN=<secret>                          # For source map uploads

# App config
NEXT_PUBLIC_ENABLE_MOCKS=false                      # true only for local MSW mock mode
CANONICAL_IDENTITY_DIAGNOSTIC_LOOKUP_ENABLED=false
CANONICAL_IDENTITY_DIAGNOSTIC_LOOKUP_ACCEPTED=false
RUNTIME_CANDIDATE_MATCHING_ENABLED=false
RUNTIME_CANDIDATE_GUARDRAIL_ACCEPTED=false
OCR_NAME_ONLY_RUNTIME_FEED_ENABLED=false
VLM_STRUCTURED_INTAKE_REPLAY_ENABLED=false
RATE_LIMIT_BUCKET_SIZE=10
RATE_LIMIT_REFILL_RATE=2
RATE_LIMIT_BACKEND=redis                           # production app-level limiter; local/test may omit for memory fallback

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

### `Redis` service

Railway manages this automatically. Do not commit generated values.

```env
REDIS_URL=<auto-generated internal Redis URL>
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
- **`web/.env.example`:** Checked into repo with placeholder values and comments. No real secrets.
- **`.env.local`:** Local development only. Listed in `.gitignore`.

---

## Deploy Flow

### Current client-owned deployment

```
Developer merges reviewed code to main
        |
        v
Railway source deploy reads GitHub branch main with root /web
        |
        v
Railway builds via Railpack
  - Auto-detects Next.js from web/package.json
        |
        v
Traffic serves from https://web-production-f564a.up.railway.app
```

**Workflow rule:** keep normal code work on feature/infra branches, merge to
`main`, then verify Railway source deployment metadata plus public smoke.

### Fallback (manual CLI)

`railway up --detach -m "<summary>"` from the `/web` directory is fallback only.
Use it for:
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

> `/api/health` exists and has DB configured/reachable/schema-ready evidence in
> the current smoke artifacts. Railway `healthcheckPath` may still be unset; set
> it only after confirming the desired health-check contract for normal deploys.

---

## Deployment Operations

Day-to-day Railway operations go through the `use-railway` skill (available to Codex/Claude agents at `.agents/skills/use-railway/SKILL.md`). The skill handles auth, context resolution, deploy, logs, metrics, rollback, and Agent chat. Prefer it over hand-rolled CLI in most cases — but for muscle memory, the commands below are the ones you'll use most.

**Agent tooling preference:** use `use-railway` + Railway CLI as the source of truth for deploy/release operations. Railway MCP is useful for read/status/config checks when authenticated; if MCP returns an auth error, fall back to CLI. For mutations, resolve project/environment/service first and prefer explicit IDs:

- Project: `428884af-5dee-475e-ad1b-a258aa3add80`
- Environment: `fafab17d-556b-4e30-9fae-2afccc140c1a`
- Services: `web` / `ba0564ce-d5dd-4055-9fa6-b746003fabe5`; `Postgres` / `dc03b052-9a18-4865-ae96-71a15e528029`; `Redis` / `9e7d097c-56bd-4ef9-ad2d-ff7dd45f299c`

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
# Preferred deploy path is PR -> merge to main -> Railway source deploy.
# Use this only for an explicit out-of-band deploy:
railway up --detach -m "deploy: <short summary>"

# Tail logs as it boots:
railway logs --service web --lines 200
```

### Inspect / debug

```bash
railway status --json                          # current linked context
railway deployment list --service web --environment production --limit 10 --json
# Names only. Never display or paste the unfiltered variable payload:
railway variable list --service web --environment production --json | jq 'keys | sort'
railway metrics --service web --environment production --since 1h --json
railway logs --service web --environment production --lines 200 --json
```

### Rollback

```bash
# Installed Railway CLI 5.15.0 cannot select an arbitrary historical deployment
# with `railway redeploy`. Use the dashboard's verified rollback action, or a
# separately verified current API path, after confirming the exact target.
# Dashboard: web service → Deployments → "Rollback" on the desired entry.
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
| Google Vision OCR | $0-25 | Set in Google Cloud billing | Current controlled OCR provider |
| OpenAI VLM diagnostics | $0-40 | Set in OpenAI usage limits | Local/diagnostic experiment path only |
| Anthropic chat | $0-30 | Set in Anthropic console | Optional future chat orchestration |
| Sentry | $0 | Free tier 5K events/mo | |
| **External total** | **$0-95/month** | | Depends on diagnostic usage |

### Pessimistic Cost Scenario

If repeated VLM diagnostics are enabled and chat formatting moves to a paid
LLM path, provider spend can exceed the current controlled OCR-only baseline:

| Component | Pessimistic Monthly | Notes |
|-----------|-------------------|-------|
| Railway (web + db + Umami) | $11-28 | Same as baseline |
| OpenAI VLM diagnostics | $15-40 | Depends on image count/model |
| Paid chat formatting | $20-40 | Depends on selected model/session count |
| Sentry | $0 | Free tier |
| **Pessimistic total** | **$46-108/month** | |

**Trigger conditions for entering the pessimistic scenario:**
1. Diagnostic VLM extraction is run repeatedly beyond cached replay fixtures.
2. Chat formatting is enabled with a paid model for client-facing flows.
3. Both conditions simultaneously represent the worst case. If only one triggers,
   costs should stay closer to the baseline.

> If pessimistic costs exceed the $50 Railway re-evaluation threshold from ADR-1, discuss with client before proceeding.

### Hard Caps (Financial Failsafe)

1. **Anthropic console:** Set monthly spending limit before enabling paid chat.
2. **Google Cloud Vision / OpenAI diagnostics:** set provider-side caps or billing
   alerts before repeated OCR/VLM experiment runs.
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

- **Production:** `main` branch source-deploys through Railway
- **Staging:** Create a separate Railway environment linked to a `staging` branch (or PR previews serve this purpose)

For a solo developer on a 4-week timeline, **PR previews are sufficient** as a staging mechanism. A dedicated staging environment is optional.

---

## Acceptance Criteria

- [x] Client-owned `web` service is deployed and returns HTTP 200
- [x] Client-owned Railway Postgres is provisioned and Phase 1a `db:verify` passes
- [x] Client-owned `web` service is source-bound to GitHub branch `main`, root `/web`
- [x] Health check (`GET /api/health`) returns 200 with DB configured/reachable/schema-ready evidence in current smoke artifacts
- [ ] HTTPS is live on custom domain (no mixed content warnings)
- [ ] Umami is accessible at analytics subdomain
- [ ] Environment variables are set and not exposed in build logs
- [x] `web/.env.example` is in repo with current local placeholders
- [ ] Railway usage dashboard shows resource consumption
- [ ] Provider spend caps/alerts are configured for active OCR/LLM/VLM providers
- [ ] `pg_dump` produces a valid backup file
