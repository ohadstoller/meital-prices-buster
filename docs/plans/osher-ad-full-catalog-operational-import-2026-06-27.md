# Osher Ad Full Catalog Operational Import Plan - 2026-06-27

## Status

Planning artifact only. No local DB write, Railway production DB write, or
customer-facing savings promotion is implied by this plan.

The target chain is Osher Ad / `אושר עד`, using the public price-transparency
portal at `https://url.publishedprices.co.il/login` with username `osherad` and
an empty password.

## Requirements Summary

- Import Osher Ad into the same operational runtime catalog surface used by
  Shufersal, Rami Levy, and Carrefour.
- Preserve cross-chain receipt behavior: a scanned receipt should be matched
  against all approved operational chains for safe global identities, while
  chain-private/local codes remain chain-context gated.
- Keep raw official files separate from operational Postgres data.
- Keep staging evidence separate from runtime truth.
- Use exact global/source codes before any short-code, name, fuzzy, or alias
  behavior.
- Enforce local-only DB writes for the implementation lane until a separate
  production-promotion command is explicitly prepared and verified.
- Make production promotion compact and runtime-focused after local proof, not
  by copying raw staging archives to Railway.

## Current Local Context

- Current status says Rami Levy full-catalog work is local proof only and does
  not change Railway data or customer-facing savings eligibility:
  `docs/STATUS.md:28-34`.
- The latest local all-chain candidate DB found during planning is
  `postgresql:///meital_combined_carrefour_local_20260625`, with:
  `shufersal=421 stores / 36,792 source products / 2,281,929 store prices`,
  `rami_levy=34 stores / 4,205 source products / 8,214 store prices`, and
  `carrefour=150 stores / 18,684 source products / 787,175 store prices`.
- The Rami combined DB evidence shows the current import pattern: clone a known
  operational candidate DB, stage the new chain, run collision gates, import
  accepted rows, materialize short-code candidates, and verify targeted runtime
  readback without mutating production: `docs/data/combined-catalog-local-materialization-2026-06-25.md:3-88`.
- Raw official files belong under
  `data/official-catalogs/<chain-key>/<file-family>/snapshot-YYYY-MM-DD/`, and
  runtime truth belongs in local or production Postgres:
  `data/official-catalogs/README.md:1-19`.

## Verified Osher Ad Portal Facts

Live probe on 2026-06-27, using username `osherad` and no password:

- Portal family: same `url.publishedprices.co.il` flow as Rami Levy, including
  `/login`, `/login/user`, `/file`, and `/file/json/dir`.
- Chain code: `7290103152017`.
- Chain key to add locally: `osher_ad`.
- Hebrew chain name: `אושר עד`.
- Current listing returned `69` `PriceFull` files, `69` `PromoFull` files, and
  `3` `Stores` files.
- Current sample names:
  - `PriceFull7290103152017-001-001-20260627-140501.gz`
  - `PromoFull7290103152017-001-001-20260627-140522.gz`
  - `Stores7290103152017-000-20260627-080500.xml`
- Osher Ad filename grammar includes sub-chain and store:
  `PriceFull<chainCode>-<subChainId>-<storeId>-<timestamp>.gz`.
- `PriceFull` XML includes `ChainID`, `SubChainID`, `StoreID`, `ItemCode`,
  `ItemName`, `ManufactureName`, `UnitQty`, `Quantity`, `UnitOfMeasure`,
  `bIsWeighted`, `ItemPrice`, and `UnitOfMeasurePrice`.
- `Stores` XML is UTF-16LE and includes official store names and addresses. The
  latest sampled Stores file decoded to `24` stores. Its `City` field appears
  numeric in the sample, so treat it as raw city code unless a textual city
  source is proven.
- `PromoFull` XML has nested `Promotions -> Promotion -> Groups -> Group ->
  PromotionItems -> PromotionItem` with `MinQty`, `DiscountedPrice`, and
  `DiscountedPricePerMida`. Promotions should be staged first; only safe
  minimum-quantity rows may affect runtime effective prices.

## Design Principles

1. **Local first, production later.** First proof goes into a fresh local
   combined DB cloned from the latest all-chain operational candidate.
2. **Runtime tables are curated truth.** Raw `PriceFull`, `PromoFull`, and
   `Stores` files plus staging rows are evidence; only accepted rows enter
   `source_products`, `store_prices`, and `effective_store_prices`.
3. **Global barcodes may compare cross-chain.** A safe global identity can
   compare prices across Shufersal, Rami Levy, Carrefour, and Osher Ad.
