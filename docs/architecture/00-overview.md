# Meital 2.0 — Architecture Overview

**Version:** 2.0 backend replan
**Date:** 2026-06-05
**Status:** Active

---

## Purpose

This is the active architecture entry point for Meital 2.0.

The frontend prototype and Railway deployment approach remain intact. The backend data, import, and product matching plan was revised on 2026-06-05 after reviewing OpenIsraeliSupermarkets, the local Raz reference project, and the product-matching risk around Hebrew product names and chain-specific source data.

The previous backend plan is archived at [`../archive/backend-replan-2026-06-05/`](../archive/backend-replan-2026-06-05/). Use archived files only for historical context.

## Scope

Meital is a mobile-first Hebrew web app that:

1. Accepts a supermarket receipt image.
2. Runs OCR to extract receipt lines.
3. Matches extracted products to a trusted product identity layer.
4. Compares paid prices against public Israeli supermarket price data.
5. Presents results through the existing chat/share frontend.

## MVP Proof Scope

The first backend milestone is a constrained proof-of-concept MVP, not a broad scrape.

MVP proof means:

1. import public price data for exactly 2 selected chains;
2. limit the first live proof to selected stores and a known product set;
3. seed a small canonical product truth set before expanding coverage;
4. prove receipt OCR -> deterministic matching -> queryable canonical truth -> chat/share output end to end in staging;
5. accept missed matches, but target zero false positive product matches on the MVP gold/demo set.

Top-3, top-6, and broader chain coverage are expansion phases after this proof is working and trusted.

## Stable Decisions

These remain unchanged:

- Frontend implementation and UX plan: [`01-frontend-plan.md`](./01-frontend-plan.md)
- Railway deployment plan: [`04-infra-railway.md`](./04-infra-railway.md)
- Single Next.js full-stack app for runtime APIs.
- Railway Postgres as the backend database.
- Receipt images are never persisted.
- MSW/frontend fixture strategy remains valid until real backend endpoints land.

## Backend Replan Summary

The old backend model treated `products.item_code` as a globally unique product identity. That is unsafe for v1 because Israeli supermarket data includes:

- global EAN-13 barcodes,
- private-label chain-specific codes,
- weighted/internal codes,
- chain-specific product names,
- Hebrew spelling/order/unit variants,
- OCR-degraded receipt text.

The active backend plan uses four distinct identity layers:

- `source_products`: raw product records from each chain/source.
- `canonical_products`: trusted comparable products.
- `product_aliases`: accepted mappings from source/receipt aliases to canonical products.
- `store_prices`: price rows tied to source products, with a nullable canonical product link after matching.

Runtime matching must be deterministic and conservative. It can use OCR/LLM output as extracted text, but it must not let an LLM decide product identity or financial truth.

## Companion Documents

| # | Document | Status | Covers |
|---|----------|--------|--------|
| 01 | [Frontend Plan](./01-frontend-plan.md) | Stable | Existing Next.js UI, RTL, components, mocks |
| 02 | [Data Model](./02-data-model.md) | Replanned | Canonical/source/alias schema, indexes, query patterns |
| 03 | [API Surface](./03-api-surface.md) | Replanned | Runtime endpoint contracts and matching semantics |
| 04 | [Infrastructure — Railway](./04-infra-railway.md) | Stable | Railway services, deployment, env vars, cost monitoring |
| 05 | [Security & Privacy](./05-security-privacy.md) | Updated | Image lifecycle, retention, logs, provider privacy |
| 06 | [Observability](./06-observability.md) | Updated | Product analytics, errors, import/match metrics |
| 07 | [Data Pipeline](./07-data-pipeline.md) | Replanned | Kaggle/OpenIsraeli ingestion, staging, normalization, matching |
| 08 | [Development Roadmap](./08-development-roadmap.md) | Updated | Backend implementation sequence and gates |

Master progress tracker: [`../STATUS.md`](../STATUS.md)

## Architectural Principles

1. **Preserve working surfaces.** Keep the shipped frontend prototype and Railway deployment plan stable unless backend integration exposes a real contract issue.
2. **Separate source truth from canonical truth.** Raw chain rows are not canonical products.
3. **Prefer missing matches over false matches.** Unmatched products are acceptable; fake fair prices are not.
4. **Keep runtime deterministic.** Product identity and price math come from explainable database logic.
5. **Use external projects as ingestion leverage.** OpenIsraeliSupermarkets helps us collect/parse data; it does not provide a production matching authority.
6. **Privacy by architecture.** Receipt images never persist; OCR text and unmatched logs are minimized.

## ADRs

### ADR-1: Railway-Only Hosting

**Decision:** Keep Railway as the single hosting platform for the Next.js app, Postgres, and Umami.

**Drivers:** Existing deployment is live, operational simplicity is important, and backend replan does not require new hosting.

**Alternatives considered:** Vercel + Neon, Fly.io, VPS.

**Why chosen:** This part of the plan is already solid and does not cause the matching risk.

**Consequences:** Railway remains the main operational dependency.

**Follow-ups:** Re-evaluate only if DB size/cost or scraping-network constraints require it.

### ADR-2: Single Next.js Runtime Service

**Decision:** Keep one Next.js full-stack service for frontend and runtime API routes.

