# Receipt Corpus Unit-Price Source Coverage — 2026-06-19

Machine-readable evidence:

- [`receipt-corpus-unit-price-evidence-2026-06-19.json`](./receipt-corpus-unit-price-evidence-2026-06-19.json)
- [`receipt-corpus-source-coverage-2026-06-19.json`](./receipt-corpus-source-coverage-2026-06-19.json)

## Result

Status: `blocked_valid_no_new_strict_source_candidates`

The live OCR corpus smoke now preserves sanitized unit-price structure for parsed rows:

- `line_total`
- `receipt_line_total`
- `receipt_quantity`
- `receipt_unit_price`

This keeps broader source-coverage decisions from confusing receipt subtotals such as `37.20` with unit prices such as `12.40 x 3`.

## Corpus Evidence

The live corpus run uploaded `23` ignored local receipt images against the deployed app.

Current aggregate:

- parsed rows: `39`
- rows with code: `39`
- rows with receipt quantity: `4`
- rows with receipt unit price: `4`
- matched cheaper rows: `3`
- unmatched rows: `36`

The unit-price rows include the known quantity cases from the controlled Rami Levy receipt, including the cookies row where `37.20` is the line total, `3` is the quantity, and `12.40` is the unit price.

## Source-Coverage Decision

The corpus source-coverage report consumes the sanitized corpus and the existing official source-backed evidence packet.

Current result:

- source-backed rows: `8`
- already customer-facing cheaper rows: `3`
- new strict source candidates: `0`
- source-backed rows not cheaper: `5`
- rows without official source evidence in the current packet: `31`
- unit-price-evidence blocked rows: `0`

No controlled import/evaluator/live-smoke step is justified from this slice because there are no new strict source candidates.

## Gates Kept Closed

- No DB writes.
- No canonical/source/store-price import.
- No alias activation.
- No runtime candidate enablement.
- No fuzzy matching.
- No live-proof promotion.
- No arbitrary Hebrew receipt support claim.

## Next Tasks

1. Expand official source evidence for the `31` parsed code rows that still lack source evidence in the current packet.
2. Keep unit-price/subtotal fields as required input for any future broader import decision.
3. Rerun controlled import/evaluator/live smoke only if a later source-coverage slice finds new strict cheaper evidence.