4. **Private/local source codes are chain scoped.** Osher private codes must
   not become `barcode_global` aliases and must not match outside Osher receipt
   context.
5. **Short-code rules are earned, not copied.** Do not enable Shufersal/Rami
   suffix logic for Osher until receipt examples plus a collision report prove
   the rule is safe.
6. **No fuzzy/name runtime by default.** Name, match-key, alias, and fuzzy
   diagnostics remain offline/evaluator-only unless they clear zero-false-match
   gates.

## Proposed Execution Plan

### Phase 1 - Isolate Work And Baseline Data

Create a dedicated branch/worktree, for example
`codex/osher-ad-full-catalog-import`, because the active checkout may contain
other experiment work.

Clone the latest known all-chain operational local DB:

```bash
createdb meital_combined_osher_ad_local_20260627 \
  --template meital_combined_carrefour_local_20260625
```

If execution happens later, first re-check which DB is the latest
production-shaped local candidate. Do not assume the 2026-06-25 DB is still the
right base if newer chain data has been promoted locally.

Every Osher write-capable script must default to this local DB and must refuse
writes unless the target database name is allowlisted and the target host is
local. Do not rely on ambient `DATABASE_URL` or `TEST_DATABASE_URL` for Osher
write mode.

Run schema verification and capture baseline counts for:

- `chains`
- `stores`
- `import_snapshots`
- `staging_price_rows`
- `staging_promo_rows`
- `source_products`
- `canonical_products`
- `product_aliases`
- `store_prices`
- `chain_short_code_candidates`
- `effective_store_prices`

### Phase 2 - Generalize The Published-Prices Portal Client

Current `stage-official-catalog.mjs` supports Shufersal and Rami Levy only in
`CHAIN_CONFIGS`, and `--all-latest-stores` is hard-gated to Rami Levy:
`web/scripts/db/stage-official-catalog.mjs:35-44` and
`web/scripts/db/stage-official-catalog.mjs:201-217`.

Refactor the Rami-specific portal lane into a generic published-prices portal
client:

- Add chain config:
  - `chainKey = osher_ad`
  - `chainCode = 7290103152017`
  - `hebrewName = אושר עד`
  - `portalKind = published_prices`
  - `portalUsername = osherad`
- Preserve current CSRF/cookie login flow.
- Support listing searches for `PriceFull7290103152017`,
  `PromoFull7290103152017`, and `Stores7290103152017`.
- Support Osher filename grammar:
  `PriceFull<chain>-<subChain>-<store>-<timestamp>.gz`.
- Select latest `PriceFull` per `(subChainId, storeId)`.
- Select latest `PromoFull` per `(subChainId, storeId)` for staging only.
- Select latest `Stores` file for metadata.
- Emit a manifest with file name, chain code, sub-chain ID, store ID, modified
  time when available, source URL, byte size, SHA-256, row count, parser
  warnings, and selection reason.
- For any mode that writes staging rows, require an explicit `--database-url`
  defaulting to `postgresql:///meital_combined_osher_ad_local_20260627`, reject
  non-local hosts, and reject database names outside an Osher local allowlist.

Raw cache layout:

```text
data/official-catalogs/osher-ad/pricefull/snapshot-YYYY-MM-DD/
data/official-catalogs/osher-ad/promofull/snapshot-YYYY-MM-DD/
data/official-catalogs/osher-ad/stores/snapshot-YYYY-MM-DD/
```

### Phase 3 - Parse And Stage PriceFull Rows

Extend `parsePriceFullXml` to preserve `SubChainID` and validate both filename
and XML identity. Current parsing already reads `ChainID`, `StoreID`, item
names, prices, quantity/unit fields, and weighted flags:
`web/scripts/db/stage-official-catalog.mjs:739-921`.

Required staging behavior:

- Decode gzip XML and strip BOM.
- Verify `ChainID = 7290103152017`.
- Verify filename `(subChainId, storeId)` matches XML `SubChainID` and
  `StoreID`.
- Preserve store IDs as strings with leading zeros.
- Preserve `subChainId` in row raw metadata and manifest.
- If store IDs are not unique across sub-chains, use a composite external store
  key such as `001:001`; otherwise use `StoreID` and keep `SubChainID` in raw
  metadata.
- Classify source codes through the existing global/private/weighted logic:
  `web/src/lib/product-identity/classify-source-code.ts:44-163`.
