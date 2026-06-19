# PRD: Receipt Corpus Broader Source Evidence

## Problem

The OCR receipt corpus has `31` parsed code rows that still lack official source evidence in the current packet. Before importing, enabling aliases, or rerunning release gates, the project needs a broader read-only official source inspection that preserves receipt unit-price context.

## Scope

- Run the existing broader source evidence inspection against `docs/data/receipt-corpus-unit-price-evidence-2026-06-19.json`.
- Inspect bounded current Shufersal and Rami Levy `PriceFull` files.
- Preserve `receipt_line_total`, `receipt_quantity`, and `receipt_unit_price` in candidate receipt rows.
- Produce machine-readable and markdown evidence under `docs/data/`.
- Keep strict capability flags false unless a later controlled-import plan explicitly advances them.

## Out Of Scope

- No DB writes or imports.
- No canonical/source/store-price truth expansion.
- No alias activation.
- No runtime candidate or fuzzy matching enablement.
- No broad live-proof or arbitrary Hebrew receipt support claim.

## Acceptance

- Broader report JSON is parseable.
- Report lists source file counts, item counts, decision buckets, strict candidate count, and capability flags.
- Unit-price evidence survives into broader candidate receipt rows.
- If strict candidates are `0`, controlled import/evaluator/live smoke is skipped and documented.
