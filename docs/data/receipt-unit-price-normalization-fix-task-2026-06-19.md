# Receipt Unit-Price Normalization Fix Task - 2026-06-19

## Completion Update

Implemented locally on 2026-06-19. Evidence is documented in [`receipt-unit-price-normalization-fix-2026-06-19.md`](./receipt-unit-price-normalization-fix-2026-06-19.md), with API proof in [`local-receipt-unit-price-normalization-api-evidence-2026-06-19.json`](./local-receipt-unit-price-normalization-api-evidence-2026-06-19.json) and mocks-off browser proof in [`local-receipt-unit-price-normalization-browser-smoke-2026-06-19.json`](./local-receipt-unit-price-normalization-browser-smoke-2026-06-19.json).

The old `2` matched / `6` unmatched controlled-smoke evidence is superseded for demo purposes. The corrected local evidence is `1` matched cheaper row and `7` unmatched/filtered rows, with `8410376037883` producing a `1.50` line saving rather than a `25.30` line-total/unit-price mismatch.

## Problem

The controlled Rami Levy OCR fixture surfaced a customer-facing savings bug for source code `8410376037883`.

The receipt row shows:

```text
37.20 ... 8410376037883
12.40 X 3
```

The customer bought 3 units at `12.40` each, for a receipt line total of `37.20`. The current comparison evidence can treat `37.20` as the comparable product price and compare it to a store unit price such as `11.90`, creating a false large savings claim.

Correct comparison semantics:

- receipt line total: `37.20`
- receipt quantity: `3`
- receipt unit price: `12.40`
- comparison store unit price: `11.90`
- per-unit saving: `0.50`
- receipt-line saving: `1.50`

## Decision

Customer-facing cheaper evidence must compare unit price to unit price. Receipt totals remain useful for matched/unmatched receipt totals, but they must not be used as the comparable product price when a quantity/unit-price fragment is present.

## Required Fix

Implement a strict receipt price normalization slice that:

1. Parses multiplication fragments such as `12.40 X 3`, `20.90 X 2`, and `5.35 X 2`.
2. Adds or preserves structured receipt-line fields for:
   - `receiptLineTotal`
   - `receiptUnitPrice`
   - `receiptQuantity`
   - `receiptComparableUnitPrice`
3. Compares official store prices against `receiptComparableUnitPrice`, not `receiptLineTotal`.
4. Computes savings as `(receiptComparableUnitPrice - cheapestStoreUnitPrice) * receiptQuantity`.
5. Fails closed when quantity/unit-price parsing is uncertain, instead of producing a dramatic cheaper finding from a line total.
6. Updates UI copy/card fields so the receipt side is understandable: unit price, quantity, and total saving must be distinct.

## Acceptance Criteria

- The fixture row for `8410376037883` normalizes to quantity `3`, unit price `12.40`, and line total `37.20`.
- The comparison against Rami Levy `11.90` produces a per-unit saving of `0.50` and line saving of `1.50`.
- The UI no longer crosses out `37.20` as if it were a unit price against `11.90`.
- Matched-only totals remain line-total based, while price-comparison deltas are unit-price based.
- Rows with ambiguous multiplication evidence are unmatched or blocked for cheaper-claim purposes.
- Local and live OCR/browser smokes are rerun on the Rami Levy fixture before this gate is marked done.

## Scope

This task may touch OCR parsing, runtime matcher input types, API response fields, session persistence, share/card rendering, and tests needed to prove the corrected semantics.

This task must not:

- import new catalog rows,
- activate aliases,
- enable runtime fuzzy matching,
- change source-of-truth identity gates,
- claim broad arbitrary Hebrew receipt support,
- clear broad live-proof gates.

## Recommended Lane

Strict lane.

Recommended process: one focused plan for receipt quantity/unit-price normalization, implement parser/API/runtime/UI changes, run targeted parser/runtime/API/UI tests, run local OCR/browser smoke, deploy only after tests pass, then run live OCR/browser smoke.
