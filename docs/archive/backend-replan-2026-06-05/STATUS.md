# Meital 2.0 — Master Status & TODO

**Single source of truth for "what's done, what's open, what's deployed."** Update at the end of every working session. If something changes in reality, change it here first, then propagate to the relevant architecture doc.

- **Plan source of truth:** [`architecture/00-overview.md`](./architecture/00-overview.md) and its companion docs (01–08)
- **Live URL:** https://meital.up.railway.app
- **Branch model:** feature/infra branches → PR → merge to `main` → Railway auto-deploys
- **Deploy mechanism:** GitHub push to `main` → Railway webhook → Railpack build from `/web` (live since 2026-06-05)
- **Last updated:** 2026-06-05

---

## Where we are

Week 1 of the roadmap (frontend prototype, 21 screens, MSW mocks) is **shipped and live in prod on Railway**. The current `web` deployment is GitHub-sourced from `main` commit `5c0ac21` (deployment id `19c62104`, 2026-06-05). Production currently serves MSW-mocked data (`NEXT_PUBLIC_ENABLE_MOCKS=true`), which is correct for the frontend-only phase.

The rest of the plan (OCR, chat orchestration, database, scrape, observability) is **not started**.

---

## Done

### Architecture & planning
- [x] Deep interview, locked decisions captured in [`architecture/00-overview.md`](./architecture/00-overview.md) (10 ADRs, pre-mortem, test plan)
- [x] Frontend plan ([`01`](./architecture/01-frontend-plan.md))
- [x] Data model ([`02`](./architecture/02-data-model.md))
- [x] API surface ([`03`](./architecture/03-api-surface.md))
- [x] Infra plan ([`04`](./architecture/04-infra-railway.md))
- [x] Security & privacy ([`05`](./architecture/05-security-privacy.md))
- [x] Observability ([`06`](./architecture/06-observability.md))
- [x] Data pipeline ([`07`](./architecture/07-data-pipeline.md))
- [x] Development roadmap ([`08`](./architecture/08-development-roadmap.md))
- [x] Wireframes (mid-fi grayscale) in [`wireframes/`](./wireframes/)
- [x] Final-screens design source in [`final-screens/`](./final-screens/)

### Frontend (Week 1 — `08` task list)
- [x] Next.js 16 + React 19 + Tailwind v4 + Motion 12 + Zustand + MSW bootstrap
- [x] RTL layout, Hebrew copy
- [x] All 21 screens via the `fin/` design system (`web/src/components/fin/`)
- [x] Chat sequence with length-aware typing and stick-to-bottom scrolling
- [x] Share inline + bottom-sheet
- [x] 9 error states via shared template
- [x] Zustand store for scan session state
- [x] MSW handlers + fixtures (`web/src/mocks/`)
- [x] 22 Vitest specs passing; lint clean; production build green

### Deploy (early Week 2 slice from `08`)
- [x] Railway project created (`meital-prices-buster`)
- [x] `web` service running on `production` environment
- [x] Public URL live at `meital.up.railway.app` (renamed from `web-production-a3b3d.up.railway.app` on 2026-06-05)
- [x] HTTPS via Railway (Let's Encrypt)
- [x] **GitHub auto-deploy on `main` wired** (2026-06-05) — branch `main`, root directory `/web`, Railpack builder; old manual `railway up` flow is now fallback only
- [x] Region moved to Railway EU West (`europe-west4-drams3a`) for closer proximity to Israeli users

---

## Open — Infrastructure

> Most of these are in [`04-infra-railway.md`](./architecture/04-infra-railway.md) but worth tracking explicitly here since they unblock everything backend.

- [ ] Provision `db` service (Postgres v16) when week-3 work starts
- [ ] Provision `analytics` service (Umami container) after `db` is up
- [ ] Custom domain (client-provided) — buffer week
- [ ] Set Anthropic + Zhipu spend caps in provider consoles
- [ ] Wire Railway `healthcheckPath` to `/api/health` after the route includes the planned DB check
- [ ] Replace `NEXT_PUBLIC_ENABLE_MOCKS=true` with `false` once backend lands

---

## Open — Week 2 (OCR & LLM Integration)

> Roadmap source: [`08-development-roadmap.md`](./architecture/08-development-roadmap.md#week-2-ocr--llm-integration-apr-10-16)

- [ ] GLM Hebrew OCR benchmark (10 receipts, 3 chains) → lock variant
- [ ] Decide privacy posture for OCR (China-routed Zhipu vs. Gemini fallback)
- [ ] `POST /api/scan` — file validation, EXIF strip, OCR call, response parsing
- [ ] Claude Haiku Meital persona prompt + response formatting
- [ ] `POST /api/chat-step` — pagination, Claude call per page
- [ ] Insight bank matching (barcode → category fallback)
- [ ] `POST /api/share` — Satori PNG (1080×1350), Heebo font bundling
- [ ] Swap MSW off (`NEXT_PUBLIC_ENABLE_MOCKS=false`) and test end-to-end
- [ ] Sentry project + DSN + source map upload
- [ ] Umami service deployed, dashboard accessible, pageview event firing
- [ ] pino logging with redaction rules
- [ ] HEIC support validated on Railway Railpack (sharp + libheif)

---

## Open — Week 3 (Backend, DB, Scrape)

> Roadmap source: [`08-development-roadmap.md`](./architecture/08-development-roadmap.md#week-3-backend-db-scrape-apr-17-23)

- [ ] Run database migrations on Railway Postgres; enable `pg_trgm`
- [ ] Write `scripts/import-prices.ts`
- [ ] Run import for top 6 chains (~8M rows expected)
- [ ] Tune `pg_trgm` similarity threshold on real OCR output (<5% false-positive rate)
- [ ] Load insight bank (client CSV or ~50 placeholders)
- [ ] In-memory rate-limit middleware (token bucket per IP)
- [ ] Security review (EXIF strip, file validation, headers, Sentry scrubbing)
- [ ] Israeli Privacy Law compliance review
- [ ] Smoke test on staging

---

## Open — Buffer week (Integration, Testing, Deploy)

> Roadmap source: [`08-development-roadmap.md`](./architecture/08-development-roadmap.md#buffer-week-integration-testing-deploy-apr-24-30)

- [ ] Playwright E2E (happy + error paths)
- [ ] Client UAT round
- [ ] Bug-fix pass
- [ ] Lighthouse mobile ≥ 85
- [ ] Custom domain + HTTPS
- [ ] Production smoke test
- [ ] Spend caps confirmed
- [ ] Handoff documentation
- [ ] CSP report-only
- [ ] Client sign-off

---

## Deferred (Phase 2+)

- [ ] Persistent rate limiting (Redis) — only if abuse observed
- [ ] WhatsApp bot
- [ ] Activism features
- [ ] Receipt history / anonymous localStorage sessions
- [ ] Embeddings / pgvector (only if `pg_trgm` proves insufficient)

---

## Maintenance protocol

1. When you finish a slice of work: tick its boxes here AND update the related architecture doc if reality diverged from the plan.
2. When plans change: edit the relevant `architecture/*.md` first, then mirror in this file.
3. When infra state changes (new service, new env var, new domain): update [`04-infra-railway.md`](./architecture/04-infra-railway.md#current-deployment-state-live) — its "Current Deployment State" table is the canonical inventory.
4. Bump "Last updated" at the top of this file every time.