- Report source file count, represented store count, raw item rows, accepted
  staging rows, rejected rows, code-kind split, duplicate rows, invalid
  price/name/date/quantity rows, and snapshot freshness.

Stop before import if the latest file selection cannot explain every store in
the latest `Stores` file, unless the gap is documented and accepted as
source-side missing coverage.

### Phase 4 - Parse Stores Metadata

Create an Osher store metadata backfill script or a generic published-prices
store metadata importer.

Required behavior:

- Decode `Stores7290103152017-000-...xml` as UTF-16LE.
- Parse `ChainName`, `SubChainID`, `StoreID`, `StoreName`, `Address`,
  `StoreType`, `BikoretNo`, `ZIPCode`, and raw `City`.
- Write official store name and address to `stores`.
- Store numeric `City` as raw `city_code` unless a textual city mapping is
  proven. Do not invent city names.
- Preserve `store_ref` and `metadata_status = official_metadata_available`.
- Emit a metadata coverage report: stores in metadata, stores in PriceFull,
  missing metadata, extra metadata, and written placeholders if any.

### Phase 5 - Pre-Import Collision And Identity Report

Before writing runtime truth, run an Osher source-code collision report.

Required checks:

- Group staged rows by `chain_key`, `sub_chain_id`, `item_code`, barcode kind,
  normalized name, manufacturer, quantity value/unit, unit-of-measure, pack
  count, weighted flag, store, and snapshot.
- Classify each item code as:
  - `accepted_global`
  - `accepted_chain_private`
  - `blocked_global_barcode_canonical_conflict`
  - `blocked_conflicting_identity`
  - `blocked_weighted_internal`
  - `blocked_unsupported_code`
  - `needs_review`
- Only `accepted_global` and `accepted_chain_private` may proceed to runtime
  tables.
- Conflicting rows stay in staging. The current uniqueness model is
  `(chain_id, source_item_code)` in `source_products`; do not collapse different
  Osher products into one row if one source code has multiple incompatible
  meanings.

Evidence artifact:

```text
docs/data/osher-ad-source-code-collision-summary-YYYY-MM-DD.json
```

### Phase 6 - Materialize Runtime Tables

Prefer a generic `import-full-chain-catalog.mjs` over copying
`import-rami-levy-full-catalog.mjs` into another chain-specific script. The Rami
script already shows the safe policies we need: inactive global barcode aliases,
source-bound private code canonical rows, store prices, and regular-only
effective prices:
`web/scripts/db/import-rami-levy-full-catalog.mjs:296-320` and
`web/scripts/db/import-rami-levy-full-catalog.mjs:530-663`.

Required write policy:

- Upsert chain `osher_ad` / `אושר עד` / `7290103152017`.
- Upsert stores from official metadata.
- Upsert accepted `source_products` by `(chain_id, source_item_code)`.
- For accepted global EAN/UPC rows:
  - look up existing `barcode_global` aliases by normalized barcode;
  - if more than one distinct existing canonical product is found, block the
    item as `blocked_global_barcode_canonical_conflict`;
  - if exactly one canonical product exists, reuse it only when non-null
    structured identity fields do not conflict: normalized name,
    manufacturer-name, quantity value, quantity unit, unit of measure, pack
    count, and weighted flag;
  - if any structured identity field conflicts, keep the item out of runtime and
    record it as `blocked_global_barcode_canonical_conflict`;
  - if no canonical exists, create a canonical product with
    `review_status = needs_review`;
  - create an inactive `barcode_global` alias only as source evidence.
- For accepted chain-private rows:
  - create source-bound canonical rows;
  - write no `barcode_global` alias;
  - mark private identity in raw metadata;
  - make runtime eligibility depend on Osher receipt context.
- Upsert `store_prices` for all accepted store/source/snapshot rows.
- Materialize regular rows into `effective_store_prices` with
  `promo_status = regular_price`.
- Keep `product_aliases.active = false` unless a separate evaluator-backed
  activation path approves it.

### Phase 7 - PromoFull Staging And Safe Effective Prices

Stage `PromoFull` rows after regular prices are operational.

Required behavior:

- Parse promotion-level fields and nested `PromotionItem` rows.
- Preserve `PromotionID`, `PromotionDescription`, `GroupID`, `ItemCode`,
  `RewardType`, `MinQty`, `MaxQty`, `DiscountedPrice`,
  `DiscountedPricePerMida`, coupon/club flags, and weighted flag.
- Classify each promo row as `safe_effective_price`, `needs_review`, or
  `blocked_ambiguous`.
