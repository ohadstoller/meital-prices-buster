# Rami Levy Full Catalog Local Import Plan - 2026-06-25

## Status

Implemented locally on 2026-06-25 as a combined Shufersal plus Rami Levy
candidate catalog proof. Reviewer pass completed on 2026-06-25; the first draft
was rejected as not execution-safe until the private-code runtime, pre-import
collision, snapshot, promo enum, and metadata-source gates below were made
explicit.

This remains local-only evidence. No Railway production database write or
customer-facing savings promotion is implied by this plan.

The goal is to reproduce the useful parts of the Shufersal full-catalog local
POC for Rami Levy while preserving Meital's fail-closed product and price
truthfulness rules.

## Requirements Summary

- Download the full latest Rami Levy public `PriceFull` catalog from
  `https://url.publishedprices.co.il/login` using username `ramilevi` and no
  password.
- Store the full Rami Levy catalog locally in Postgres, including all stores
  represented by the latest public data.
- Make both global barcodes and Rami Levy local/private item codes searchable
  through the runtime catalog path.
- Reuse the Shufersal staging, canonical, store price, effective price,
  targeted runtime, and index lessons instead of creating a second pipeline.
- Keep fuzzy/name matching, alias activation, and customer-facing cheaper
  claims behind evaluator evidence.
- Preserve a clean local-vs-production boundary. Full raw staging data can be
  large; production promotion, if needed later, should be compact and
  runtime-focused.

## Current Evidence

- The Shufersal local POC says the right sequence is local DB first, stage
  official rows, keep staging evidence separate from runtime truth, prefer exact
  code matches before fuzzy, and only promote customer-facing evidence after
  local E2E proves no wrong product matches and no unsafe cheaper claims:
  `docs/plans/shufersal-local-product-matching-poc-2026-06-24.md:15-114`.
- The targeted runtime plan fixed the main performance problem by loading only
  receipt-relevant catalog rows and precomputed short-code candidates instead of
  the full Shufersal/Rami Levy catalog per scan:
  `docs/plans/targeted-runtime-catalog-and-short-codes-2026-06-24.md`.
- The current staging downloader already knows both chains. Rami Levy is
  configured as `chain_key = rami_levy` and `chain_code = 7290058140886`:
  `web/scripts/db/stage-official-catalog.mjs:21-41`.
- The current Rami downloader is selected-store oriented, not full-catalog
  oriented. It logs into the public Cerberus endpoint with CSRF, username, blank
  password, searches `/file/json/dir`, and downloads one matching file:
  `web/scripts/db/stage-official-catalog.mjs:306-401`.
- Selected-store import already includes Rami Levy store `055`, but the query is
  explicitly filtered to selected proof stores:
  `web/scripts/db/import-selected-store-catalog-search.mjs:23-35` and
  `web/scripts/db/import-selected-store-catalog-search.mjs:235-264`.
- Runtime targeted loading already scopes to Shufersal and Rami Levy chain codes
  and joins `stores`, `source_products`, `store_prices`, and optional
  `effective_store_prices`:
  `web/src/lib/server/mvp-catalog-repository.ts:10-121`.
- That same targeted SQL currently requires source-code matches to join through
  inactive `barcode_global` aliases and canonical products. Exact Rami private
  codes therefore need an explicit runtime identity design before they can be
  accepted as operational matches:
  `web/src/lib/server/mvp-catalog-repository.ts:142-168`.
- The current price lookup filters store prices to one global latest completed
  portal snapshot, not latest per chain/store/source product. A later Rami-only
  snapshot can therefore hide Shufersal prices unless this is fixed or the local
  proof uses a combined snapshot:
  `web/src/lib/server/mvp-catalog-repository.ts:13-21` and
  `web/src/lib/server/mvp-catalog-repository.ts:164-167`.
- Runtime chain detection already recognizes Rami Levy receipt context:
  `web/src/app/api/scan/route.ts:348-390` and
  `web/src/lib/backend/runtime-matcher.ts:881-935`.
- Global/local source-code classification is chain-agnostic already:
  `web/src/lib/product-identity/classify-source-code.ts:44-163`.
- Name normalization and offline scoring already exist for guarded diagnostics:
  `web/src/lib/product-identity/normalize-product-name.ts:50-78` and
  `web/src/lib/product-identity/offline-match-scorer.ts:34-204`.
- The `chain_short_code_candidates` implementation is Shufersal-specific today:
  `web/src/lib/product-identity/chain-short-code-candidates.ts:1-113`,
  `web/scripts/db/materialize-chain-short-code-candidates.ts:33-156`, and
  `web/src/lib/backend/runtime-matcher.ts:782-1011`.
