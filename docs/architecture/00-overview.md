# Meital 2.0 — Architecture Overview

**Version:** 1.0
**Date:** 2026-05-06
**Author:** Ohad Stoller
**Status:** Draft (pending Architect + Critic review)

---

## Purpose

This document is the entry point for the Meital 2.0 architecture. It defines the principles governing technical decisions, records all locked architectural decisions as ADRs, and cross-links to the eight companion documents that detail each subsystem.

## Scope

Meital 2.0 is a mobile-first Hebrew web application that analyzes supermarket receipt photos via AI-powered OCR, compares prices across 32 Israeli chains, and delivers results through a chat interface with a cynical persona ("Meital"). The primary CTA is a shareable PNG infographic for WhatsApp distribution.

## Audience

- The executor agent(s) implementing this plan
- Ohad (developer/owner) for reference during development
- The client (creative director) for high-level understanding
- Future maintainers

## Companion Documents

> **Tracking what's done vs. open:** [`../STATUS.md`](../STATUS.md) is the master TODO. Update it whenever a slice ships or plans change.

| # | Document | Covers |
|---|----------|--------|
| 01 | [Frontend Plan](./01-frontend-plan.md) | Next.js 15 app structure, RTL, components, mocking strategy |
| 02 | [Data Model](./02-data-model.md) | Postgres schema, fuzzy matching trade-offs, migrations |
| 03 | [API Surface](./03-api-surface.md) | Endpoint contracts, error envelope, rate-limit headers |
| 04 | [Infrastructure — Railway](./04-infra-railway.md) | Deploy plan, services, env vars, cost monitoring |
| 05 | [Security & Privacy](./05-security-privacy.md) | File validation, rate limiting, threat model, Israeli Privacy Law |
| 06 | [Observability](./06-observability.md) | Umami, Sentry, pino logging, debug runbook |
| 07 | [Data Pipeline](./07-data-pipeline.md) | Price scrape, normalization, insight bank, seed data |
| 08 | [Development Roadmap](./08-development-roadmap.md) | Week-by-week plan, acceptance gates, risk register |

---

## Development Conventions & External Inputs

These are tooling/process inputs that govern *how* the plan is implemented. They are not architectural decisions but they shape the work meaningfully — record here so they're discoverable from the entry point.

