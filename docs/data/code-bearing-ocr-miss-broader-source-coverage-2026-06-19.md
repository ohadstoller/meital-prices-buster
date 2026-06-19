# Code-Bearing OCR Miss Broader Source Coverage — 2026-06-19

Machine-readable evidence: [`code-bearing-ocr-miss-broader-source-coverage-2026-06-19.json`](./code-bearing-ocr-miss-broader-source-coverage-2026-06-19.json)

## Result

Status: `blocked_valid_no_new_code_bearing_cheaper_candidates`

The remaining code-bearing misses in the controlled Rami Levy receipt were reclassified under the approved evidence-store-set policy.

Current receipt status remains:

- customer-facing cheaper rows: `3`
- unmatched or filtered rows: `4`
- remaining `no_seed_source_match` rows: `2`
- new customer-facing cheaper candidates: `0`

## Rows Reviewed

| Code | OCR label | Receipt price | Official source rows | Cheapest official price | Decision |
| --- | --- | ---: | ---: | ---: | --- |
| `7290000189192` | `סופר מטלית מטליות` | `15.90` | `21` | `15.90` | blocked: not strictly cheaper |
| `7290016272796` | `נייר טואלט רמי לו` | `29.90` | `11` | `29.90` | blocked: not strictly cheaper |

Both rows have official broader source evidence, but neither can produce a cheaper finding because the cheapest official source price equals the receipt price.

## Decision

No import, matcher change, or live-smoke rerun is useful from this slice. The current live proof should stay at `3` matched cheaper products and `4` unmatched/filtered rows.

## Gates Kept Closed

- No DB writes.
- No canonical/source/store-price import.
- No alias activation.
- No fuzzy matching.
- No runtime candidate matching.
- No broad live-proof promotion.
- No arbitrary Hebrew receipt support claim.

## Next Tasks

1. Extend source coverage beyond the current controlled receipt if broader catalog coverage is the priority.
2. Add more labeled receipt fixtures before relaxing no-code/name-only runtime matching.
3. Keep browser/live smoke reruns for slices that change runtime behavior or add new safe evidence.