- The Rami Levy coverage audit says the current bottleneck is source/price
  coverage plus guarded missing-code handling, not a reason to hand-enter
  receipt truth or enable broad fuzzy matching:
  `docs/data/rami-levy-coverage-uplift-audit-2026-06-22.md:62-108`.

## Shufersal Lessons To Carry Forward

1. Local first, production later.

   Use a fresh local Homebrew Postgres database for full Rami Levy ingest and
   proof. Do not aim the first pass at Railway production.

2. Staging is evidence, not runtime truth.

   Raw `PriceFull` and `PromoFull` rows should land in staging with import
   snapshots and file manifests. Runtime tables should only receive normalized
   rows that pass import policy.

3. Exact code before fuzzy.

   Global barcodes and chain-local source item codes are the first runtime path.
   Fuzzy/name/package candidates stay diagnostic until evaluator proof shows
   zero false positives and no wrong canonical matches.

4. Store metadata is part of truthfulness.

   Shufersal needed a store metadata backfill because generic store labels leaked
   into UI/runtime output. Rami Levy needs the same treatment from official file
   metadata or store-list files, not invented labels.

5. Short-code behavior must be evidence-driven.

   Shufersal's 5-7 digit suffix candidate logic is not automatically valid for
   Rami Levy. Rami local/private codes should work by exact source-code match
   first. Any short-code materializer for Rami must be enabled only after a
   collision/ambiguity report proves the rule is safe.

6. Effective prices need compact promotion.

   Shufersal promotion/effective price handling taught us to avoid moving huge
   raw promo staging archives into production. If production promotion happens,
   copy runtime tables and compact `effective_store_prices`; leave raw staging
   archive local unless storage is explicitly budgeted.

7. Targeted runtime loading is mandatory.

   Runtime scans must continue to query receipt-relevant codes/names only. A full
   Rami catalog import must not reintroduce full-catalog JSON loading per scan.

## Proposed Execution Plan

### Phase 1 - Baseline And Local DB

Create a fresh local DB, preferably a combined
`meital_full_catalog_local_20260625` that contains the current Shufersal runtime
catalog plus the new Rami Levy import. A Rami-only DB is acceptable for
downloader, staging, and importer verification, but it is not enough to prove
mixed runtime behavior while the repository uses one global latest portal
snapshot.

Run all current migrations:

- `web/db/migrations/001_phase1a_schema.sql`
- `web/db/migrations/002_add_global_upca_barcode_kind.sql`
- `web/db/migrations/003_chain_short_code_candidates.sql`
- `web/db/migrations/004_match_keys_promos_effective_prices.sql`

Capture baseline counts for `chains`, `stores`, `import_snapshots`,
`staging_price_rows`, `staging_promo_rows`, `source_products`,
`canonical_products`, `product_aliases`, `store_prices`,
`chain_short_code_candidates`, and `effective_store_prices`.

Before runtime smoke, choose one snapshot strategy:

- Preferred: update targeted repository SQL to choose the latest store price per
  chain/store/source product instead of one global latest portal snapshot.
- Temporary local proof only: import Shufersal and Rami Levy rows into a combined
  portal snapshot/date so both chains remain visible under the current query.

Add a regression that proves a Shufersal exact-code scan still returns prices
after a newer Rami Levy import.

### Phase 2 - Generalize The Rami Portal Client

Extend the selected-store Rami downloader into a reusable portal client:

- Parameterize username from CLI/env, defaulting to `ramilevi`.
- Keep the CSRF login flow and blank password behavior.
- Add a new source mode to `parseArgs`; the current script requires exactly one
  of `--official-source-evidence`, `--price-source-dir`, or
  `--selected-stores-from-mapping`.
- Add a full listing mode for `/file/json/dir` with pagination.
- Search by `PriceFull7290058140886` without a single-store suffix.
- Select the latest `PriceFull` file per external store ID.
- Preserve store IDs as strings with leading zeros. Parse and cross-check store
  IDs from both file names and XML `StoreID` fields; do not coerce to numbers.
- Emit a durable manifest with file name, chain code, store ID, modified time,
  source URL, byte size, SHA-256, row count, and parser warnings.
- Prove which Rami Levy file family, listing field, or XML payload contains
  official store metadata before Phase 5. Discover `PromoFull` and store
  metadata files if available, but keep those as separate ingestion modes.

Target file:

- `web/scripts/db/stage-official-catalog.mjs`

