# Selected-Store Source-Review Decision Inputs

Date: 2026-06-19

Input packet: [`selected-store-source-review-packet-2026-06-19.json`](./selected-store-source-review-packet-2026-06-19.json)

Machine-readable decision input artifact: [`selected-store-source-review-decision-inputs-2026-06-19.json`](./selected-store-source-review-decision-inputs-2026-06-19.json)

## Result

The decision-input artifact is ready for the 14 selected-store source-review candidates from snapshot `23`.

Current counts:

- total candidates: `14`
- pending decision rows: `14`
- approved decision rows: `0`
- rejected decision rows: `0`
- import-eligible rows now: `0`

Every row still has `selected_review_option: null`.

## Allowed Review Options

The artifact preserves the reviewer options from the source-review packet:

- `approve_same_product_metadata_normalization_needed`
- `reject_different_product_or_package`
- `keep_pending_need_external_evidence`

These options are not selected by this artifact. They are future human/source-review inputs only.

## Safety

This slice records no decisions. It does not import canonical products, source products, aliases, store prices, or price refreshes. It does not activate aliases, enable fuzzy matching, run evaluator promotion, OCR receipts, touch Railway, or promote live proof.

## Next Tasks

- Human/source-review must select explicit decisions for the 14 rows.
- A later controlled import slice may consume only approved decisions, and only after store-price refresh rows are materialized and evaluator gates are defined.
- Keep rejected or pending rows out of canonical/source truth.
