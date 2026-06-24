# Backend/OCR/Matching Summary For Consultant

**Date:** 2026-06-21  
**Purpose:** Short brief for reviewing Meital's backend data logic.

## One-Sentence Summary

Meital uses official supermarket source rows plus conservative deterministic matching to find cheaper receipt items, preferring missed matches over false product or price claims.

## Core Flow

```text
Official price files
  -> staging_price_rows
  -> source_products + store_prices
  -> canonical_products + aliases only when safe

Receipt image
  -> Google Vision OCR
  -> conservative Hebrew parser
  -> exact code match
  -> active alias match
  -> guarded runtime candidate match
  -> unmatched if still uncertain
```

## Main Data Model

- `source_products`: what a chain/source publishes.
- `canonical_products`: Meital's trusted comparable product identity.
- `product_aliases`: accepted mappings into canonical identity.
- `store_prices`: official selected-store prices by source product/snapshot.
- `import_snapshots` + `staging_price_rows`: audit and raw import evidence.

The old model where `item_code` is globally unique is intentionally rejected.

## Import Logic

The selected-store import stages official price rows, normalizes names/units, classifies codes, and writes searchable source/canonical/price rows only under strict rules.

Recent production materialization expanded exact-code search coverage to:

- `10,975` canonical products;
- `12,577` source products;
- `12,598` store prices;
- `0` active aliases written;
- fuzzy matching still disabled.

## OCR/Parser Logic

Google Vision OCR is used behind explicit env flags. The parser extracts bounded receipt rows:

- Hebrew product text;
- optional source/global code;
- line total;
- unit price and quantity when a multiplier like `12.40 X 3` reconciles;
- sanitized header context only when allowed.

It ignores payment/summary/service lines, handles conservative columnar rows, drops duplicate unit-price fragments, and keeps ambiguous rows unmatched.

Review gap: architecture requires magic-byte upload validation and EXIF stripping. Current code found during this review enforces size/MIME guards; magic-byte/EXIF parity should be verified before broad release.

## Matching Guardrails

Runtime matching order:

1. Exact source/global code, including valid UPC/EAN equivalents.
2. Active exact alias.
3. Guarded runtime candidate scorer.
4. Unmatched.

Runtime candidates use token, package, percent, brand/manufacturer, barcode, score, and ambiguity gates. They never write DB rows or persist aliases.

False-positive policy:

- target `0` false positives for enabled runtime rules;
- wrong-canonical matches must be `0`;
- false negatives are acceptable and reported separately.

## Pricing Rule

Only strictly cheaper official prices create customer-facing cheaper cards.

Example:

```text
receipt: 12.40 X 3 = 37.20
official unit price: 11.90
fair total: 11.90 * 3 = 35.70
saving: 1.50
```

The system explicitly avoids the wrong comparison `37.20 - 11.90`.

## Current Evidence

Controlled Rami Levy receipt after fixes/materialization:

- `7` located rows live;
- `3` customer-facing cheaper findings;
- `4` located but not cheaper;
- `0` true unmatched.

Aggregate corpus gate still blocked:

- `31` accepted parsed rows;
- `11` located/matched rows;
- `4` customer-facing cheaper rows;
- `7` matched but not cheaper;
- `20` true unmatched;
- `35.48%` match rate vs `60%` target.

## Consultant Review Questions

1. Is using inactive barcode aliases for searchable import identity the right modeling choice?
2. Are runtime candidate scorer thresholds strict enough for OCR-noisy Hebrew groceries?
3. Should guarded runtime candidates count as "located but not cheaper" before cheaper-card eligibility?
4. Is selected-store proof scope the right MVP boundary?
5. Does the upload privacy path fully satisfy magic-byte and metadata-stripping requirements?
6. Are official `price` versus `unit_price` fields used correctly for packaged, weighted, and multi-quantity rows?

## Key Files

- Full report: `docs/backend-ocr-matching-consultant-report-2026-06-21.md`
- Runtime matcher: `web/src/lib/backend/runtime-matcher.ts`
- OCR parser: `web/src/lib/server/ocr/parse-hebrew-receipt.ts`
- Runtime scorer: `web/src/lib/product-identity/runtime-candidate-scorer.ts`
- Import script: `web/scripts/db/import-selected-store-catalog-search.mjs`
- Status: `docs/STATUS.md`
