# Full Selected-Store Runtime Source/Search Pivot - 2026-06-20

## Decision

Use the existing `source_products` and `store_prices` tables as the runtime
source/search substrate for full official selected-store exact-code lookup.

Do not create a separate runtime search table yet.

## Scope Clarification

There are two scopes that must stay separate:

1. **Selected-store full catalog source/search substrate**
   - Shufersal `179`
   - Rami Levy `055`
   - This is the base catalog-expansion lane.

2. **Approved evidence store set for current exact-code cheaper findings**
   - Shufersal `179`
   - Rami Levy `055`
   - Rami Levy broader proof store `001`
   - Rami Levy broader proof store `005`
   - This can support customer-facing exact-code cheaper findings only when
     official source rows, imported source/product/price rows, strict cheaper
     unit-price evidence, and smoke evidence exist.

This pivot does not claim arbitrary-market search or arbitrary Hebrew receipt
support.

## Current Evidence

- Selected-store catalog-search planner:
  [`selected-store-catalog-search-import-plan-2026-06-19.md`](./selected-store-catalog-search-import-plan-2026-06-19.md)
- Controlled local catalog-search import:
  [`selected-store-catalog-search-import-local-2026-06-19.md`](./selected-store-catalog-search-import-local-2026-06-19.md)
- Expanded-catalog readiness:
  [`expanded-catalog-readiness-2026-06-19.md`](./expanded-catalog-readiness-2026-06-19.md)
- Local expanded-catalog OCR/browser diagnostic:
  [`local-expanded-catalog-ocr-browser-smoke-2026-06-19.md`](./local-expanded-catalog-ocr-browser-smoke-2026-06-19.md)
- Broader proof-store policy:
  [`broader-proof-store-policy-2026-06-19.md`](./broader-proof-store-policy-2026-06-19.md)
- Runtime matching foundation:
  [`full-catalog-runtime-matching-foundation-2026-06-19.md`](./full-catalog-runtime-matching-foundation-2026-06-19.md)
- Fresh imported-catalog fixture evidence:
  [`imported-catalog-evidence-source-2026-06-20.md`](./imported-catalog-evidence-source-2026-06-20.md)

## What Changes In The Next Work

The next strict execution slice should not rebuild expanded readiness from
scratch. That report already exists and returns
`blocked_valid_expanded_catalog_readiness`.

The next work is to define and implement the promotion contract from diagnostic
readiness to runtime exact-code eligibility:

- diagnostic-only;
- local runtime exact-code eligible;
- live runtime exact-code eligible;
- customer-facing cheaper eligible;
- blocked.

## Guardrails

- Exact source/global-code lookup first.
- Approved active aliases second.
- Runtime candidate/name scorer only after exact lookup misses, only behind
  explicit flags, and only for no-code or accepted chain-private rows.
- Invalid barcode-shaped codes and conflicting global barcodes stay blocked.
- Equal, more-expensive, stale, ambiguous, or wrong-canonical hits must not
  become customer-facing cheaper findings.
- Active imported aliases remain inactive unless a separate alias evaluator
  gate approves them.
- Fuzzy matching remains disabled by default.

## Current Status

Planning complete for the pivot. Implementation is still open.

Next recommended lane: Strict Ralph execution for promotion contract, runtime
exact-code/API behavior, evaluator/readiness updates, local smoke, docs/status,
and verification.

## 2026-06-22 Rami Levy Coverage Uplift Addendum

The live audit for `receipts/רמי-לוי-2.jpg` is now documented in
[`rami-levy-coverage-uplift-audit-2026-06-22.md`](./rami-levy-coverage-uplift-audit-2026-06-22.md).

The audit keeps the same pivot direction but makes the next strict slice more
specific:

- fix or prove exact-code comparison-price gaps first;
- classify exact-code source misses against official Shufersal/Rami Levy rows;
- normalize duplicate, promotion, discount, and customer-summary receipt rows;
- evaluate guarded name/package candidates only for missing-code rows after
  exact-code lookup is exhausted.

This is a broad Rami Levy coverage improvement path, not a receipt-specific
manual product-entry task. Customer-facing cheaper evidence remains limited to
safe identity plus strictly cheaper official comparison-store prices.
