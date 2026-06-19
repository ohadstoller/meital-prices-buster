# OCR Code-Miss Source Coverage Probe - 2026-06-19

## Outcome

The code-bearing OCR miss probe found no new safe import candidates for
customer-facing cheaper evidence.

This is a read-only follow-up to the name-only corpus filter. It inspected OCR
rows that already have a parsed source code but still returned
`no_seed_source_match`.

## Evidence

- Machine-readable probe:
  [`ocr-code-miss-source-coverage-probe-2026-06-19.json`](./ocr-code-miss-source-coverage-probe-2026-06-19.json)
- Corpus input:
  [`ocr-name-only-runtime-feed-corpus-coverage-after-filter-2026-06-19.json`](./ocr-name-only-runtime-feed-corpus-coverage-after-filter-2026-06-19.json)

Read-only query summary:

- `no_seed_source_match` rows inspected: `34`
- unique codes inspected: `26`
- selected-store staging exact-code hits: `2`
- imported source-truth hits for those codes: `0`
- selected-store codes with no staging hit: `24`

The two selected-store staging hits are:

| Code | Receipt label | Official selected-store row | Decision |
| --- | --- | --- | --- |
| `7290000189192` | `סופר מטלית מטליות` | Shufersal `179`, `ניקול מגבת רב שימושית`, `24.90` | Blocked: one-store-only and not cheaper than the receipt line `15.90`. |
| `7290016272796` | `נייר טואלט רמי לו` | Rami Levy `055`, `נייר טואלט רמי לוי 3`, `29.90` | Blocked: one-store-only and equal to the receipt line `29.90`. |

## Decision

Do not import or promote these rows in this slice.

The exact-code evidence is real, but it does not create a customer-facing
cheaper finding. Importing it now would expand catalog rows without improving
the current OCR proof and without solving alias/name coverage.

## Boundaries

- No DB writes.
- No canonical/source/store-price promotion.
- No alias activation.
- No fuzzy matching activation.
- No live-proof promotion.
- No arbitrary receipt support claim.

## Next Gate

If the next priority is "more receipt matches in the demo", continue with
source-backed rows that can produce strictly cheaper evidence. If the next
priority is "full selected-store catalog searchability", the next slice should
shift from cheaper-proof import to a broader catalog-search expansion policy and
its evaluator/readiness gates.