Suggested CLI shape:

```bash
node web/scripts/db/stage-official-catalog.mjs \
  --portal-chain rami_levy \
  --all-latest-stores \
  --portal-username ramilevi \
  --download-dir data/official-catalogs/rami-levy/pricefull/snapshot-2026-06-25 \
  --manifest-output docs/data/rami-levy-full-catalog-manifest-2026-06-25.json \
  --write-staging
```

### Phase 3 - Stage Full Rami Levy PriceFull Rows

Use the generalized downloader/parser to stage every latest Rami Levy
`PriceFull` file into `staging_price_rows`.

Required reports:

- Total files downloaded.
- Total stores represented.
- Total raw product rows.
- Distinct item codes.
- Code-kind split: `global_ean13`, `global_upca`, `chain_private`,
  `weighted_internal`, `unsupported`.
- Invalid/missing price/name/date counts.
- Duplicate row counts by `chain_key`, `store_code`, `item_code`, and snapshot.
- Snapshot freshness range.

Do not continue to canonical/runtime import if staging cannot explain missing or
duplicate file coverage.

### Phase 4 - Pre-Import Collision And Identity Report

Run a source-code collision report before writing full-catalog rows into
`source_products`.

Required checks:

- group staged rows by `chain_key`, `item_code`, and barcode kind;
- detect conflicting normalized names, manufacturers, quantity values, quantity
  units, unit-of-measure values, pack counts, and weighted/regular semantics;
- split conflicts by store and snapshot so store-specific meanings are visible;
- classify each code as `accepted_global`, `accepted_chain_private`,
  `blocked_conflicting_identity`, `blocked_unsupported_code`,
  `blocked_weighted_internal`, or `needs_review`;
- block any chain-private code that cannot be represented safely by the current
  `(chain_id, source_item_code)` uniqueness model.

Only `accepted_global` and `accepted_chain_private` rows may proceed to
`source_products`. Conflicting rows stay in staging until the schema or identity
model can represent them without collapsing different products into one source
product.

Evidence artifact:

- `docs/data/rami-levy-source-code-collision-summary-2026-06-25.json`

### Phase 5 - Backfill Rami Levy Store Metadata

Create the Rami equivalent of the Shufersal store metadata backfill.

Target behavior:

- Upsert `stores` for every Rami external store ID seen in the full catalog.
- Fill official store name, city, address, and raw metadata when available.
- Preserve `store_ref` consistency with existing selected-store references.
- Fail closed to explicit placeholder status if official metadata is missing;
  do not invent human-friendly labels.
- If no official Rami metadata source is proven in Phase 2, write only stable
  `external_store_id` plus raw provenance and emit a metadata-gap report. Do not
  claim city/name coverage from file names alone.

Likely target file:

- `web/scripts/db/backfill-rami-levy-store-metadata.mjs`

Relevant existing Shufersal work to mirror:

- `web/scripts/db/backfill-shufersal-store-metadata.mjs`
- `web/src/lib/__tests__/db-shufersal-store-metadata-backfill-cli.test.ts`

### Phase 6 - Materialize Source Products, Canonical Products, And Store Prices

Generalize the selected-store importer into a full-catalog import mode, or add a
new full-catalog importer if that keeps the selected-store proof path simpler.

Required policy:

- Upsert `source_products` by `(chain_id, source_item_code)`.
- Upsert `store_prices` for every store/source product/snapshot.
- For valid global EAN/UPC rows, link to an existing compatible
  `canonical_products` row or create a new one.
- Same valid global barcode across Shufersal and Rami Levy can share a canonical
  product when normalized identity evidence is compatible.
- Rami chain-private codes should create source products and prices, but they
  must not become cross-chain aliases or canonical proof by themselves. They may
  only materialize if Phase 4 accepted the code as stable across stores/snapshots.
- `product_aliases` remain inactive unless an evaluator-backed activation path
  explicitly approves them.

Private-code runtime design:

- Create chain-scoped canonical products for accepted Rami chain-private source
  rows with `review_status = needs_review` and no cross-chain barcode/global
  alias semantics.
- Add an explicit source-bound identity bridge for those rows, or update
  `mvp-catalog-repository.ts` so exact source-code matches can return a
  canonical ID for accepted chain-private rows without pretending the local code
  is a global barcode.
- Do not reuse the existing `barcode_global` alias policy for Rami private codes.
- Exact private-code rows are runtime eligible only when the receipt source
  context is Rami Levy and the code was accepted by the collision report.
- Add tests proving private codes do not match without Rami context and do not
  cross-match to Shufersal.