**Drivers:** Small runtime API surface, shared TypeScript contracts, simple deployment.

**Alternatives considered:** Separate Express/Fastify service, Python runtime API, microservices.

**Why chosen:** Ingestion/matching can happen offline or via scripts; runtime scan APIs do not need a separate service for v1.

**Consequences:** Heavy import/matching jobs should not run inside user-facing request paths.

**Follow-ups:** If live scheduled ingestion becomes v2 scope, consider a separate ETL worker.

### ADR-3: Canonical Product Identity With Source Products And Aliases

**Decision:** Replace the old single `products` identity model with `source_products`, `canonical_products`, `product_aliases`, and updated `store_prices`.

**Drivers:**

- `products.item_code UNIQUE` is not reliable across private-label, weighted, chain-specific, and OCR cases.
- Backend implementation has not started, so correcting the schema now is low-cost.
- False product matches corrupt the user-facing fair-price claim.

**Alternatives considered:**

- Keep the single `products` table: rejected because it treats source codes as universal identity.
- Use embeddings/pgvector for v1: rejected because embeddings do not remove the need for source/canonical separation.
- Use Hungarian as primary matcher: rejected because product identity is many-to-one over time; Hungarian is only valid as a bounded offline helper.

**Why chosen:** This fixes the core correctness risk while preserving the app and deployment architecture.

**Consequences:** More tables and ETL phases, plus a gold set and review workflow before high-confidence launch.

**Follow-ups:** Implement schema, normalizer, offline matcher, runtime lookup, and match-quality metrics before production backend.

### ADR-4: OpenIsraeli/Kaggle For Ingestion, Not Matching

**Decision:** Use OpenIsraeliSupermarkets scraper/parser and/or their Kaggle output for data ingestion, but build Meital's own canonical matching layer.

**Drivers:** Their scraper/parser coverage is useful; their matching repositories are empty or archived/minimal.

**Alternatives considered:** Scrape every chain from scratch; wait for `product-matching-service`.

**Why chosen:** Reusing ingestion tooling saves time without outsourcing product identity correctness.

**Consequences:** Import scripts become adapters around Kaggle/OpenIsraeli outputs rather than full parser implementations.

**Follow-ups:** Verify Kaggle freshness and portal access for top chains during implementation.

### ADR-5: Conservative Deterministic Matching

**Decision:** Use barcode/alias exact matching first, `pg_trgm` for candidate generation, hard gates for size/unit/brand/category, and offline scoring/review for canonicalization.

**Drivers:** The product explicitly prefers false negatives over false positives.

**Alternatives considered:** LLM product matching, loose fuzzy threshold, global Hungarian assignment.

**Why chosen:** Deterministic matching is explainable, testable, and safer for financial claims.

**Consequences:** Coverage may start lower, but trust is higher.

**Follow-ups:** Build a 100-200 item gold set and tune auto-accept thresholds against false positives first.

### ADR-6: No Embeddings In V1

**Decision:** Do not use embeddings/pgvector in v1.

**Drivers:** The main problem is product identity governance, not semantic search alone.

**Alternatives considered:** OpenAI/local embeddings with pgvector.

**Why chosen:** Embeddings add pipeline complexity and can still false-match product variants if not gated by source/canonical data.

**Consequences:** Some OCR-degraded names remain unmatched.

**Follow-ups:** Revisit embeddings only if deterministic alias/trigram matching has unacceptable false-negative rates after gold-set tuning.

## System Context

```text
Mobile user
  -> Next.js app on Railway
    -> OCR provider for extraction
    -> Postgres for product identity, prices, sessions, analytics backup
    -> Anthropic/LLM provider for wording, not financial truth
  -> Umami for product analytics
  -> Sentry/Railway logs for developer diagnostics

Offline/backend data path
  -> Kaggle/OpenIsraeli scraper/parser output
  -> staging tables
  -> source products/prices
  -> canonical products + aliases
  -> runtime lookup tables
```

## Deliberate Pre-Mortem

1. **False canonical matches contaminate fair-price output.**
   Mitigation: hard gates, strict thresholds, review queue, dummy unmatched path, false-positive target <= 1-2%.

2. **Stale docs reintroduce old assumptions.**
   Mitigation: archived old docs are reference-only; active backend docs all point to source/canonical/alias model.

3. **Ingestion freshness/access blocks implementation.**
   Mitigation: Kaggle-first import, OpenIsraeli fallback, freshness checks, per-chain status, and portal-access validation.

## Open Questions

- Which exact 2 chains, store subset, and demo receipt/product set should the MVP proof use first?
- What is the client insight bank format and delivery date?
- Does live portal scraping require an Israeli network path, or is Kaggle enough for v1?
- Which OCR provider/privacy posture is accepted after the Hebrew receipt benchmark?

## Acceptance Signal

The backend plan is ready for implementation when:

- active docs no longer require the old `products.item_code UNIQUE` model,
- archive docs are clearly reference-only,
- schema and pipeline docs specify source/canonical/alias flows,
- API docs preserve frontend expectations while adding deterministic match semantics,
- the constrained 2-chain MVP proof is documented before broader import work,
- roadmap/status list the new backend work in implementation order,
- frontend and Railway deployment docs remain intact.