- Runtime effective prices may use promos only when:
  - item code joins to an accepted runtime source product;
  - `MinQty` is safe and compatible with receipt quantity evidence;
  - unit price semantics are clear;
  - promo dates are active for the snapshot policy.
- Otherwise keep regular price as the effective runtime price.

### Phase 8 - Osher Receipt Context And Private Code Runtime

Add Osher Ad receipt context recognition to the scan path:

- Hebrew: `אושר עד`
- English: `Osher Ad`, `osherad`
- Chain key: `osher_ad`
- Chain code: `7290103152017`

Required code changes for private-code runtime eligibility:

- Extend `SupportedChainKey` in `runtime-matcher.ts` to include `osher_ad`.
- Extend `classifySupportedChain` to recognize `7290103152017`, `osher_ad`,
  `osherad`, `osher ad`, and `אושר עד`.
- Extend `extractSanitizedReceiptHeaderText` with an Osher header pattern, add
  Osher to the exactly-one-chain conflict check, and return
  `osher_ad chain_only` until real Osher receipt examples justify selected-store
  extraction.
- Extend `resolveRuntimeReceiptStore` to map `osher_ad` header context to
  chain `אושר עד`.
- Keep Osher out of short-code origin classification until Phase 9 explicitly
  passes.

Runtime rules:

- Global barcode receipt rows can retrieve matching global products across all
  operational chains.
- Osher chain-private rows can retrieve Osher source products only when receipt
  source context is Osher Ad.
- Osher private rows must not match Shufersal, Rami Levy, or Carrefour by source
  code collision.
- Missing context means private-code matches stay blocked, not guessed.

### Phase 9 - Short-Code Candidate Decision

Do not enable Osher short-code matching in the first runtime import unless the
receipt examples prove it is necessary and safe.

If Osher receipt rows print suffix/short codes:

- Run a chain-specific short-code collision report over accepted global Osher
  rows.
- Generate `chain_short_code_candidates` only for unique, unambiguous mappings.
- Keep statuses `active_runtime`, `needs_review`, and `blocked_ambiguous`.
- Add `osher_ad` to targeted short-code runtime only after collision tests pass.

Current targeted short-code SQL allows `shufersal`, `rami_levy`, and
`carrefour`; do not add `osher_ad` until the Osher short-code gate passes:
`web/src/lib/server/mvp-catalog-repository.ts:65-77`.

### Phase 10 - Targeted Runtime Integration

Extend the runtime catalog path without reintroducing full-catalog loading.

Required changes:

- Add Osher chain code to the runtime chain-code allowlist. The current list is
  `7290027600007`, `7290058140886`, and `7290055700007`; preserve all existing
  chains and append `7290103152017`:
  `web/src/lib/server/mvp-catalog-repository.ts:10`.
- Keep exact source-code lookup through receipt candidate codes:
  `web/src/lib/server/mvp-catalog-repository.ts:93-120`.
- Keep per-store latest price selection in the targeted source path:
  `web/src/lib/server/mvp-catalog-repository.ts:155-165`.
- Ensure mixed snapshots do not hide older-but-valid Shufersal/Rami/Carrefour
  rows when Osher has a newer snapshot.
- Ensure the UI store label comes from official store metadata or explicit
  placeholder status, never invented labels.

### Phase 11 - Local Verification Gates

Minimum local verification before calling Osher operational locally:

- Portal login/listing tests with an Osher fixture.
- Filename parser tests for
  `PriceFull7290103152017-001-001-20260627-140501.gz`,
  `PromoFull7290103152017-001-001-20260627-140522.gz`, and
  `Stores7290103152017-000-20260627-080500.xml`.
- UTF-16LE Stores parser test.
- PriceFull parser tests for representative rows and malformed rows.
- PromoFull parser tests for minimum quantity and blocked ambiguous promo rows.
- Store metadata backfill test.
- Pre-import collision report test.
- Import dry-run, write, and verify-only tests.
- Exact global runtime lookup test returning cross-chain candidates.
- Exact Osher private/local code runtime test with Osher context.
- Negative private-code tests without Osher context and across other chains.
- Snapshot regression proving Shufersal, Rami Levy, and Carrefour still return
  prices after Osher import.
- Targeted lookup timing or `EXPLAIN` proving runtime lookup is bounded by
  receipt candidate count, not full catalog size.
- Local no-OCR API smoke using an Osher receipt fixture if available.
- Local browser smoke that splits results into cheaper rows,
  matched-but-not-cheaper rows, and true unmatched rows.

