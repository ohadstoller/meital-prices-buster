# Receipt-Overlap Single-Store Exact-Code Policy - 2026-06-19

## Decision

User-facing cheaper findings do not require the same product to appear in both selected proof stores. They require:

1. conservative product identity evidence,
2. at least one official comparison-store price,
3. the official price must be strictly cheaper than the receipt line price.

For this batch, one-store exact-code evidence is only surfaced as review evidence. It does not write canonical/source/store-price rows, activate aliases, enable fuzzy matching, or promote OCR live proof.

## Current Evidence

Machine-readable gap report: [`receipt-overlap-gap-single-store-policy-2026-06-19.json`](./receipt-overlap-gap-single-store-policy-2026-06-19.json)

- Reviewed receipt-overlap gaps: `3`
- One-store exact-code cheaper candidates: `1`
- Two-selected-store barcode-compatible candidates: `0`
- Canonical/source expansion candidates: `0`
- Alias activation candidates: `0`

## Candidate

| Receipt code | OCR label | Receipt price | Official selected-store price | Savings | Status |
| --- | --- | ---: | ---: | ---: | --- |
| `8410376037883` | `עוגיות שוקולד ציפ` | `37.20` | Rami Levy `055`: `11.90` | `25.30` | review-only future exact-code import candidate |

The other two traceable gaps are not strictly cheaper:

- `7290000189192`: receipt `15.90`, Shufersal `179` official price `24.90`.
- `7290016272796`: receipt `29.90`, Rami Levy `055` official price `29.90`.

## Alias Boundary

This policy does not make one-store rows valid active aliases. Alias/name matching still requires source/gold review, evaluator proof, zero false positives, zero wrong-canonical matches, and no ambiguous normalized aliases.

## Handoff

Next implementation slice, if approved, should be a controlled exact-code import/evaluator slice for `8410376037883` only. It should import official source/store-price truth from the selected-store source row, rerun the DB evaluator, and then rerun OCR/browser E2E. It should not activate any name aliases from this row unless a separate alias gate clears.

