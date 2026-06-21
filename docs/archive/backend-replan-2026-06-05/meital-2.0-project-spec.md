# Meital Makhsehat HaMekhirim 2.0 — Project Specification

**Version:** 1.0
**Date:** March 31, 2026
**Prepared by:** Ohad Stoller
**Client:** [Client Name]
**Project Budget:** 34,000 NIS
**Delivery Deadline:** April 30, 2026

---

## 1. Executive Summary

Meital 2.0 is a mobile-first web application that analyzes supermarket receipt photos using AI-powered OCR, compares prices across multiple Israeli supermarket chains, and delivers the results through a chat-like interface with the "Meital" persona — a cynical, humorous AI character that reveals the user's "Frayer Tax" (how much they overpaid).

The app leverages Israel's Price Transparency Law (2015) which mandates that supermarket chains publicly share their pricing data. By cross-referencing receipt data against this public pricing information, Meital provides users with concrete, data-backed savings insights.

The primary call-to-action is a branded, shareable PNG image summarizing the user's receipt analysis — designed for sharing via WhatsApp groups.

---

## 2. Product Scope — What Will Be Built

### 2.1 Core User Flow

```
Landing Page → Upload Receipt → OCR Processing → Chat with Meital → Share Summary
```

1. **Landing Page**: SEO-optimized Hebrew landing page explaining the app's value proposition. Mobile-first, responsive design.

2. **Receipt Upload**: User takes a photo of their supermarket receipt or selects one from their gallery. No login required.

3. **AI Processing**: The receipt image is analyzed using AI-powered OCR to extract product names, prices, barcodes, and store information.

4. **Chat Interface (Meital)**: Results are delivered through a chat-like interface:
   - **Summary first**: Meital opens with a high-level overview — total "Frayer Tax" amount, number of overpriced items found, and the receipt total vs. fair market value.
   - **Progressive drill-down**: User taps buttons to explore individual product comparisons. Meital reveals insights progressively, never overwhelming the user.
   - **Editorial insights**: For ~50 specific products (content list provided by client), Meital delivers curated, humorous commentary explaining *why* the user overpaid, bureaucratic barriers, monopolies, import regulations, etc.
   - **Products without insights**: Still receive price comparisons across chains, but without editorial commentary.
   - **Unrecognized products**: Clearly flagged with an explanation (e.g., "I couldn't read this item clearly" or "This product isn't in my database yet").

5. **Share**: User generates a branded PNG infographic summarizing their receipt analysis and downloads it for sharing via WhatsApp.

### 2.2 Chat Interface Behavior

| Aspect | Behavior |
|--------|----------|
| First message | Meital introduces herself, shows receipt summary (total paid, fair value, Frayer Tax) |
| Navigation | Button-driven (not free text). User taps to see more items or skip to summary |
| Pacing | 2-3 items per "page", user taps "Show me more" to continue |
| Insights | Delivered inline when a product matches the insight bank |
| Final message | Full Frayer Tax summary + CTA to generate shareable image |
| After share | Option to scan another receipt |

### 2.3 Price Comparison Logic

Each product from the receipt is compared against pricing data from multiple Israeli supermarket chains:

- **Primary matching**: Product barcode (EAN-13) — most accurate
- **Fallback matching**: AI-assisted product name matching for items without clear barcodes
- **Data sources**: Israeli Price Transparency Law public feeds from major chains (Shufersal, Rami Levy, Victory, Osher Ad, Yochananof, Carrefour Israel, Tiv Taam, and others)
- **Promotions**: Both base prices and promotional/coupon prices are considered — the effective (lowest) price is used for comparison
- **Output per product**: Price paid, cheapest available price, which chain offers it cheapest, and the savings amount

### 2.4 Insight Bank

The editorial content — Meital's humorous, cynical commentary — is **not AI-generated**. Instead:

- Client provides pre-written messages for ~50 specific products/categories
- Each message is stored with a product identifier (barcode or category)
- When the OCR matches a receipt item to an insight-tagged product, Meital delivers the client's message
- This ensures tone consistency, prevents AI hallucination, and keeps editorial control

**Required from client**: A structured list of ~50 product insights in the format:
| Field | Description |
|-------|-------------|
| Product name | Full product name (Hebrew) |
| Product barcode(s) | EAN-13 barcode(s) if known |
| Product category | e.g., "toiletries", "dairy", "imported goods" |
| Insight text | The Meital commentary (Hebrew) |
| Reason category | e.g., "Standards Institute", "import monopoly", "retail markup" |

A template spreadsheet will be provided.

### 2.5 Shareable Visual Report