Suggested evidence artifacts:

```text
docs/data/osher-ad-full-catalog-manifest-YYYY-MM-DD.json
docs/data/osher-ad-full-catalog-staging-summary-YYYY-MM-DD.json
docs/data/osher-ad-store-metadata-backfill-YYYY-MM-DD.json
docs/data/osher-ad-source-code-collision-summary-YYYY-MM-DD.json
docs/data/osher-ad-full-catalog-import-dry-run-YYYY-MM-DD.json
docs/data/osher-ad-full-catalog-import-report-YYYY-MM-DD.json
docs/data/osher-ad-full-catalog-import-verify-YYYY-MM-DD.json
docs/data/osher-ad-runtime-targeted-smoke-YYYY-MM-DD.json
docs/data/osher-ad-local-scan-smoke-YYYY-MM-DD.json
```

### Phase 12 - Production Promotion

Only after local gates pass, prepare production promotion.

Required production process:

- Back up Railway Postgres first.
- Produce a compact runtime dump from the local combined DB.
- Include:
  - `chains`
  - `stores`
  - `canonical_products`
  - `source_products`
  - inactive `product_aliases`
  - `store_prices`
  - `chain_short_code_candidates` only if Osher short-code gate passed
  - compact `effective_store_prices`
- Exclude raw `staging_price_rows` and `staging_promo_rows` unless storage and
  FK strategy are explicitly approved.
- If omitted promo staging rows are referenced by effective prices, transform or
  null the FK while preserving customer-facing effective-price status and
  reasons.
- Import to Railway.
- Run `/api/health`.
- Run targeted DB readback for Shufersal, Rami Levy, Carrefour, and Osher.
- Run `/api/scan` smoke on a real receipt.
- Run browser smoke and verify Hebrew RTL result cards show correct store names,
  cheaper rows, matched-not-cheaper rows, true unmatched rows, yearly savings,
  and share action.
- Update `docs/STATUS.md`, `docs/data/INDEX.md`, and production evidence
  artifacts with exact DB counts and live smoke results.

## Acceptance Criteria

- Osher Ad latest public `PriceFull` files are downloaded, cached, and
  reproducible from a manifest.
- The latest Osher `Stores` file is decoded and used for official store names
  and addresses.
- Staging reports explain all selected files, represented stores, rejected rows,
  duplicates, invalid rows, and code-kind splits.
- The pre-import collision report blocks ambiguous or unsupported source codes.
- Accepted global Osher rows are materialized into `source_products`,
  `canonical_products`, `store_prices`, and regular `effective_store_prices`.
- Accepted Osher private rows are searchable only with Osher chain context and
  are not written as `barcode_global` aliases.
- Cross-chain global barcode matching includes Osher alongside Shufersal, Rami
  Levy, and Carrefour.
- Targeted runtime lookup stays bounded by receipt candidate count.
- Existing Shufersal, Rami Levy, and Carrefour runtime smokes do not regress.
- Customer-facing cheaper cards are produced only for exact/approved identity
  with safe comparable receipt price and official current store-price evidence.
- Production promotion, if performed, is backed up, compact, read back, and
  smoke-tested live.

## Risks And Mitigations

- **Filename grammar drift:** persist raw listing manifests and test Osher
  parser fixtures.
- **Sub-chain/store ambiguity:** preserve `SubChainID`; use composite store keys
  if store IDs are not globally unique within Osher.
- **Metadata city codes:** use official names/addresses; keep numeric city as
  raw code unless mapped by an official source.
- **Private-code collisions:** block before runtime import if the current
  `(chain_id, source_item_code)` model cannot represent the data safely.
- **Promo misuse:** regular prices first; promos affect runtime only when
  minimum quantity and unit semantics are safe.
- **Runtime slowdown:** targeted lookup only, with timing or `EXPLAIN` evidence.
- **Mixed-snapshot regression:** verify all existing chains remain visible after
  Osher import.
- **Production storage pressure:** promote compact runtime tables, not raw
  staging archives.

## Stop Conditions

Stop before runtime import if the portal cannot reliably list all latest files,
if `Stores` metadata and `PriceFull` coverage cannot be reconciled, or if
staging cannot explain skipped/duplicate rows. Stop before runtime enablement if
collision reporting finds private-code conflicts the schema cannot represent,
if exact Osher code behavior is not proven, if existing chains regress, or if
any customer-facing cheaper claim depends on fuzzy/name evidence without
evaluator approval.
