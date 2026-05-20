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
| Web Framework | Next.js 15 (React, TypeScript) | SEO via server-side rendering, single codebase for frontend + API |
| Styling | Tailwind CSS | Fast development, excellent RTL/Hebrew support |
| Database | PostgreSQL (Railway or Neon) | Reliable, vector search support, ~$10-19/mo for full dataset |
| Product Matching | pgvector (vector similarity search) | Fuzzy matching for OCR-extracted product names |
| Receipt OCR | Google Gemini 2.5 Flash API | Most cost-effective vision AI model for structured data extraction |
| Chat Orchestration | Claude Haiku 4.5 API (upgradable to Sonnet 4.6) | Formats responses in Meital's persona. Haiku for cost efficiency; Sonnet available if higher-quality Hebrew output is needed |
| Image Generation | @vercel/og (Satori) | Server-side React-to-PNG rendering for shareable reports |
| Hosting | Vercel | Free tier, global CDN, automatic HTTPS, zero-config deployment |
| API Protection | Rate limiting (Upstash/Vercel KV) | Prevents abuse without requiring user authentication |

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
| Vercel hosting (web app) | $0 (free tier) | Sufficient for initial traffic |
| PostgreSQL (Railway or Neon) | $10-19 | Full dataset (~2.7 GB) with indexes |
| Gemini Flash API (OCR) | ~$5-15 | ~$0.001-0.003 per receipt |
| Claude API (chat) | ~$2-30 | Haiku: ~$0.002-0.005/session; Sonnet: ~$0.01-0.03/session if upgrade needed |
| Domain name | ~$10-15/year | If custom domain needed |
| **Total estimated** | **$20-49/month** | At moderate usage (500-2000 receipts/month) |

*Costs scale with usage. Rate limiting is implemented as a safeguard against unexpected traffic spikes.*

*Note: 1,000 NIS from the project budget is reserved for initial API token usage and hosting costs post-launch.*

### 4.4 Data Pipeline

The app uses a **static price dataset** — a one-time snapshot of publicly available pricing data:

1. Download price feeds from Israeli supermarket chains (mandated by Price Transparency Law since 2015)
2. Parse and normalize data from 32 chains into a unified database schema (barcode, product name, chain, store, city, price, promotional price)
3. Generate text embeddings for ~150,000 product names (enables fuzzy matching from OCR results)
4. Load client-provided insight bank (~50 products with editorial content)

This approach is appropriate for a POC. Live data updates (scheduled scraping) are a Phase 2 enhancement.

### 4.5 Multi-Model AI Architecture

The app uses a cost-optimized multi-model approach:

```
Receipt Image
    │
    ▼
[Gemini 2.5 Flash] ── Cheapest vision AI for OCR
    │                   Extracts: product names, prices, barcodes, store info
    ▼
[Database Queries] ── Barcode matching + vector similarity search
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
| 10 | Deployment | Live on Vercel with custom domain (if provided) |
| 11 | Source code | Full repository with documentation |

---

## 6. Open Questions (Requiring Client Decision)

These items need client input before development begins:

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
