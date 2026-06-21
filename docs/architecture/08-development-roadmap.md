# 08 — Development Roadmap

**Parent:** [00-overview.md](./00-overview.md)
**Status:** Active after backend replan, 2026-06-05

---

## Current State

The frontend prototype and Railway web deployment are already live and should remain intact.

What is solid:

- Next.js frontend flow, RTL UX, MSW fixtures.
- Railway web deployment from `/web`.
- Frontend-facing scan/chat/share concept.
- Railway as the hosting platform.

What is replanned:

- database schema,
- price ingestion,
- product matching,
- backend implementation sequence,
- matching quality gates.

## Guiding Rule

Do not disturb the frontend or deployment plan unless the new backend contract proves a real integration issue. The backend should adapt to the existing app flow with fixture-compatible responses, plus a concrete frontend compatibility migration for unmatched products and nullable backend fields.

The first backend target is a proof-of-concept MVP: 2 selected chains, selected stores/products, and an end-to-end staging flow that works with real OCR, real imported prices, and conservative canonical matching. Top-3, top-6, and broader chain coverage are expansion work after the proof is trusted.

Frontend compatibility checklist before mocks are disabled:

- update `web/src/types/api.ts` for unmatched products, nullable price/location fields, identity fields, `runtimeMatchMethod`, `matchConfidence`, `matchReasons`, `matchedCount`, and `unmatchedCount`;
- update `web/src/store/scan-session.ts` for unmatched counts and nullable fields;
- update `web/src/components/ProductCard.tsx` so unmatched products do not call `toFixed()` on null values;
- update `web/src/app/chat/page.tsx` if the backend ever changes the existing `ChatStepRequest.page` / `ChatStepResponse.isFinalPage` contract;
- update MSW fixtures, including an unmatched product fixture;
- add or update component/store tests for unmatched products;
- run frontend typecheck, tests, and production build before setting `NEXT_PUBLIC_ENABLE_MOCKS=false`.

## Phase 0 — Backend Replan

**Goal:** Replace stale backend architecture assumptions before implementation.

| Task | Acceptance |
|---|---|
| Archive old docs | Old docs copied under `docs/archive/backend-replan-2026-06-05/` with reference-only note |
| Update active architecture | `00`, `02`, `03`, `05`, `06`, `07`, `08`, and `STATUS` reflect source/canonical/alias model |
| Preserve stable docs | `01-frontend-plan.md` and `04-infra-railway.md` remain the active frontend/deploy references |
| Save ralplan artifact | `.omx/plans/` contains the backend replan implementation plan |

## Phase 1 — Schema And Local Backend Skeleton

**Goal:** Create the database foundation and MVP seed data without connecting production users to unfinished matching.

| Task | Acceptance |
|---|---|
| Add migrations | Tables from `02-data-model.md` exist locally and on staging Postgres; migration apply/reset runs are serialized; reset uses `TEST_DATABASE_URL` only |
| Enable DB extensions | `pg_trgm`, `pgcrypto`, and trigram indexes created |
| Add shared TypeScript types | `web/src/types/api.ts` reflects canonical/source/match fields and nullable unmatched price fields |
| Add normalizer utility | Hebrew product-name normalization has unit tests |
| Add barcode classifier | EAN-13, private, weighted, invalid, unknown cases tested |
| Add seed data | Small source/canonical/alias fixture for the selected 2-chain MVP supports current MSW-compatible flow |

Verification:

- migration test or local reset succeeds against `TEST_DATABASE_URL`,
- DB-backed `pnpm db:migrate` and `pnpm db:verify` pass on test/staging Postgres before seed/import/runtime DB slices depend on the schema,
- DB TLS verification is configured with system roots or `DATABASE_SSL_CA`; insecure TLS is local/private-test opt-in only,
- normalizer tests cover Hebrew examples and near misses,
- no runtime endpoint depends on the old global `products.item_code` model.
- frontend typecheck/tests/build pass after the compatibility migration.

## Phase 2 — OCR And Runtime API Integration

**Goal:** Make the existing frontend flow work against real API routes using seed/canonical data.

| Task | Acceptance |
|---|---|
| OCR benchmark | At least 10 Hebrew receipts from the selected 2-chain MVP scope; provider decision documented |
| `POST /api/scan` | Validates image, strips EXIF, parses OCR, returns typed response |
| Runtime matcher | Reads active aliases only; returns unmatched when uncertain, including duplicate active `normalized_alias` candidates that do not collapse to exactly one safe canonical product after context gates |
| `POST /api/chat-step` | Uses stored scan result; LLM formats copy only |
| `POST /api/share` | Generates PNG from matched facts only |
| MSW toggle | `NEXT_PUBLIC_ENABLE_MOCKS=false` works in staging |

Verification:

- OCR gate passes or fallback is chosen: product-line precision >=90%, product-line recall >=80%, exact price extraction >=95%, chain/store extraction good enough for the selected MVP receipts, and barcode extraction validated when barcodes appear.
- end-to-end scan works with seed data,
- unmatched products do not affect totals,
- financial summary tests prove `frayerTax` uses matched-only totals,
- expired scan sessions return `SESSION_LOST`,
- Sentry/log scrubbing verified with an intentional scan error,
- `exiftool` verifies image metadata stripping.

