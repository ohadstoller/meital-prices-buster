# Receipt Corpus Broader Source Evidence Context

## Goal

Expand the read-only official source inspection for receipt-corpus OCR rows that still lack source evidence after the unit-price hardening slice.

## Inputs

- `docs/data/receipt-corpus-unit-price-evidence-2026-06-19.json`
- `docs/data/receipt-corpus-source-coverage-2026-06-19.json`

## Constraints

- Use official Shufersal/Rami Levy `PriceFull` rows only.
- Preserve receipt unit-price evidence when available.
- Do not write canonical products, source products, aliases, or store prices.
- Do not activate aliases, fuzzy matching, runtime candidates, or live proof.
- Treat chain-private/non-global codes as blocked unless a later runtime scorer gate proves safe.

## Expected Output

- A machine-readable broader source evidence report for the corpus.
- A short docs/data evidence note with counts, decision buckets, and gate status.
- Status update only if project reality changes.
