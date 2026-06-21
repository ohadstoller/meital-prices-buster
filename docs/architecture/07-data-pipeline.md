# 07 — Data Pipeline

**Parent:** [00-overview.md](./00-overview.md)
**Status:** Active after backend replan, 2026-06-05

---

## Overview

The pipeline is now split into two paths:

1. **Price ingestion:** load public supermarket data into `source_products`, `stores`, and `store_prices`.
2. **Product identity matching:** create and maintain `canonical_products` and `product_aliases` conservatively.

Runtime scans should only read accepted aliases and current prices. Heavy scraping, normalization, candidate scoring, and review happen offline.

## Source Strategy

Use external projects as ingestion leverage, not as product-identity truth.

| Source | Use | Notes |
|---|---|---|
| Kaggle Israeli supermarkets dataset | Fast first import and broad coverage | Check freshness before relying on it |
| OpenIsraeliSupermarkets `israeli-supermarket-scrapers` | Parser/scraper reference and fallback | Useful for official portal quirks |
| OpenIsraeliSupermarkets `daily-publish-supermarket-data` | Publishing/freshness pattern reference | Useful operational model, not required for v1 |
| OpenIsraeliSupermarkets matching repos | Do not depend on for v1 | Product matching service is not a production-ready dependency |
| Government/chain portals | Official fallback and freshness source | More work, legally authoritative source |

The active MVP path is Kaggle-first for 2 selected chains, with OpenIsraeli/portal fallback if freshness or coverage is insufficient. Broader chain import is an expansion phase after the constrained proof works.

## Import Phases

```text
Download source data
  -> create import_snapshots row
  -> load staging_price_rows
  -> upsert chains and stores
  -> upsert source_products
  -> load store_prices
  -> classify barcode/source code kind
  -> update canonical links where aliases already exist
  -> record row counts, warnings, freshness
```

Imports should be rerunnable. Each import creates a new `import_snapshots` row and should not destroy historical audit metadata.

After each import or alias review batch, update `store_prices.canonical_product_id` from currently active aliases. If an alias is deactivated, conflicted, or waiting for review, clear the denormalized canonical link for affected source products so runtime price comparison cannot use stale identity.

## MVP Proof Scope Guard

Start with the smallest useful live proof:

1. choose exactly 2 launch-proof chains and a selected store subset;
2. seed obvious canonical products before importing broad data;
3. import only the selected chain/store/product slice needed for an end-to-end demo;
4. prove the queryable canonical source of truth can answer matched products from real imported prices;
5. skip Hungarian unless strict deterministic gates already produce small bounded candidate blocks;
6. accept lower match coverage while protecting false-positive discipline.

Expansion sequence:

1. MVP proof: 2 chains, selected stores/products, zero false positives on the demo/gold set.
2. Expansion 1: top 3 chains after import, OCR, and matching gates pass.
3. Expansion 2: top 6 or broader coverage only after freshness, cost, and match-quality evidence supports it.

## Freshness Gate

Before import:

1. Read source snapshot/update date.
2. Compare to current date.
3. Warn if older than 7 days.
4. For production, treat stale data as a degraded state unless the user explicitly accepts a static demo.

`GET /api/health` should expose `latestSnapshotDate`.

## Staging Rules

All external rows first land in `staging_price_rows` with raw JSON preserved. This keeps chain-specific quirks debuggable.

Normalize only after staging:

- trim leading/trailing whitespace,
- collapse repeated spaces,
- normalize common Hebrew punctuation,
- preserve meaningful digits and units,
- convert obvious unit variants (`גרם`, `גר'`, `ג`) to canonical unit forms,
- parse quantity only when unambiguous,
- do not reorder words destructively at ingestion time.

Normalization must be tested with Hebrew examples such as:

- `חלב 3% תנובה 1 ליטר`
- `תנובה חלב 3 אחוז 1 ליטר`
- `קוטג' 5% 250 גרם`
- `קוטג 5 אחוז 250 גר`

## Barcode And Code Classification

Every `source_products.source_item_code` receives a `barcode_kind`:

| Kind | Meaning | Matching behavior |
|---|---|---|
| `global_ean13` | Valid EAN-13, likely global product barcode | Can auto-link across chains when supporting fields agree |
| `chain_private` | Valid-looking but chain/private label or source-specific | Scope to chain; no global auto-link |
| `weighted_internal` | Internal/weighted code, often prefix `2` | Conservative; usually no global identity |
| `invalid` | Fails validation | Never global auto-link |
| `unknown` | Not classified | Needs review or fallback rules |

Do not assume a code is global only because it has 13 digits. Use checksum, prefix patterns, chain behavior, and supporting metadata.

