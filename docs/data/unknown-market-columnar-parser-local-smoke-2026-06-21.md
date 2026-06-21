# Unknown-Market Columnar Parser Local Smoke - 2026-06-21

## Scope

This local smoke reruns sanitized receipt id `ignored_local_receipt_021`
after the OCR parser learned to handle a conservative columnar shape:
an equal-length block of product/source-code rows followed by an
equal-length block of standalone price rows.

The raw OCR text and raw receipt path stay uncommitted.

## Result

Machine-readable evidence:
[`unknown-market-columnar-parser-local-smoke-2026-06-21.json`](./unknown-market-columnar-parser-local-smoke-2026-06-21.json)

Local full-catalog DB counts were:

- Canonical products: `10,909`
- Source products: `12,512`
- Store prices: `12,511`

Before this parser slice, the latest live expanded-DB smoke accepted `3`
rows and detected receipt total `14.99`.

After this local parser slice:

- Parsed rows: `17`
- Inline rows: `3`
- Columnar rows: `14`
- Detected receipt total: `582.33`
- Located rows: `0`
- True unmatched rows: `17`
- Unmatched reasons: `15` `no_seed_source_match`, `1`
  `invalid_source_code`, `1` `composite_or_option_receipt_line`

## Decision

This improves OCR intake coverage for the unknown-market receipt, but it
does not improve safe matching yet.

The remaining blocker is source/matching evidence: the newly extracted rows
are still unknown-market private/global-code misses without selected-store
source truth or evaluator-accepted runtime-name candidates.

No DB truth import, alias activation, broad fuzzy matching, arbitrary Hebrew
receipt claim, or live-proof gate moved.