- **Format**: PNG image (optimized for WhatsApp sharing)
- **Content**: Branded infographic showing receipt summary, top overpriced items, total Frayer Tax, and Meital branding
- **Generation**: Server-side rendering from an HTML/CSS template
- **Design**: Developer creates initial template layout; client provides branding assets (if exists) and approves design

---

## 3. What Is NOT Included (Phase 2+)

The following features from the original brief are **explicitly excluded** from this delivery to maintain scope, budget, and timeline:

| Feature | Reason for Exclusion | Phase |
|---------|---------------------|-------|
| WhatsApp bot integration | Requires WhatsApp Business API — significant cost and complexity | Phase 2 |
| Micro-activism: complaint letters | Requires legal review, external API integrations | Phase 2 |
| Micro-activism: petition signatures | Requires third-party petition platform integration | Phase 2 |
| User accounts / login | Not needed for POC; anonymous scan-and-go | Phase 2 |
| Receipt history | Requires user accounts | Phase 2 |
| Live price data updates | Requires scheduled scraping infrastructure | Phase 2 |
| Location-based comparison | Pending client decision (see Open Questions) | Phase 2* |

*Location-based comparison can be included in v1 if decided quickly (see Section 6).

---

## 4. Technical Architecture

### 4.1 Technology Stack

| Component | Technology | Why |
|-----------|-----------|-----|
| Web Framework | Next.js 15 (React, TypeScript) — single full-stack service on Railway | SEO via server-side rendering, single codebase, single Railway service for frontend + API routes |
| Styling | Tailwind CSS | Fast development, excellent RTL/Hebrew support |
| Database | PostgreSQL on Railway | Reliable, co-located with app, ~$5-15/mo for full dataset |
| Product Matching | Fuzzy threshold — **technique TBD** (candidates: PostgreSQL `pg_trgm`, `fuzzystrmatch`, or Node lib like `fuse.js`) | Threshold-based similarity over OCR product names; lighter than vector embeddings. Decision deferred to backend phase |
| Receipt OCR | GLM OCR (Zhipu AI) — **model variant TBD** | Cost-effective vision model. Hebrew quality, model variant, and privacy posture (China-routed) to be researched and decided in backend phase |
| Chat Orchestration | Claude Haiku 4.5 API (upgradable to Sonnet 4.6) | Formats responses in Meital's persona. Haiku for cost efficiency; Sonnet available if higher-quality Hebrew output is needed |
| Image Generation | Satori (via `@vercel/og` or direct) | Server-side React-to-PNG rendering. Runs on Node anywhere — the "vercel" prefix is just packaging |
| Hosting | Railway (single platform: Next.js app + Postgres) | One vendor, simpler ops. Custom domain + automatic HTTPS |
| Rate Limiting | In-memory, per-instance (lost on deploy) | Acceptable for v1. Limitation: defends against single-source bursts; does not survive restarts. Persistent store can be added in Phase 2 if abuse observed |
| File Validation | Magic-byte type check (JPEG/PNG/HEIC), size limit (target 10 MB), strip EXIF on upload | Required: prevents malformed uploads and removes phone GPS/device metadata before OCR |
| Bot Protection | **Optional / Phase 2 unless budget signal** (see §4.7) | Without auth, the upload endpoint is exposed. Mitigated for v1 by file validation + rate limit + provider spend caps |
| Receipt Image Lifecycle | Held in memory only, never written to disk | Most privacy-safe; nothing to leak; complies with Israeli Privacy Law (Amendment 13) by default |
| Analytics | Plausible (self-hosted on Railway) + custom events for CTA share, OCR scans, visitor counts | Privacy-friendly, simple dashboard, share-link to client |
| Error Tracking | Sentry (free tier, ~5K events/mo) | Required: lets us debug a user's failed scan days later. Captures stack traces with timestamps and breadcrumbs |
| Logging | Structured logs via `pino` to stdout → Railway logs (~7-day retention) | Enough for short-window debugging; combined with Sentry for longer-window error context |

### 4.2 Price Database

The app compares prices across **32 Israeli supermarket chains** covering ~2,300 stores and ~150,000 unique products (~13.4 million price records). Data comes from publicly mandated Price Transparency Law feeds.

**Chosen approach: Full per-store data.** We store every product's price at every individual store. This enables Meital to point to specific cheaper stores by name and city — critical for emotional impact (e.g., showing periphery/ultra-Orthodox city prices vs. center prices).

We evaluated three approaches before choosing:

| | Full per-store (chosen) | Aggregated per-chain | Hybrid |
|---|---|---|---|
| DB size | ~2.7 GB | ~450 MB | ~1.5 GB |
| DB hosting cost | $10-19/mo | $0 (free tier) | $6-19/mo |
| Points to specific stores | All stores | Only cheapest/most expensive | Top 6 chains only |
| Code complexity | Simple | Simple | Complex (two query paths) |