Potential target files:

- `web/scripts/db/import-selected-store-catalog-search.mjs`
- New `web/scripts/db/import-full-chain-catalog.mjs`

### Phase 7 - Make Rami Global And Local Codes Operational

Exact global codes should work through existing source-code and alias indexes.
Exact Rami local/private item codes should work when the receipt row has Rami
chain context and the exact `source_products.source_item_code` exists.

Only after exact global and accepted exact private-code behavior is proven,
investigate Rami short codes:

- Run a collision report over Rami source rows and receipt examples.
- Check whether receipt printed codes are exact source item codes, suffixes of
  global barcodes, or another Rami-specific local code system.
- If there is a safe deterministic rule, generalize
  `chain_short_code_candidates` for `chain_key = rami_levy`.
- Replace the current truncate-all materializer with chain-scoped writes so
  Rami materialization cannot erase Shufersal candidates.
- Keep candidate statuses: `active_runtime`, `needs_review`,
  `blocked_ambiguous`.
- Require tests for ambiguous short-code collisions and chain-conflict blockers.

Do not copy Shufersal suffix matching into Rami without evidence.

### Phase 8 - Match Keys, Fuzzy Diagnostics, And Evaluator Gate

Backfill or compute `match_key` and `match_tokens` for Rami source and canonical
rows using the existing normalizer.

Run offline diagnostics only:

- exact-code rows excluded from fuzzy scoring unless used as positive controls;
- missing-code/name rows scored with package/unit/brand/category hard blockers;
- private-code rows require Rami source context;
- top-1/top-2 margin and near-miss reports captured;
- evaluator must show zero false positives and zero wrong-canonical matches
  before any runtime fuzzy/name match is enabled.

Relevant files:

- `web/src/lib/product-identity/normalize-product-name.ts`
- `web/src/lib/product-identity/offline-match-scorer.ts`
- `web/src/lib/product-identity/canonical-identity-index.ts`
- `web/src/lib/backend/runtime-candidate-scorer.ts`

### Phase 9 - Promotions And Effective Prices

If Rami Levy `PromoFull` files are available and parsable:

- Stage them into `staging_promo_rows`.
- Materialize safe rows into `effective_store_prices`.
- Store regular price rows as `promo_status = regular_price`.
- Store promotion rows only when minimum quantity and comparable unit evidence
  are safe.
- Ensure runtime keeps honoring `safePromoMinQty` and receipt quantity gates.

If promo parsing is deferred, materialize regular effective-price rows so the
targeted runtime path stays consistent without unsafe promo claims.

Add a fixture test for regular-only effective-price materialization so enum drift
is caught before DB writes.

### Phase 10 - Targeted Runtime Integration

Verify that full Rami data remains accessed only through targeted lookup:

- receipt codes are extracted and queried through `loadTargetedRuntimeCatalog`;
- Rami exact source/global/private code rows are returned;
- Shufersal-only short-code gates remain Shufersal-only until Rami evidence is
  available;
- full-catalog runtime loading does not return;
- cheaper claims still require strict comparable receipt price evidence and
  current official store price evidence.
- targeted price lookup either uses latest price per chain/store/source product
  or is proven against a combined Shufersal+Rami snapshot;
- Shufersal exact-code regression passes after Rami import.

Relevant files:

- `web/src/lib/server/mvp-catalog-repository.ts`
- `web/src/lib/backend/runtime-matcher.ts`
- `web/src/app/api/scan/route.ts`
- `web/src/lib/server/__tests__/mvp-catalog-repository-targeted.test.ts`

### Phase 11 - Verification And Evidence

Minimum local verification before calling the Rami import operational:

- Downloader unit tests for login, pagination, per-store latest-file selection,
  manifest output, and retry/error handling.
- Parser tests for representative Rami `PriceFull` rows and malformed rows.
- Pre-import source-code collision report tests.
- Import idempotency tests for rerunning the same snapshot.
- Store metadata backfill tests.
- Exact global barcode runtime tests.
- Exact Rami private/local code runtime tests with Rami chain context.
- Negative tests for private-code use without chain context.
- Negative tests proving private-code rows do not use `barcode_global` alias
  semantics.
- Snapshot regression test proving Shufersal prices remain visible after Rami
  import.
- Regular-only `effective_store_prices` test with `promo_status =
  regular_price`.
- Short-code tests only if a Rami short-code rule is adopted.
- Runtime tests proving Shufersal short-code materialization still works.
- SQL count report for every materialized table.
- `EXPLAIN` or timing report proving targeted lookup is still bounded by receipt
  candidate count, not full catalog size.
