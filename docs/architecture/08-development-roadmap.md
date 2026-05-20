# 08 — Development Roadmap

**Parent:** [00-overview.md](./00-overview.md)

---

## Timeline Overview

| Week | Dates | Focus | Key Deliverable |
|------|-------|-------|----------------|
| 1 | Apr 3-9 | Frontend UI | Clickable mobile prototype (all 16 screens, MSW mocks) |
| 2 | Apr 10-16 | OCR & LLM Integration | Real receipt -> chat -> PNG round-trip (single chain) |
| 3 | Apr 17-23 | Backend, DB, Scrape | End-to-end with real data on Railway staging |
| Buffer | Apr 24-30 | Integration, Testing, Deploy | Client signs off; live on production |

---

## Week 1: Frontend UI (Apr 3-9)

### Objective

Build all 16 wireframe screens as a clickable mobile prototype, running against MSW mock data. Get client feedback on 2 design iterations.

### Tasks

| # | Task | Est. | Acceptance |
|---|------|------|------------|
| 1.1 | Bootstrap Next.js 15 project: App Router, TypeScript, Tailwind, `dir="rtl"`, Heebo font | 2h | `npm run dev` serves landing page in Hebrew RTL |
| 1.2 | Set up design tokens (grayscale palette from wireframes) | 1h | Tokens match wireframe colors, fonts, radii |
| 1.3 | Build shared components: `ChatHeader`, `MessageRow`, `ChatScrollPad`, `ChatInputBar`, `ErrorScreen` | 4h | Components render correctly with mock data |
| 1.4 | Build Entry screens: Landing, Upload picker, Preview, OCR processing animation | 4h | 4 screens navigable, file input triggers camera on mobile |
| 1.5 | Build Chat screens: Intro+Summary, Progressive reveal, Insight card, Chain comparison bar | 6h | Chat pagination works with mock data (page 1/6 -> 2/6 -> ...) |
| 1.6 | Build Summary + Share screens: Frayer Tax summary, Share inline, PNG placeholder, Restart | 3h | Share CTA visible, restart loops back to upload |
| 1.7 | Build all 8 Error screens | 2h | Each error code renders correct copy + recovery CTA |
| 1.8 | Set up MSW with fixture data, create all mock handlers | 4h | All API calls intercepted, all fixture scenarios work |
| 1.9 | Set up Zustand store for scan session state | 2h | State persists across route navigations |
| 1.10 | Client iteration 1: send prototype link, collect feedback | 2h | Feedback documented, issues logged |
| 1.11 | Apply client feedback, design iteration 2 | 4h | Client approves UI direction |
| 1.12 | Mobile testing (Safari iOS, Chrome Android) | 2h | All screens render correctly on real devices |

### Deliverable

Clickable mobile prototype with:
- All 16 screens navigable
- Mock data powering the full happy path
- RTL layout verified
- Client approval on UI direction

### Exit Criteria

- [ ] All 16 screens render on mobile Safari and Chrome
- [ ] RTL layout correct (verified by screenshot comparison with wireframes)
- [ ] MSW mocks serve all scenarios (happy, no products, OCR fail, rate limit)
- [ ] Chat pagination works (page counter, "show more" / "skip to summary")
- [ ] Client has reviewed and approved the prototype (2 iterations completed)
- [ ] Lighthouse mobile score >= 85 on landing page

---

## Week 2: OCR & LLM Integration (Apr 10-16)

### Objective

Wire up real OCR (GLM) and chat orchestration (Claude Haiku). Achieve a working round-trip: real receipt photo -> OCR -> price comparison (against seed data) -> chat messages -> PNG generation.

### Tasks

| # | Task | Est. | Acceptance |
|---|------|------|------------|
| 2.1 | GLM OCR: Hebrew validation benchmark (10 receipts, 3 chains) | 4h | >= 80% product-line accuracy or fallback decision made |
| 2.2 | Lock GLM variant (Flash/4V/4.5V) and privacy posture decision | 1h | Decision documented, API key provisioned |
| 2.3 | Implement `POST /api/scan`: file validation, EXIF strip, OCR call, response parsing | 6h | Upload a Shufersal receipt photo -> get structured product list |
| 2.4 | Claude Haiku chat orchestration: Meital persona prompt, response formatting | 4h | Chat messages match Meital's tone from wireframes |
| 2.5 | Implement `POST /api/chat-step`: pagination logic, Claude API call per page | 4h | Progressive reveal works: 2-3 products per page, insight cards inline |
| 2.6 | Insight bank matching logic: barcode match then category match | 2h | Products with insights show InsightCard; others show plain comparison |
| 2.7 | Implement `POST /api/share`: Satori PNG generation (1080x1350). **Sub-task:** Bundle `Heebo-Regular.woff2` and `Heebo-Bold.woff2` from `public/fonts/` and load them as `ArrayBuffer` in the share route handler for Satori server-side rendering. | 5h | PNG includes Frayer Tax summary, top outliers, "prices as of YYYY-MM-DD" footer, branding footer. Heebo font renders correctly in PNG. |
| 2.8 | Wire frontend to real API endpoints (swap MSW off) | 2h | Toggle `NEXT_PUBLIC_ENABLE_MOCKS=false`, full flow works |
| 2.9 | Test end-to-end: real receipt -> chat -> PNG with seed data (single chain) | 3h | Round-trip works against Shufersal seed data |
| 2.10 | Set up Railway project: web, db, analytics services | 2h | All 3 services running on Railway |
| 2.11 | Set up Sentry: project, DSN, source maps, breadcrumb policy | 2h | Test error captured with source-mapped stack trace |
| 2.12 | Set up Umami: Docker container, custom domain, shared link | 3h | Dashboard accessible, pageview event fires |
| 2.13 | Set up pino logging with redaction rules | 1h | Structured JSON logs in Railway, image data redacted |
| 2.14 | Validate HEIC support on Railway Nixpacks (sharp + libheif) | 1h | HEIC image decodes successfully on Railway, or client-side fallback planned |

