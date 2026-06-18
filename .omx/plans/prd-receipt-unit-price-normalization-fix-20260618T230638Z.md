# PRD - Receipt Unit-Price Normalization Fix

## Intent

Fix customer-facing savings evidence for receipt rows where OCR/parser output includes a line total plus a quantity multiplication fragment, for example `37.20 ... 8410376037883` with `12.40 X 3`.

## Problem

The current controlled OCR flow can compare a receipt line total (`37.20`) against a comparison-store unit price (`11.90`). That overstates savings when the customer bought multiple units.

## Product Rule

Meital may show a cheaper finding only when the comparable store unit price is strictly lower than the receipt unit price for the same product identity.

Line totals are still used for receipt totals and matched/unmatched totals. Savings are calculated from unit-price delta times receipt quantity.

## Required Behavior

- Parse multiplication fragments such as `12.40 X 3`, `20.90 X 2`, and `5.35 X 2`.
- Carry structured fields through the scan result:
  - receipt line total,
  - receipt unit price,
  - receipt quantity,
  - comparable receipt unit price.
- Runtime matching/comparison must use the comparable receipt unit price for cheaper evidence.
- Summary math must use line-total values for receipt totals and matched totals.
- UI must not cross out a line total as though it were a unit price.
- Ambiguous quantity evidence must fail closed.

## In Scope

- OCR Hebrew receipt parser quantity handling.
- Runtime matcher input and product response shape.
- API/session persistence for normalized price fields.
- Product card/share rendering where needed.
- Targeted tests and local/live OCR browser smoke evidence.

## Out of Scope

- New catalog imports.
- Alias activation.
- Runtime fuzzy matching.
- Source-of-truth identity rule changes.
- Broad arbitrary Hebrew receipt support.
- Broad live-proof gate promotion.

## Acceptance

- `8410376037883` normalizes to line total `37.20`, quantity `3`, unit price `12.40`.
- Official comparison price `11.90` produces per-unit saving `0.50` and line saving `1.50`.
- Local OCR browser smoke no longer displays `37.20` crossed against `11.90` as a unit comparison.
- Live smoke is rerun after deploy before the fix is marked complete.

## Implementation Evidence

- Local API evidence: `docs/data/local-receipt-unit-price-normalization-api-evidence-2026-06-19.json`
- Local mocks-off browser smoke: `docs/data/local-receipt-unit-price-normalization-browser-smoke-2026-06-19.json`
- Result note: `docs/data/receipt-unit-price-normalization-fix-2026-06-19.md`

The local implementation satisfies the unit-price comparison rule and keeps broad OCR/live-proof gates blocked. Live Railway smoke remains the post-deploy completion gate.