## Canonical Product Creation

Canonical products are created from source products through strict rules:

1. Valid global barcode appears across chains with compatible normalized name, brand, size, and unit.
2. Manual seed list for high-volume products.
3. Reviewed candidate groups from the offline matcher.

Canonical products should not be created from loose text similarity alone.

## Alias Creation

`product_aliases` is the runtime lookup table.

Accepted alias sources:

- source product name mapped to canonical product,
- global barcode mapped to canonical product,
- manually reviewed receipt alias,
- offline-scored candidate that passes strict gates.

An active source product can map to at most one canonical product. If a later import suggests a conflict, create a `product_match_candidates` review item instead of silently changing the alias.

## Candidate Generation

Generate candidate pairs offline, not during user requests.

Candidate blocking:

- same or compatible quantity unit,
- close quantity value,
- compatible pack count,
- same/compatible brand or manufacturer when known,
- same broad category when known,
- trigram similarity on normalized names,
- barcode support when available.

Scoring inputs:

- normalized text similarity,
- token set overlap,
- numeric/percent agreement,
- quantity and unit agreement,
- brand/manufacturer agreement,
- barcode kind,
- category agreement,
- chain/source diversity.

Hard rejection gates:

- different quantity where size matters,
- conflicting percent (`3%` vs `1%`) for dairy,
- conflicting pack count,
- known different brand unless category allows generic equivalence,
- private-label code treated as global,
- same name but different unit basis that would make price comparison misleading.

## Hungarian Algorithm

Hungarian assignment can be used as a bounded offline helper when comparing two small candidate populations, for example two chains within the same category and size bucket.

It should not be the global product identity engine because:

- one canonical product can have many aliases,
- products appear/disappear over time,
- candidate sets are incomplete,
- false one-to-one assignments are worse than leaving items unmatched.

Allowed use:

1. Build small blocks after hard gates.
2. Use cost matrix from the scorer.
3. Accept only assignments above the auto-accept threshold.
4. Send ambiguous assignments to review.
5. Never force a full assignment if no safe match exists.

## Gold Set

Before the MVP proof, create a hand-labeled MVP set:

- 40-60 common products from the selected 2 chains,
- receipt-name variants from the selected demo receipts,
- obvious positives and near-miss negatives,
- size/unit/percent conflicts that must remain unmatched.

Before broader production matching, expand the hand-labeled gold set:

- 100-200 common supermarket products,
- examples across selected expansion chains,
- positive matches,
- near-miss negatives,
- Hebrew ordering/spelling variants,
- size/unit conflicts,
- private-label and weighted products.

Evaluation priorities:

1. False positives must stay under the target, ideally 1-2%.
2. Coverage/false negatives improve iteratively after precision is safe.
3. Every auto-accepted rule must be explainable with logged reasons.

## Runtime Lookup

Runtime scan matching reads only:

- active aliases,
- canonical products,
- current prices,
- insights.

Runtime does not:

- create canonical products,
- auto-accept new aliases,
- run global assignment,
- let an LLM decide identity,
- compare prices for unmatched products.

Receipt aliases that fail matching can be counted in aggregate for future tuning.

## Insight Bank Loader

Insight rows should target canonical products where possible.

Supported input fields:

```csv
canonical_product_id,product_name,barcode,category,insight_text,reason_category
```

Load strategy:

1. Prefer `canonical_product_id`.
2. Fall back to accepted global barcode alias.
3. Fall back to manual review by normalized name/category.
4. Do not attach insight text to uncertain fuzzy matches.

## Suggested Scripts

```text
scripts/
  import-price-data.ts          # Kaggle/OpenIsraeli/portal import into staging/source/prices
  normalize-product-names.ts    # shared normalizer tests and utilities
  classify-product-codes.ts     # barcode_kind classifier
  generate-match-candidates.ts  # offline scoring into product_match_candidates
  accept-reviewed-aliases.ts    # review output -> product_aliases
  evaluate-match-gold-set.ts    # false-positive/coverage report
  load-insights.ts              # client insight bank
```

Implementation can combine scripts at first, but these phases should stay visible in code and logs.

## Acceptance Criteria

- Import creates `import_snapshots` and preserves row-count warnings.
- MVP import is limited to 2 selected chains and the chosen store/product proof slice.
- Source item codes are unique only inside a chain.
- `source_products`, `canonical_products`, `product_aliases`, and `store_prices` are all populated in the expected order.
- Gold-set evaluation reports false positives separately from coverage.
- MVP proof reaches zero false positives on its constrained demo/gold set before broad import work.
- Runtime APIs can answer scans using aliases without running offline matching.
- Unmatched products stay unmatched until a safe alias exists.
