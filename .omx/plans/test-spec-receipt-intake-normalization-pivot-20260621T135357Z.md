# Test Spec: Receipt Intake Normalization Pivot

## Scope

Test a new receipt-intake normalization layer that runs before product matching. This spec covers row survival, strategy classification, uncertainty warnings, and the adapter bridge into the existing matcher input. It does not enable broad fuzzy matching or clear live MVP gates.

## Unit Tests

- **Normalized contract shape**
  - Given OCR text/layout input, each candidate has `receiptRowId`, `rawName`, optional `receiptCode`, optional `quantity`, optional `unitPrice`, optional `lineTotal`, optional `discount`, `extractionStrategy`, `confidence`, and `warnings`.

- **Inline rows**
  - Existing inline Hebrew rows with code/name/price still produce row candidates and existing parsed line behavior.

- **Multiplier / unit-price rows**
  - Rows like `37.20 ... 8410376037883` plus `12.40 x 3` preserve unit price, quantity, and line total separately.

- **Columnar rows**
  - The Shufersal Online canary text yields many product candidates.
  - Strategy is generic columnar/split, not a Shufersal-specific strategy name.
  - Promo/discount rows are rejected or associated as warnings, not product rows.
  - Uncertain price pairing is marked with a warning and cannot become customer-facing cheaper evidence.

- **Additional layout**
  - At least one existing local/sanitized receipt layout still produces expected inline/exact-code rows after the normalizer is introduced.

## Integration Tests

- `parseHebrewReceiptTextToLines` bridges normalized candidates into `ReceiptLineInput` without changing API routes.
- Runtime matcher treats columnar uncertain prices as blocked and does not show cheaper cards from those rows.
- Existing exact-code and active-alias tests still pass.

## E2E / Smoke Tests

- Local API/browser smoke is not required for the first normalizer commit unless the parser bridge changes API response shape.
- If run, smoke must report parsed rows, located rows, located-but-not-cheaper rows, cheaper findings, and true unmatched rows separately.
- No Railway deploy is part of this slice.

## Observability / Evidence

Produce a sanitized JSON/Markdown evidence artifact with:

- `ocr_tokens_or_lines`
- `normalized_candidates`
- `rejected_non_product_rows`
- `extraction_strategy_counts`
- `exact_code_matched_rows`
- `guarded_name_located_rows`
- `located_but_not_cheaper_rows`
- `customer_facing_cheaper_findings`
- `true_unmatched_rows`

## Acceptance Gate

The slice passes only if the canary no longer collapses to one accepted product row, an additional layout remains healthy, uncertain columnar prices fail closed, and docs/status accurately say this is intake progress rather than arbitrary Hebrew receipt support.