> **Why tasks 2.10-2.13 are pulled forward from week 3:** These are infrastructure setup tasks with no dependency on real price data. Running them in week 2 (in parallel with API development) decompresses week 3 so it can focus entirely on data import, matching, and integration. Total week 2: ~40h (aggressive but parallelizable — Railway/Sentry/Umami/pino setup is independent of API work).

### Deliverable

Working end-to-end flow:
- Real receipt photo uploaded
- OCR extracts products
- Price comparison against seed data (20 products, 4 chains)
- Chat messages in Meital persona
- PNG generated and downloadable (binary response, Heebo font rendered via Satori)
- Railway infrastructure live (web, db, Umami, Sentry, pino)

### Exit Criteria

- [ ] GLM OCR Hebrew accuracy >= 80% on 10-receipt benchmark (or fallback to Gemini decided + implemented)
- [ ] Privacy posture for OCR documented
- [ ] Full round-trip works: photo -> OCR -> chat -> PNG
- [ ] Claude Haiku messages match Meital persona tone
- [ ] Insight cards render correctly for matched products
- [ ] Satori PNG is 1080x1350 with correct content, Heebo font renders correctly
- [ ] File validation rejects non-images and >10MB files
- [ ] Railway project running with web, db, and Umami services
- [ ] Sentry captures test error with source-mapped stack trace
- [ ] Umami dashboard shows pageview event
- [ ] pino logs are structured JSON with image data redacted
- [ ] HEIC support validated on Railway (or client-side fallback planned)

---

## Week 3: Backend, DB, Scrape (Apr 17-23)

### Objective

Replace seed data with real price data from top 6 chains. Deploy to Railway staging. Harden security, add observability.

### Tasks

> Tasks 3.1 (Railway setup), 3.8 (Sentry), 3.9 (Umami), and 3.10 (pino) were moved to week 2 to decompress this week. See week 2 tasks 2.10-2.13.

| # | Task | Est. | Acceptance |
|---|------|------|------------|
| 3.1 | Run database migrations on Railway Postgres | 1h | All tables created, pg_trgm extension enabled |
| 3.2 | Write import script (`scripts/import-prices.ts`) | 8h | Script downloads, parses, normalizes, upserts from Kaggle CSV |
| 3.3 | Run import for top 6 chains | 2-4h | Row counts within 5% of expected (~8M prices) |
| 3.4 | Implement pg_trgm fuzzy matching, tune threshold on real OCR output | 4h | Fuzzy match returns correct product for 10 OCR-degraded names; false-positive rate <5% on 20-product hand-graded test set |
| 3.5 | Load insight bank (from client CSV or placeholder ~50 rows) | 1h | Insights match by barcode and category |
| 3.6 | Implement in-memory rate limiting middleware | 2h | 11th request returns 429 with correct headers |
| 3.7 | Security review: EXIF stripping, file validation, security headers, Sentry scrubbing | 2h | All items in security checklist pass |
| 3.8 | Israeli Privacy Law compliance review | 1h | Data flow documented, no PII persisted, cross-border transfer documented |
| 3.9 | Deploy to Railway staging, smoke test | 2h | Full end-to-end works on staging with real data |

### Deliverable

Staging deployment on Railway with:
- Real price data from 6 chains
- Full end-to-end flow with real OCR + real DB
- Security hardening complete
- Observability (Umami, Sentry, pino) operational (set up in week 2)
- Privacy compliance documented

### Exit Criteria

- [ ] Import script completed for 6 chains (row counts verified)
- [ ] Barcode lookup < 5ms, fuzzy match < 50ms (benchmarked)
- [ ] Fuzzy matching false-positive rate <5% on 20-product hand-graded test set
- [ ] Rate limiting works (429 on burst, headers present)
- [ ] Security headers present on all responses
- [ ] EXIF stripping verified with `exiftool`
- [ ] Full end-to-end scan works on staging with real data

---