**Why full:** The cost difference is ~$10-19/month (~60-240 NIS/year) — negligible in this project. We get maximum product capability, simplest code (one query path), and no need to rebuild if requirements grow. Query performance is < 5ms per product lookup, < 200ms for a full receipt — the OCR call (1-2 seconds) is the actual bottleneck, not the database.

### 4.3 Cost Estimates (Monthly Operating Costs Post-Launch)

| Item | Estimated Monthly Cost | Notes |
|------|----------------------|-------|
| Railway — app service | $5-10 | Hobby/Pro tier; covers Next.js full-stack service |
| Railway — PostgreSQL | $5-15 | Full dataset (~2.7 GB) with indexes |
| GLM OCR API | ~$0-15 | Pricing depends on model variant chosen (Flash tier may be free; paid variants ~$0.001-0.005/image) — to be confirmed once Hebrew quality validated |
| Claude API (chat) | ~$2-30 | Haiku: ~$0.002-0.005/session; Sonnet: ~$0.01-0.03/session if upgrade needed |
| Plausible analytics (self-hosted on Railway) | $0-3 | Tiny container co-located with app on Railway |
| Sentry error tracking | $0 | Free tier covers ~5K events/month — sufficient for this scale |
| Domain name | ~$10-15/year | If custom domain needed |
| **Total estimated** | **$15-65/month** | At moderate usage (500-2000 receipts/month) |

*Costs scale with usage. Rate limiting is implemented as a safeguard against unexpected traffic spikes.*

*Note: 1,000 NIS from the project budget is reserved for initial API token usage and hosting costs post-launch.*

### 4.4 Data Pipeline

The app uses a **static price dataset** — a one-time snapshot of publicly available pricing data:

1. Download price feeds from Israeli supermarket chains (mandated by Price Transparency Law since 2015)
2. Parse and normalize data from 32 chains into a unified database schema (barcode, product name, chain, store, city, price, promotional price)
3. Index product names with PostgreSQL `pg_trgm` (or equivalent) for fuzzy threshold matching from OCR results — no embeddings layer
4. Load client-provided insight bank (~50 products with editorial content)

The scrape is deferred until late in development — the front-end is built first against fixtures/seed data, and the real scrape lands in week 3. Live data updates (scheduled scraping) are a Phase 2 enhancement.

> **Note on the legacy `price-analysis-trends/` folder:** A POC TS pipeline exists in this repo at `price-analysis-trends/`. It was a hasty proof-of-concept and is **not** the basis for the v2 import. We may delete it before v2 development begins; do not assume any of its code is reusable as-is.

### 4.5 Multi-Model AI Architecture

The app uses a cost-optimized multi-model approach:

```
Receipt Image
    │
    ▼
[GLM OCR (Zhipu)] ── Vision model for OCR
    │                   Extracts: product names, prices, barcodes, store info
    ▼
[Database Queries] ── Barcode matching + pg_trgm fuzzy threshold matching
    │                  Cross-chain price comparison
    │                  Insight bank matching
    ▼
[Claude Haiku 4.5] ── Formats data in Meital's persona
    │                   Wraps price comparisons + insights into chat messages
    ▼
[Chat Interface] ── Progressive reveal to user
    │
    ▼
[Server-side Rendering] ── Generates PNG summary image
```

This architecture keeps per-receipt costs under **0.05 NIS** (~$0.01), compared to the original estimate of 0.50 NIS.

---

## 5. Deliverables

> **Wireframes (mid-fi, grayscale)**: A complete set of mobile wireframes covering all 16 screens (entry, chat, summary, share, errors) plus a logic graph is checked in at [`docs/wireframes/`](./wireframes/). Open `docs/wireframes/project/Meital 2.0 Wireframes.html` for the interactive canvas, or the `-print.html` / `-deck.html` variants for paged / slide views. These are the source of truth for screen behavior, copy, and flow.

> **Architecture plan (locked 2026-05-06)**: A multi-doc architecture plan generated via the ralplan consensus workflow (Planner → Architect → Critic) lives at [`docs/architecture/`](./architecture/). Start at `00-overview.md` for principles, ADRs, pre-mortem, and the system context diagram, then follow the cross-links to the eight detail docs (frontend, data model, API surface, infra/Railway, security/privacy, observability, data pipeline, development roadmap). This plan is the source of truth for implementation decisions; this spec remains the source of truth for client-facing scope and timeline.