## Phase 3 — 2-Chain Price Import Proof

**Goal:** Load the selected 2-chain MVP price slice into the new source/prices model.

| Task | Acceptance |
|---|---|
| Select MVP chains/stores/products | 2 chains, store subset, demo receipt set, and seed canonical set documented |
| Kaggle freshness check | Import warns or fails degraded state if selected-chain source is stale |
| Staging loader | Raw rows land in `staging_price_rows` with source metadata |
| Store/source upserts | `chains`, `stores`, `source_products` populated by chain-scoped codes |
| Price loader | `store_prices` populated with `source_product_id` and snapshot ID |
| Import reporting | Row counts, warnings, duration, snapshot date recorded |
| 2-chain smoke | Selected 2 chains import successfully before expanding |

Verification:

- import can be rerun,
- row counts are explainable,
- latest snapshot appears in `/api/health`,
- source item codes are never treated as globally unique.

## Phase 4 — Canonical Matching Layer

**Goal:** Build safe product identity for the MVP proof before claiming real fair-price comparisons.

| Task | Acceptance |
|---|---|
| Canonical seed | High-volume obvious products created manually or by strict barcode rules |
| Candidate generator | Produces `product_match_candidates` with reasons and scores |
| Hard gates | Size/unit/brand/category conflicts reject unsafe candidates |
| Bounded Hungarian helper | Used only inside small post-gate blocks if useful |
| MVP gold set | 40-60 labeled items from selected chains with positives and near-miss negatives |
| Expansion gold set | 100-200 labeled items before top-3/top-6 expansion |
| Alias acceptance | Auto-accept only above strict threshold; ambiguous items stay reviewable |

Verification:

- false positives on the MVP gold/demo set are 0 before the live proof,
- false positives on broader gold set are <= 1-2% before production expansion claims,
- coverage is reported separately and may be lower,
- every accepted alias has method, confidence, and reasons,
- manual review can override or deactivate aliases.

## Phase 5 — 2-Chain MVP Staging

**Goal:** Connect OCR/runtime APIs to the selected 2-chain real imported data in staging.

| Task | Acceptance |
|---|---|
| Import selected chains | Exactly 2 selected MVP chains and selected store/product slice imported first |
| Link accepted aliases | `store_prices.canonical_product_id` treated as derived/cache data, recomputed or cleared from active aliases, and verified before runtime price reads depend on it |
| Runtime price queries | Cheapest-chain comparison works for canonical products |
| Insight bank load | Insights attach by canonical ID or accepted barcode alias |
| Observability | Import, match, scan, and unmatched metrics visible |

Verification:

- staging scan works on real receipts,
- matched/unmatched counts are shown,
- unmatched lines are harmless and transparent,
- stale import state returns degraded health.

## Phase 6 — MVP Production Launch

**Goal:** Switch production from mock data to the constrained MVP backend only after trust gates pass.

| Task | Acceptance |
|---|---|
| Provider spend caps | OCR, LLM, Railway caps/alerts configured |
| Security pass | Upload, EXIF, logs, Sentry, CSP report-only checked |
| Performance pass | Scan p95 target and DB match target checked |
| UAT | Client tests real receipts on staging |
| Production env flip | `NEXT_PUBLIC_ENABLE_MOCKS=false` only after gates pass |
| Smoke test | Production scan/chat/share works |

Verification:

- tests pass,
- Railway deploy healthy,
- Umami events fire without receipt text,
- Sentry catches source-mapped test error without private data,
- client signs off.

## Phase 2+ Candidates

These remain intentionally out of v1 unless evidence requires them:

- Redis rate limiting,
- scheduled ETL worker,
- pgvector/embeddings,
- manual review UI,
- top-3/top-6/broader chain coverage,
- user receipt history,
- WhatsApp bot,
- activism/community features.

## Risk Register

| Risk | Probability | Impact | Mitigation |
|---|---|---|---|
| False product matches corrupt fair-price claims | Medium | High | Conservative aliases, hard gates, gold-set false-positive target |
| Kaggle/source data is stale | Medium | Medium | Freshness gate, OpenIsraeli/portal fallback |
| OCR quality on Hebrew receipts is insufficient | Medium | High | Benchmark GLM/Gemini before locking provider |
| Matching coverage starts low | High | Medium | Accept unmatched; improve aliases iteratively |
| Stale docs revive old schema | Medium | Medium | Archive note and active docs all reference source/canonical/alias |
| Client insight bank arrives late | Medium | Low | Use placeholder insights and canonical attachment later |

## Acceptance Signal For Backend Implementation

Backend implementation can start when:

- active docs are reviewed and accepted,
- schema migrations are scoped from `02-data-model.md`,
- runtime API additions from `03-api-surface.md` are reflected in shared types,
- the first gold-set examples are ready to seed matching tests.
