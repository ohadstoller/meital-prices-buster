# Live Unknown-Market Columnar Parser Smoke - 2026-06-21

## Scope

This live Railway smoke verifies the deployed columnar OCR parser and receipt
total fix against sanitized receipt id `ignored_local_receipt_021`.

Machine-readable evidence:
[`live-unknown-market-columnar-parser-smoke-2026-06-21.json`](./live-unknown-market-columnar-parser-smoke-2026-06-21.json)

## Result

Railway served `main` commit `a308c401dc0bd71f2e63bb712e7c94aed8bad6b2`
from deployment `dff61fe2-804c-4bae-9460-cb8e869af8df`.

Production DB counts were:

- Canonical products: `10,975`
- Source products: `12,577`
- Store prices: `12,598`

The scan returned:

- Parsed rows: `17`
- Detected receipt total: `582.33`
- Customer-facing cheaper products: `0`
- Located rows: `0`
- True unmatched rows: `17`
- Reasons: `15` `no_seed_source_match`, `1` `invalid_source_code`,
  `1` `composite_or_option_receipt_line`

## Decision

The deployed parser now extracts the columnar unknown-market receipt much
better than the previous live `3`-row result, but matching coverage is still
zero because the extracted rows do not have safe selected-store source
evidence or evaluator-accepted runtime-name candidates.

This smoke moves OCR intake quality and deployment evidence only. It does not
move DB truth import, alias activation, broad fuzzy matching, arbitrary Hebrew
receipt support, or live-proof gates.
