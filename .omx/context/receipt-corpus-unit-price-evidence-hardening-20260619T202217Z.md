# Receipt Corpus Unit-Price Evidence Hardening Context

## Goal

Harden the broad local OCR corpus smoke output before using it for broader source coverage or import decisions.

## Why

The current corpus report preserves a sanitized line total, but not the parsed receipt quantity or unit price. That is not enough for safe cheaper-evidence decisions because receipt rows such as `12.40 x 3` can otherwise be confused with a `37.20` unit price.

## Constraints

- Preserve sanitized output boundaries: no raw OCR text, receipt filenames, receipt paths, or secrets.
- Keep the slice read-only: no DB writes, imports, alias activation, fuzzy matching, or live-proof promotion.
- Keep existing `line_total` output compatible while adding explicit unit-price fields.

## Expected Output

- Corpus parsed rows include `receipt_line_total`, `receipt_quantity`, and `receipt_unit_price` when the API exposes them.
- Aggregate parsed-row shape counts rows with unit-price evidence.
- Tests prove subtotal rows preserve `37.20`, `3`, and `12.40`.