- Local no-OCR API smoke with a Rami receipt fixture.
- Corpus report that splits rows into cheaper, matched-but-not-cheaper, and
  truly unmatched rows.

Suggested evidence artifacts:

- `docs/data/rami-levy-full-catalog-manifest-2026-06-25.json`
- `docs/data/rami-levy-full-catalog-staging-summary-2026-06-25.json`
- `docs/data/rami-levy-source-code-collision-summary-2026-06-25.json`
- `docs/data/rami-levy-full-catalog-import-report-2026-06-25.json`
- `docs/data/rami-levy-runtime-private-code-smoke-2026-06-25.json`

### Phase 12 - Production Promotion, Later

Do not promote the full raw local DB to production as part of the first import
proof.

If production promotion is requested later:

- Back up production first.
- Use a compact runtime dump, not full raw staging archives.
- Include `chains`, `stores`, `canonical_products`, `source_products`,
  `product_aliases`, `store_prices`, `chain_short_code_candidates` if relevant,
  and compact `effective_store_prices`.
- Exclude raw `staging_promo_rows` unless storage and FK strategy are explicitly
  budgeted.
- If effective prices reference omitted staging promo rows, null or transform
  that FK in the promotion artifact while preserving customer-facing promo
  status/reason fields.
- Run `/api/health`, targeted DB readback, `/api/scan` smoke, and browser smoke
  after import.

## Acceptance Criteria

- A local DB contains the full latest Rami Levy public `PriceFull` catalog for
  all discovered stores.
- The import is reproducible from a manifest and reports all skipped/invalid
  rows.
- `source_products` and `store_prices` contain Rami rows for the full staged
  catalog.
- Valid Rami global barcodes are linked to compatible canonical products.
- Exact Rami local/private source codes are searchable when receipt chain context
  is Rami Levy, after a pre-import collision report accepts those codes and an
  explicit non-`barcode_global` private-code runtime identity bridge exists.
- Store labels come from official metadata where available, with explicit
  placeholder status otherwise.
- Runtime targeted lookup returns Rami candidates without loading the full
  catalog per scan.
- Shufersal prices remain visible after the Rami import through either
  latest-per-chain/store/source lookup or a proven combined snapshot.
- Customer-facing cheaper cards are produced only for exact/approved identity
  with strictly cheaper official comparison prices and safe receipt price
  evidence.
- Fuzzy/name/package matching remains diagnostic unless evaluator evidence shows
  zero false positives and zero wrong-canonical matches.
- Rerunning the importer is idempotent.
- Shufersal behavior and short-code candidates are not regressed.

## Risks And Mitigations

- Portal API drift or pagination quirks: isolate a tested Rami portal client and
  persist raw listing manifests.
- Storage pressure: keep raw downloads under ignored experiment output, and keep
  production promotion compact.
- Rami local-code ambiguity: exact private-code match first; short-code material
  only after collision proof; conflicting private codes stay in staging.
- Store metadata gaps: preserve explicit placeholder status rather than inventing
  labels.
- Promo ambiguity: regular prices are safe first; promo effective prices require
  minimum quantity and comparable unit evidence.
- Snapshot drift: fix targeted lookup to latest per chain/store/source product
  or import both chains into a combined snapshot before runtime smoke.
- Import runtime slowdown: require targeted lookup timing before calling the
  import operational.
- Accidental alias/fuzzy activation: keep aliases inactive and env-gated runtime
  candidates behind evaluator reports.

## Suggested Work Split

- Explorer: confirm current Rami portal directory shape and available file
  families, including whether official store metadata is present.
- Executor 1: generalize downloader/staging and add manifest tests.
- Executor 2: implement full-chain source/store-price materialization.
- Executor 3: implement Rami store metadata backfill.
- Executor 4: add pre-import source-code collision reporting, exact Rami
  local-code runtime tests, and optional short-code collision reporting.
- Verifier: run DB count reports, runtime timing, local smoke, and regression
  suite.

## Stop Conditions

Stop before implementation if the portal cannot reliably list all files, if the
downloaded catalog cannot identify stores, or if staging reports cannot explain
coverage. Stop before writing runtime truth if the pre-import collision report
finds private-code conflicts the current schema cannot represent. Stop before
runtime enablement if exact-code behavior is not proven, if Shufersal visibility
regresses after Rami import, if local-code collisions are ambiguous, or if any
customer-facing cheaper claim uses fuzzy/name evidence without evaluator
approval.
