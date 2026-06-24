# Backend/OCR/Matching Very Short Consultant Brief

Date: 2026-06-21

## Bottom Line

Meital should accept receipts from many supermarkets, normalize OCR into safe receipt rows, compare those rows against official prices from approved comparison stores, and show a cheaper finding only when product identity and price evidence are source-backed.

## Pipeline

- Import official catalog/price files into staging.
- Normalize official rows into `source_products` and `store_prices`.
- Create `canonical_products` and active `product_aliases` only after safe evidence.
- OCR uploaded receipts and convert OCR output into normalized row candidates.
- Match normalized rows with strict guardrails.
- Return separate states: cheaper found, located but not cheaper, no safe match.

## Canonical Data

- `source_products`: what a chain officially publishes.
- `store_prices`: source-backed price by store.
- `canonical_products`: cross-store product identity, only after safe evidence.
- `product_aliases`: approved runtime identity mappings.
- `product_match_candidates`: offline/evaluator evidence, not runtime truth.

Inactive import/search aliases may help catalog lookup evidence. They are not active user-facing alias truth.

## Parser / Intake

The pivot makes parsing a first-class receipt-intake normalization layer before matching. Matching must not rescue rows the parser dropped.

Target row shape:

```ts
{ receiptRowId, rawName, receiptCode?, quantity?, unitPrice?, lineTotal?, discount?, extractionStrategy, confidence, warnings }
```

Parser responsibilities:

- Preserve OCR text plus layout tokens/blocks, coordinates, confidence, and reading direction.
- Reject headers, payment rows, totals, service rows, and promos as products.
- Parse inline, split, columnar, name-only, weighted, and quantity rows.
- Associate promo/discount rows only when safe, never as standalone products.
- Keep `unitPrice`, `quantity`, and `lineTotal` separate.
- Fail closed when price math, product grouping, or source context is ambiguous.

Example parser output:

```text
rawName="laundry detergent 2L"
receiptCode="7290000000000"
quantity=1
unitPrice=24.90
lineTotal=24.90
extractionStrategy="columnar"
warnings=["nearby-promo-not-applied"]
```

Parser gate: it does not need cheaper findings. It must recover many visible product rows as normalized candidates and report OCR tokens, normalized rows, rejected non-product rows, extraction strategies, located rows, cheaper rows, and true unmatched rows.

## Matching Guardrails

Matching starts only after a normalized row exists. Fuzzy/name matching must not hide parser failures.

Runtime ladder:

1. Exact global barcode match, including safe UPC/EAN equivalents.
2. Chain-private/source code match only with trusted receipt chain/store context.
3. Active exact alias match only when approved and compatible.
4. Guarded runtime candidate only behind explicit flags and evaluator evidence.
5. Otherwise return no safe match.

Hard blockers:

- no broad live fuzzy guessing;
- no runtime candidate when a trustworthy global code should match exactly;
- no private-code match without source/store context;
- no composite/option row treated as one product;
- no ambiguous alias or ambiguous candidate;
- no DB writes, alias promotion, or canonical creation from runtime candidates;
- no customer-facing cheaper card without fresh/source-backed official price evidence.

Runtime candidates may use normalized Hebrew text, token overlap, package size, percent indicators, brand/manufacturer hints, barcode compatibility, score thresholds, and ambiguity checks. They are evaluator-backed candidate matching, not product truth.

Cheaper-card rule: identity must be safe, official price must be comparable and lower, and quantity math must reconcile.

```text
receipt: unit 12.40, quantity 3, line total 37.20
official: unit 9.90
savings: (12.40 - 9.90) * 3 = 7.50
```

If found but not cheaper, report "located but not cheaper" instead of hiding it inside unmatched.

## Pivot From Session 019eea61-aa8d-7941-851c-327e18b5a92c

Before: the MVP lane was drifting toward controlled receipts from the approved stores plus better matching/source coverage.

After: approved stores are only comparison/source-price stores. Receipts can come from many supermarkets and layouts. The first MVP blocker is generic receipt-intake normalization, not smarter fuzzy matching.

Why: a clean Shufersal Online canary had readable OCR with many product names/codes, but the old parser accepted only one product row because product/code/name text was separated from price/quantity/discount columns. Most rows died before matching.

Still valid: official catalog import, source/canonical/alias separation, exact-code-first matching, fail-closed runtime candidates, located-but-not-cheaper reporting, unit-price math, and strict cheaper-card truthfulness.

Changed: parser/intake is now the first release gate; OCR layout geometry matters; Shufersal Online is a regression canary, not a store-specific solution; controlled-store receipts are not enough for MVP readiness; fuzzy scorer tuning waits until intake recall is reasonable.

Next gate: recover many visible product rows from the canary and at least one more layout while keeping product, promo, payment, located, cheaper, and unmatched counters separate.