## Buffer Week: Integration, Testing, Deploy (Apr 24-30)

### Objective

Integration testing, client UAT, bug fixes, production deployment. This week absorbs schedule risk from weeks 1-3.

### Tasks

| # | Task | Est. | Acceptance |
|---|------|------|------------|
| 4.1 | Write E2E tests (Playwright): happy path, error paths | 4h | Playwright suite passes on staging |
| 4.2 | Client UAT: send staging URL, collect feedback | 4h | Client tests with real receipts, feedback documented |
| 4.3 | Fix bugs from UAT | 4-8h | All critical bugs fixed |
| 4.4 | Performance optimization: Lighthouse audit, image optimization | 2h | Lighthouse mobile >= 85 |
| 4.5 | Custom domain setup (if client provides domain) | 1h | HTTPS live on custom domain |
| 4.6 | Production deploy | 1h | Production environment live on Railway |
| 4.7 | Smoke test on production | 1h | Full scan works on production |
| 4.8 | Configure provider spend caps (Anthropic, Zhipu) | 0.5h | Hard monthly limits set in provider consoles |
| 4.9 | Handoff documentation: README, env vars, deploy process | 2h | Client/future maintainer can understand the setup |
| 4.10 | Define and deploy Content Security Policy (CSP) | 2h | CSP deployed in report-only mode; no violations on happy path. See `05-security-privacy.md` CSP section. |
| 4.11 | Client sign-off | — | Client confirms delivery, final payment triggered |

### Deliverable

Production deployment:
- Live on custom domain with HTTPS
- All tests passing
- Client has signed off
- Handoff documentation complete

### Exit Criteria

- [ ] Production is live and accessible
- [ ] E2E tests pass (Playwright happy path + 3 error paths)
- [ ] Client has tested with at least 3 real receipts on production
- [ ] Lighthouse mobile score >= 85
- [ ] Spend caps configured on all provider consoles
- [ ] Client signs off on delivery

---

## Risk Register

### Risk 1: GLM Hebrew OCR quality insufficient

- **Probability:** Medium
- **Impact:** High (blocks week 2)
- **Trigger:** <80% accuracy on 10-receipt benchmark
- **Contingency:** Switch to Gemini 2.5 Flash (pre-researched fallback). Estimated cost: 1 day of week 2.
- **Budget impact:** Gemini is slightly more expensive per call but within budget.
- **Schedule impact:** 1 day absorbed by buffer week if switch happens late in week 2.

### Risk 2: Client delays branding/insight bank delivery

- **Probability:** High (creative directors are busy)
- **Impact:** Medium (blocks final UI polish and insight matching)
- **Trigger:** Branding assets or insight CSV not delivered by end of week 2
- **Contingency:**
  - UI ships in wireframe-grayscale (design tokens are swappable)
  - Insight bank uses 10 placeholder entries for development/testing
  - Client can deliver assets during buffer week; color/font swap is <2h
- **Schedule impact:** None if contingency activates. Only cosmetic polish is delayed.

### Risk 3: Price import takes longer than expected

- **Probability:** Low-Medium
- **Impact:** Medium (delays week 3)
- **Trigger:** Import script bugs, encoding issues across chains, Kaggle data quality problems
- **Contingency:**
  - Start with Shufersal only (most familiar from legacy project). ~2M records, ~1h import.
  - Add remaining 5 chains incrementally.
  - If full import fails, ship with top 3 chains (Shufersal, Rami Levy, Victory) — covers ~60% of market.
- **Schedule impact:** 0.5-1 day. Absorbed by buffer week.

---

## Dependencies & Blockers

| Dependency | Owner | Needed By | Status |
|-----------|-------|-----------|--------|
| Client branding assets (logo, colors, fonts) | Client | End of week 2 (for final UI) | Pending |
| Client insight bank CSV (~50 rows) | Client | End of week 2 (for insight matching) | Pending |
| Zhipu API key | Ohad | Start of week 2 | Pending |
| Anthropic API key | Ohad | Start of week 2 | Available |
| Railway project setup | Ohad | Start of week 2 | Pending |
| Custom domain | Client | Buffer week | Pending |
| Client availability for 2 UI review sessions | Client | Week 1 | Pending |
| Client availability for UAT | Client | Buffer week | Pending |

---

## Payment Milestones

| Milestone | Amount | Trigger | Expected Date |
|-----------|--------|---------|---------------|
| Phase 0: Spec + Architecture | ~11,333 NIS | This document approved | Apr 2 |
| Week 1: UI Delivery | ~11,333 NIS | Client approves mobile prototype | Apr 9 |
| Final Delivery | ~11,334 NIS | Production live, client signs off | Apr 30 |

---

## Weekly Cadence

- **Monday AM:** Weekly planning, review priorities
- **Wednesday:** Mid-week check-in (async, send client a progress screenshot)
- **Friday PM:** Weekly wrap-up, update roadmap, document blockers
- **Client reviews:** End of week 1 (UI), end of buffer week (UAT)