| # | Deliverable | Description |
|---|------------|-------------|
| 1 | Landing page | SEO-optimized Hebrew landing page with app description and CTA |
| 2 | Receipt upload | Camera/gallery photo upload with image preview |
| 3 | OCR processing | AI-powered receipt parsing with product extraction |
| 4 | Price comparison engine | Cross-chain price matching with promotion awareness |
| 5 | Chat interface | Meital persona delivering progressive price analysis |
| 6 | Insight bank integration | Client-provided editorial content matched to products |
| 7 | Frayer Tax summary | Aggregated savings calculation with visual breakdown |
| 8 | Shareable PNG report | Branded infographic generation for WhatsApp sharing |
| 9 | Price database | Normalized dataset from Israeli supermarket chains |
| 10 | Basic analytics | Visitors / scans / CTA clicks visible to client (vendor or self-rolled — see open questions) |
| 11 | Deployment | Live on Railway (app + DB + optional Redis) with custom domain (if provided) |
| 12 | Source code | Full repository with documentation |

---

## 6. Open Questions (Requiring Client Decision)

These items need client input before development begins:

### 6.0 Decisions Deferred to Backend Phase (developer-owned, no client input needed)

These were intentionally deferred during the 2026-05-06 delta interview. Frontend will be built first against mocked data; these will be locked before backend integration begins.

| # | Decision | Options | Lock by |
|---|----------|---------|---------|
| A | GLM OCR model variant | GLM-4V-Flash (free, rate-limited) · GLM-4V (paid) · GLM-4.5V (newer/pricier) | Start of week 2 (before OCR integration) |
| B | GLM Hebrew validation plan | Manual grading of N real receipts; defined accept threshold (e.g., ≥80% product-line accuracy on a 10-receipt benchmark) | Start of week 2 |
| C | OCR privacy posture | Accept China-routed (Zhipu) for receipt PII OR add Gemini Flash as fallback OR switch primary | Start of week 2 |
| D | Fuzzy threshold technique | `pg_trgm` similarity (most likely) · `fuzzystrmatch`/Levenshtein · Node lib (`fuse.js`, `fuzzysort`) | Start of week 3 (before product matching code) |
| E | Bot protection on upload endpoint | None (rely on rate limit + spend caps) · Cloudflare Turnstile (free, invisible) · hCaptcha | End of week 3, based on observed traffic / threat signals |

### 6.1 Location-Based Price Comparison
**Question**: When a user scans a receipt from a specific store (e.g., Shufersal in Ramat Gan), should Meital compare prices only with other stores in the same city, or nationwide?

| Option | Pros | Cons |
|--------|------|------|
| City-level | More actionable ("go to Rami Levy on Herzl St.") | Smaller savings potential shown |
| Nationwide | Shows bigger price gaps, more dramatic Frayer Tax | Less practical (user won't drive to another city) |

### 6.2 Branding Assets
- [ ] Logo (SVG or high-res PNG)
- [ ] Color palette (primary, secondary, accent colors)
- [ ] Brand fonts (or approval to select)
- [ ] Meital avatar/character image (if any)

### 6.3 Insight Bank Content
- [ ] Structured list of ~50 product insights (template will be provided)

### 6.4 Domain Name
- [ ] Preferred domain name?

---

## 7. Timeline

| Phase | Dates | Milestone | Deliverable |
|-------|-------|-----------|-------------|
| Phase 0 | Mar 31 – Apr 2 | Product Specification & Technical Design | This document, architecture diagrams |
| Week 1 | Apr 3 – Apr 9 | UI Development | Landing page, chat interface, receipt upload, shareable PNG template. Includes 2 iterations of client feedback on wireframes/design |
| Week 2 | Apr 10 – Apr 16 | OCR & LLM Integrations | Gemini Flash OCR pipeline, Claude Haiku chat orchestration, Meital persona, insight bank integration |
| Week 3 | Apr 17 – Apr 23 | Backend, Database & Infrastructure | PostgreSQL setup, price data import, product matching engine (barcode + vector search), API rate limiting, security hardening |
| Buffer | Apr 24 – Apr 30 | Integration, testing & deployment | End-to-end testing, bug fixes, client feedback, production deployment |
---

## 8. Payment Terms

| Milestone | Amount | Trigger |
|-----------|--------|---------|
| Product Specification & Technical Design | 1/3 of project budget (~11,333 NIS) | Upon delivery and approval of this spec document (Phase 0) |
| UI Delivery | 1/3 of project budget (~11,333 NIS) | Upon delivery of approved UI — landing page, chat interface, receipt upload, PNG template (Week 1) |
| Backend & Integrations (Final Delivery) | 1/3 of project budget (~11,334 NIS) | Upon delivery of all items in Section 5 — fully working application deployed to production |
---

*This document serves as the agreed scope of work. Changes to scope, timeline, or deliverables after project kickoff will be handled through a change request process.*