**Skills** (oh-my-claudecode / Claude Code skills, normative during implementation — full table in [`01-frontend-plan.md`](./01-frontend-plan.md#development-conventions--skills)):

- `frontend-dev-guidelines` — modern React/TS patterns
- `frontend-design` — distinctive, polished UI
- `react-motion-animations` — production animations via Motion (Framer Motion)
- `error-handling-patterns` — error envelopes, propagation, graceful degradation (cross-cutting frontend + backend)
- `javascript-testing-patterns` — Vitest + Testing Library + MSW

**Design System** — to be produced via [Claude Design](https://claude.ai/design): a high-fi design system and full-screen mockups built on top of the existing wireframes at [`docs/wireframes/`](../wireframes/). Bundle will land at `docs/design-system/` (path TBD on delivery). The Tailwind tokens in `01-frontend-plan.md` are placeholder grayscale until that bundle arrives. See "Design System Source — Claude Design" in [`01-frontend-plan.md`](./01-frontend-plan.md#design-system-source--claude-design) for the swap pipeline and acceptance signal.

---

## Architectural Principles

1. **Single-service simplicity.** One Next.js full-stack service on Railway. No microservices, no split frontend/backend, no edge functions. Complexity is the enemy of a 4-week timeline.

2. **Privacy by architecture.** Receipt images are never persisted — held in memory only, EXIF-stripped before OCR, discarded after response. This is not a policy bolted on; it is a structural constraint of the data flow.

3. **Frontend-first, mocks-second.** The UI is built first (week 1) against MSW fixtures. Backend integration happens in week 3. This de-risks the client approval cycle from the technical integration cycle.

4. **Cost-optimized multi-model.** Each AI call uses the cheapest model that meets quality requirements: GLM for OCR (vision), Claude Haiku for persona formatting. Per-receipt cost target: < 0.05 NIS.

5. **Minimal viable observability.** Umami for product analytics (client-facing), Sentry for error tracking (developer-facing), pino for structured logs. No APM, no distributed tracing — unnecessary at this scale.

---

## Architecture Decision Records

### ADR-1: Railway-only hosting

- **Decision:** Host the entire stack (Next.js app + Postgres + Umami) on Railway. No Vercel, no Neon, no split hosting.
- **Drivers:** (1) Single-vendor operational simplicity for a solo developer on a 4-week timeline. (2) Postgres co-located with app for low-latency queries. (3) Custom domain + automatic HTTPS out of the box.
- **Alternatives considered:**
  - *Vercel + Neon:* Better Next.js DX, free tier generous, but Neon cold starts add latency to DB queries; Umami/analytics self-hosting not possible on Vercel.
  - *Fly.io:* Docker-native, global edge, but more DevOps overhead (Dockerfile tuning, volume management) than Railway's buildpack approach.
  - *Self-hosted VPS (Hetzner):* Cheapest long-term, but requires manual HTTPS, DB backups, process management — unacceptable time cost.
- **Why chosen:** Railway offers the best ratio of simplicity-to-capability for a solo developer shipping in 4 weeks. One dashboard, one vendor, one billing surface.
- **Consequences:** Locked to Railway's pricing and feature set. If Railway has an outage, the entire stack is down. Acceptable for a v1 product without SLA commitments.
- **Follow-ups:** Re-evaluate if monthly costs exceed $50 or if multi-region becomes needed (Phase 2+).

### ADR-2: Single Next.js full-stack service

- **Decision:** Use Next.js 15 App Router as both the frontend framework and the API backend (via Route Handlers).
- **Drivers:** (1) Single codebase, single deploy artifact. (2) SSR for SEO on the landing page. (3) TypeScript shared types between frontend and API.
- **Alternatives considered:**
  - *Separate Express/Fastify backend:* More flexibility for API design, but doubles the deploy complexity and breaks type sharing without a shared package.
  - *tRPC:* End-to-end type safety, but adds a learning-curve dependency and is overkill for 4 endpoints.
- **Why chosen:** Minimizes moving parts. The API surface is small (4 endpoints). Route Handlers are sufficient.
- **Consequences:** API routes run inside the Next.js process. Heavy OCR processing blocks the event loop briefly — acceptable at expected throughput (<100 concurrent users).
- **Follow-ups:** If throughput becomes a concern, offload OCR to a background job queue (BullMQ + Redis).

### ADR-3: GLM OCR (Zhipu AI) for receipt reading

- **Decision:** Use GLM (Zhipu AI) vision model for OCR. Exact variant (GLM-4V-Flash, GLM-4V, GLM-4.5V) TBD by start of week 2.
- **Drivers:** (1) Cost-effective vision model. (2) Hebrew quality to be validated against a 10-receipt benchmark. (3) Budget constraint.
- **Alternatives considered:**
  - *Gemini 2.5 Flash:* Originally planned. Good Hebrew support, cheap. Still a viable fallback if GLM Hebrew quality is insufficient.
  - *Claude Sonnet vision:* Best quality but 10x the cost of GLM — breaks the <0.05 NIS/receipt target.
  - *Tesseract (local OCR):* Free, but Hebrew accuracy on thermal receipt paper is poor without fine-tuning.
- **Why chosen:** GLM offers the best cost/quality trade-off if Hebrew validation passes. Flash tier may be free.
- **Consequences:** Data routed through Zhipu (China). Privacy posture decision deferred to week 2. If Hebrew quality fails the benchmark (<80% product-line accuracy on 10 receipts), fallback to Gemini Flash.
- **Follow-ups:** (1) Run Hebrew validation benchmark. (2) Decide on privacy posture for China-routed data. (3) Lock variant.

### ADR-4: Umami self-hosted for analytics

- **Decision:** Self-host Umami on Railway for product analytics. No Google Analytics.
- **Drivers:** (1) Privacy-friendly — no cookies, no GDPR banner needed. (2) Client gets a shared dashboard link (read-only). (3) Self-hosted = no per-month SaaS fee. (4) Postgres-native — no ClickHouse dependency (Plausible CE requires ClickHouse since v2, adding operational complexity and RAM).
- **Alternatives considered:**
  - *Google Analytics:* Free, powerful, but requires cookie consent banner (Israeli privacy regulations) and is overkill for the metrics needed.
  - *Plausible CE self-hosted:* Privacy-respecting, but since v2 requires ClickHouse as a secondary data store — adds ~512MB+ RAM, a separate service, and operational complexity incompatible with a solo-developer Railway deployment.
  - *Plausible Cloud:* $9/mo, no self-hosting overhead. Viable no-ops fallback if Umami self-hosting proves troublesome.
- **Why chosen:** Umami is Postgres-native (stores analytics in the same Postgres engine we already run), supports custom events, provides a shared dashboard URL for the client, and runs as a lightweight container (~128MB RAM, ~$1-3/mo on Railway). It eliminates the ClickHouse dependency that makes Plausible CE impractical on Railway.
- **Consequences:** Self-hosting means we own uptime and upgrades. If Umami self-hosting proves operationally difficult, Plausible Cloud ($9/mo) is the no-ops fallback.
- **Follow-ups:** None anticipated for v1.

### ADR-5: Sentry free tier for error tracking

- **Decision:** Use Sentry (free tier, ~5K events/month) for error tracking and post-incident debugging.
- **Drivers:** (1) Stack traces with breadcrumbs enable debugging a user's failed scan days later. (2) Free tier is sufficient for expected traffic. (3) Source map upload for readable stack traces.
- **Alternatives considered:**
  - *No error tracking (logs only):* Railway logs have ~7-day retention and no search. Finding a specific user's error 5 days later would be impossible.
  - *BugSnag / Rollbar:* Similar to Sentry, no meaningful advantage, less ecosystem adoption.
- **Why chosen:** Sentry is the industry standard, free tier covers our needs, and breadcrumbs are essential for debugging ephemeral receipt processing errors.
- **Consequences:** 5K events/month cap. If exceeded, errors are silently dropped. Rate limit Sentry client-side to avoid burning the budget on noisy errors.
- **Follow-ups:** Monitor monthly event count. Upgrade to paid tier only if consistently hitting cap.

### ADR-6: In-memory rate limiting

- **Decision:** Implement per-IP token bucket rate limiting in the Next.js process memory.
- **Drivers:** (1) Zero additional infrastructure. (2) Sufficient for v1 (defends against single-source bursts). (3) Simple to implement.
- **Alternatives considered:**
  - *Redis-backed (Upstash / Railway Redis):* Persistent across deploys, spans instances. Adds $0-5/mo and a dependency.
  - *Cloudflare rate limiting:* Requires Cloudflare proxy in front of Railway. Adds DNS complexity.
- **Why chosen:** Simplest option. The documented limitation (state lost on deploy, doesn't span instances) is acceptable for a v1 with single-instance hosting.
- **Consequences:** Rate limit state resets on every deploy. An attacker can bypass by waiting for a deploy. Acceptable risk given provider spend caps as the financial backstop.
- **Follow-ups:** If abuse is observed, add Redis-backed rate limiting (estimated 1-day effort).

### ADR-7: Receipt images never persisted

- **Decision:** Receipt images are held in-memory only. Never written to disk, database, or object storage. Never included in logs or Sentry breadcrumbs.
- **Drivers:** (1) Israeli Privacy Law (Amendment 13, 2018) — data minimization. (2) No PII leak surface. (3) Simplifies compliance — nothing to delete, nothing to breach.
- **Alternatives considered:**
  - *Store in S3/R2 for debugging:* Would enable replaying failed scans. But creates a PII storage surface requiring retention policies, encryption at rest, and access controls.
  - *Store temporarily (TTL 1h):* Compromise between debugging and privacy. Still creates a window of exposure.
- **Why chosen:** The privacy benefit far outweighs the debugging cost. Failed scans can be debugged via Sentry breadcrumbs (which contain OCR result metadata, not the image itself).
- **Consequences:** Cannot replay a specific user's receipt. Debugging relies on Sentry context + pino logs.
- **Follow-ups:** None. This is a permanent architectural constraint.

### ADR-8: Fuzzy matching — pg_trgm as default plan

- **Decision:** Use PostgreSQL `pg_trgm` extension for fuzzy product name matching, with a tunable similarity threshold (starting at ~0.3-0.5).
- **Drivers:** (1) In-database — no need to load 150K product names into Node memory. (2) Fast — GIN index enables sub-50ms queries. (3) No external service or embedding pipeline.
- **Alternatives considered:**
  - *fuzzystrmatch / Levenshtein:* In-database but character-level distance doesn't handle Hebrew OCR errors well (transpositions, missing characters).
  - *fuse.js / fuzzysort (Node-side):* Requires loading the full product list into memory (~30MB). Flexible scoring, but adds memory pressure and cold-start cost.
  - *pgvector embeddings:* Best semantic matching, but requires an embedding model, a pipeline to generate vectors, and pgvector extension. Overkill for barcode-first matching with name as fallback.
- **Why chosen:** pg_trgm is the simplest approach that works for trigram-level similarity on OCR-degraded Hebrew text. The threshold is tunable without code changes.
- **Consequences:** Requires `CREATE EXTENSION pg_trgm` on Railway Postgres (supported). GIN index on `products.item_name` adds ~15% to index size.
- **Follow-ups:** Tune threshold on real OCR output in week 3. If accuracy is insufficient, evaluate fuse.js as a fallback before considering embeddings.

### ADR-9: No authentication

- **Decision:** No user accounts, no login, no session cookies. Fully anonymous scan-and-go.
- **Drivers:** (1) Product spec explicitly excludes auth for v1. (2) Reduces implementation scope by ~1 week. (3) No PII stored = simpler privacy posture.
- **Alternatives considered:**
  - *Anonymous sessions with localStorage:* Would enable receipt history. But client has not requested this feature.
  - *OAuth (Google):* Standard approach but adds complexity, privacy policy requirements, and user friction for a single-use tool.
- **Why chosen:** The product is a single-use tool. Users scan, view, share, and leave. Auth adds friction with no product benefit.
- **Consequences:** No receipt history. No personalization. No abuse tracking per-user (rate limiting is per-IP only).
- **Follow-ups:** If receipt history is requested for Phase 2, add anonymous localStorage sessions first before considering auth.

### ADR-10: No embeddings / no pgvector

- **Decision:** Do not use text embeddings or pgvector for product matching. Use barcode (primary) + pg_trgm (fallback) instead.
- **Drivers:** (1) Barcode matching is exact and handles 80%+ of products. (2) pg_trgm handles the remaining OCR-degraded names without an embedding pipeline. (3) Embeddings require a model, a generation pipeline, and 150K vectors stored — disproportionate complexity.
- **Alternatives considered:**
  - *pgvector + OpenAI embeddings:* Best semantic matching for misspelled/truncated product names. But requires embedding generation for 150K products (~$5-10 one-time, plus pipeline code).
  - *pgvector + local model (sentence-transformers):* Free embeddings but requires Python runtime or ONNX in Node. Adds operational complexity.
- **Why chosen:** The simpler approach (barcode + trigram) is expected to achieve sufficient accuracy for v1. The cost/complexity of embeddings is not justified until pg_trgm is proven inadequate.
- **Consequences:** Some OCR-degraded product names may not match. These are flagged as "unrecognized" in the chat UI (a designed error state).
- **Follow-ups:** If unrecognized product rate exceeds 20% on real receipts, revisit embeddings for Phase 2.

---

## Pre-mortem: Top 3 Failure Scenarios

### Scenario 1: GLM Hebrew OCR is unusable

- **Probability:** Medium
- **Impact:** High (blocks the entire product flow)
- **Trigger:** Hebrew receipt text accuracy falls below 80% on the 10-receipt benchmark (blurry thermal paper, mixed Hebrew/English product names, truncated lines).
- **Mitigation:**
  1. Run the benchmark early in week 2 (day 1-2), before writing any OCR integration code.
  2. Have Gemini 2.5 Flash as a pre-researched fallback — the API shape is similar, and the prompt can be reused.
  3. If both GLM and Gemini fail, evaluate Claude Sonnet vision as a last resort (higher cost, but guaranteed quality). Adjust the per-receipt cost budget accordingly and inform the client.
- **Residual risk:** Switching OCR provider mid-week-2 costs ~1 day. The buffer week absorbs this.

### Scenario 2: Price scrape exceeds Railway DB limits or takes too long

- **Probability:** Low-Medium
- **Impact:** Medium (delays week 3 backend integration)
- **Trigger:** The full dataset (32 chains, 13.4M price records, ~2.7 GB) exceeds Railway Postgres storage limits on the chosen plan, or the import script takes >8 hours to complete.
- **Mitigation:**
  1. Start with top 6 chains only (Shufersal, Rami Levy, Victory, Osher Ad, Yochananof, Tiv Taam) — covers ~80% of market. This reduces DB size to ~1.5 GB.
  2. Railway Pro plan supports up to 50 GB storage. Upgrade plan if needed (~$20/mo).
  3. Optimize import script: batch inserts (1000 rows/batch), use `COPY` command for bulk loading, disable indexes during import and rebuild after.
- **Residual risk:** Reduced chain coverage is acceptable for v1. Users scanning receipts from smaller chains see "chain not supported" — a graceful degradation.

### Scenario 3: Frontend mocks diverge from real API contract

- **Probability:** Medium
- **Impact:** Medium (integration bugs in week 3, eating into buffer)
- **Trigger:** MSW fixtures define response shapes that the real API endpoints don't match — field names differ, nested structure changes, edge cases not covered.
- **Mitigation:**
  1. Define TypeScript interfaces for all API contracts in a shared `src/types/api.ts` file. Both MSW fixtures and Route Handlers import from the same types.
  2. Write a small contract test suite (week 2): each MSW fixture is validated against the TypeScript interface at test time.
  3. During week 3 integration, run the existing frontend tests against real endpoints (swap MSW off via env var) to catch shape mismatches immediately.
- **Residual risk:** Some edge cases (empty arrays, null fields, Unicode quirks) may slip through. The buffer week provides time for integration bug fixes.

---

## Expanded Test Plan

| Area | Unit Tests | Integration Tests | E2E Tests | Observability |
|------|-----------|-------------------|-----------|---------------|
| **Frontend** | Component rendering (React Testing Library), RTL layout assertions, state management logic | MSW-backed API integration tests per screen, contract validation (fixture shapes match TypeScript interfaces) | Playwright mobile viewport: full happy path (upload mock image -> chat -> share), all 8 error screens reachable | Umami custom event firing verified in test env |
| **OCR Pipeline** | Prompt template rendering, response parsing/normalization, confidence threshold logic | Real GLM API call with 3 test receipt images (unit cost: ~$0.01), response shape validation | Covered by frontend E2E (mock OCR in E2E; real OCR tested in integration) | Sentry breadcrumb for OCR latency + error code |
| **Fuzzy Matching** | pg_trgm similarity function with known Hebrew product names (10 cases), threshold boundary tests | Full barcode+fallback pipeline: given an OCR result, returns correct matches from seeded DB | N/A (covered by API integration) | Log slow queries (>100ms) via pino |
| **Chat Orchestration** | Claude Haiku prompt template rendering, persona tone validation (snapshot test), insight bank matching logic | Full chat-step flow: given a session with matched products, returns correctly formatted chat response | Covered by frontend E2E | Sentry breadcrumb for Claude API latency |
| **Share PNG** | Satori template renders without error, output is valid PNG buffer, dimensions are 1080x1350 | Full share flow: given a session, returns downloadable PNG | Playwright: click share CTA, verify download triggered | `share_cta_clicked` Umami event fires |
| **Scrape Import** | CSV/XML parser unit tests (from legacy project, adapted), normalization (encoding, zero-padding, continuation rows) | Import script against a test DB with fixture data (100 rows), verify row counts and index existence | N/A (one-shot script, not user-facing) | Script logs import duration, row counts, error counts |
| **Analytics Events** | Umami event helper function unit tests (correct event names, property shapes) | Verify events reach Umami instance in test env | Playwright: verify `scan_started`, `scan_completed`, `share_cta_clicked` fire during happy path | Umami dashboard shows test events |

---

## System Context Diagram

```
+------------------+       +----------------------------+       +------------------+
|   Mobile User    | ----> |   Railway: Next.js App     | ----> |  Zhipu (GLM)     |
|   (Safari/Chrome)|       |   (Frontend + API Routes)  |       |  OCR API         |
+------------------+       +----------------------------+       +------------------+
                                     |          |
                                     |          +---> +------------------+
                                     |                | Anthropic        |
                                     |                | Claude Haiku API |
                                     |                +------------------+
                                     |
                           +---------+----------+
                           |                    |
                    +------+------+    +--------+--------+
                    | Railway:    |    | Railway:        |
                    | PostgreSQL  |    | Umami           |
                    | (prices DB) |    | (analytics)     |
                    +-------------+    +-----------------+

External: Sentry (error tracking, SaaS)
```

---

## Open Operational Questions

> These are NOT blockers for execution but should be raised with the client / decided post-launch.

1. **Post-delivery operational ownership:** Who pays Railway / API costs after handoff? The spec reserves 1,000 NIS for initial costs; ongoing ownership is undefined.

2. **Viral traffic threshold:** What concurrent-user count triggers adding a queue (BullMQ + Redis)? Suggested initial threshold: >=100 concurrent uploads sustained.

3. **Private-label barcode collision:** `products.item_code` is UNIQUE; chain-specific private-label barcodes that collide across chains may need a composite key (`chain_id`, `item_code`). To validate during week 3 import.
