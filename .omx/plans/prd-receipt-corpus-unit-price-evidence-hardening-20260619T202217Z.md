# PRD: Receipt Corpus Unit-Price Evidence Hardening

## Problem

Broader receipt-corpus source coverage should not infer cheaper evidence from receipt subtotals. The current `live-ocr-corpus-smoke` parsed-row diagnostics only expose `line_total`, so downstream read-only evidence can miss whether a value is a subtotal or a comparable unit price.

## Scope

Update `web/scripts/ocr/live-ocr-corpus-smoke.mjs` and its static tests to preserve sanitized receipt price structure:

- `line_total`: backward-compatible effective paid amount.
- `receipt_line_total`: parsed receipt subtotal when available.
- `receipt_quantity`: parsed quantity when available.
- `receipt_unit_price`: parsed comparable unit price when available.
- aggregate and per-scan parsed-row shape counters for rows with receipt line total, quantity, and unit price.

## Out Of Scope

- No OCR parser changes.
- No source coverage/import decisions.
- No database writes.
- No alias activation.
- No fuzzy/runtime candidate enablement.
- No live proof promotion.

## Acceptance

- Existing corpus smoke behavior stays sanitized.
- `--include-parsed-rows` output includes unit-price fields for matched and unmatched rows.
- Static tests prove a subtotal row keeps `receipt_line_total=37.20`, `receipt_quantity=3`, `receipt_unit_price=12.40`.
- Targeted tests pass.
