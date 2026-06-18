# Test Spec - Receipt Unit-Price Normalization Fix

## Required Test Coverage

### Parser

- Parses `12.40 X 3` attached to the previous product row as quantity `3` and unit price `12.40`.
- Preserves the product row line total `37.20`.
- Handles `20.90 X 2` and `5.35 X 2` without treating the unit price as the line total.
- Blocks or marks uncertain rows when multiplication fragments cannot be paired safely.

### Runtime/API

- Uses receipt unit price for cheaper comparison.
- Uses receipt line total for matched receipt totals.
- Computes line savings as unit-price delta multiplied by quantity.
- Keeps non-cheaper and uncertain rows out of customer-facing cheaper findings.

### UI/Share

- Product cards distinguish receipt unit price from quantity and line total.
- The controlled cookies row must not show `37.20` crossed out against `11.90`.
- Share output remains valid and does not overstate savings.

### Smoke

- Local mocks-off OCR/browser smoke with `receipts/receipt-sample-20260610-05-rami-levy-long-327.jpg`.
- Live OCR/browser smoke after deploy if local tests pass.

## Verified Locally

- Targeted parser/runtime/API/UI suite passed with `39` tests.
- Local mocks-off OCR/browser smoke passed with `1` matched cheaper row, `7` unmatched/filtered rows, and share PNG rendering.
- API evidence proves `8410376037883` uses receipt unit price `12.40`, quantity `3`, fair unit price `11.90`, fair line total `35.70`, and saving `1.50`.

## Non-Goals

- Do not import catalog rows.
- Do not activate aliases.
- Do not enable fuzzy matching.
- Do not clear broad OCR/live-proof gates.
