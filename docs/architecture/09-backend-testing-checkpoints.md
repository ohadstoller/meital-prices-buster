# 09 - Backend Testing Checkpoints

**Parent:** [00-overview.md](./00-overview.md)
**Status:** Active backend MVP testing plan, 2026-06-09

---

## Purpose

This plan defines where backend testing should start before Meital is connected to the frontend without mocks.

The first meaningful backend proof is not frontend E2E. It is a backend-only source-of-truth evaluator that proves the product identity layer can resolve products conservatively and fetch the right chain/store price rows.

## Testing Ladder

| Stage | When it starts | What it proves | Must pass before |
|---|---|---|---|
| Static/schema checks | Already active | Migrations, data artifacts, and identity utilities keep their contracts | DB seed/import work |
| Source-resolution evidence check | After read-only source inspection | Selected Shufersal + Rami Levy stores/products exist in source rows with freshness and row counts | Seed/import work |
| Backend source-of-truth evaluator | After MVP source rows, canonical seeds, aliases, prices, and human-reviewed gold labels exist | Product names/barcodes resolve to the intended canonical product, near misses stay unmatched, and store prices are fetched from the right source rows | API integration |
| Direct API smoke | After evaluator passes and runtime API routes use the same matcher/truth layer | `/api/scan`, `/api/chat-step`, `/api/share`, and `/api/health` expose the proven backend behavior | Frontend mock-off staging |
| Frontend staging E2E | After direct API smoke passes | User journey works against real backend responses | Production mock-off flip |

## First Real Backend Test Point

Start the backend source-of-truth evaluator only after all of these are true:

- source-resolution evidence is collected for the locked Shufersal + Rami Levy proof stores;
- the selected 20-24 canonical seed products exist;
- selected source products and prices are imported for the proof stores;
- accepted aliases are loaded or reviewed for the proof products;
- proof-only barcode placeholders are replaced or explicitly blocked from live proof;
- the 52-case MVP gold set is human-reviewed and still includes positives, barcode positives, near-miss negatives, and ambiguous no-auto-match cases.

This evaluator should run before frontend integration and before relying on `/api/scan` as proof that matching works.

## Evaluator Assertions

For each gold-set input, verify:

- normalized Hebrew aliases such as `milk 3%` ordering variants map only when identity fields agree;
- valid global barcodes can resolve across chains only when supporting name, brand/manufacturer, quantity, unit, and pack fields agree;
- chain-private, weighted, invalid, unknown, and ambiguous codes do not create global matches;
- percent, size, unit, pack-count, brand, and category conflicts remain unmatched;
- duplicate active aliases do not resolve automatically unless source/chain/review gates leave exactly one safe canonical product;
- every matched receipt/source alias points to one canonical product;
- every canonical match can fetch the expected `source_products` and `store_prices` rows for the selected Shufersal and Rami Levy stores;
- unmatched products are counted separately and never participate in fair-price totals.

## Pass Criteria

The MVP backend truth layer is ready for direct API smoke only when:

- false positives on the 52-case MVP gold set are `0`;
- every accepted match has method, confidence, and reasons;
- every rejected near miss has an explainable blocker;
- selected-store price queries return the right chain, store, source product, canonical product, and latest price snapshot;
- stale or missing source rows produce degraded/unmatched behavior instead of guessed matches;
- coverage is reported separately from precision and is allowed to be incomplete.

## Non-Goals

This checkpoint does not require frontend E2E, OCR benchmarking, production data breadth, broad chain scraping, or auto-accepted fuzzy matches.

Frontend E2E should prove the user journey. The backend evaluator proves the product truth layer.
