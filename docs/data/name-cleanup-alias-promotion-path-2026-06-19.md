# Name Cleanup Alias Promotion Path - 2026-06-19

## Result

The receipt-label and imported-catalog alias path was tightened without enabling runtime fuzzy matching or writing aliases to Postgres.

## What Changed

- OCR/parser labels now strip promotion/coupon noise from private-code rows.
- OCR/parser labels can use adjacent Hebrew text when Google Vision splits a product name away from a code/price row.
- Product-name normalization now separates compressed Hebrew/number/unit tokens such as `פ.זמן108ג` into safer review text.
- Source-backed alias candidate generation recomputes normalized names from official source item names at report time, so stale staging normalizations do not hide current parser/normalizer behavior.
- Review follow-up now records parser name provenance: adjacent OCR names remain audit/display hints only and are not used as alias evidence unless the receipt name source is inline/manual.
- Runtime active-alias matching now fails closed on code-bearing receipt rows unless the approved alias source row has the same normalized source code.
- Summary/share UI wording now describes savings as cheaper evidence found by Meital, not as a global optimum claim.

## Evidence

- Candidate report: [`source-backed-alias-candidates-name-cleanup-2026-06-19.json`](./source-backed-alias-candidates-name-cleanup-2026-06-19.json)
- Supplemental source/gold review: [`source-backed-alias-gold-review-name-cleanup-2026-06-19.json`](./source-backed-alias-gold-review-name-cleanup-2026-06-19.json)
- Promotion gate: [`alias-promotion-gate-name-cleanup-2026-06-19.json`](./alias-promotion-gate-name-cleanup-2026-06-19.json)
- Activation dry-run: [`approved-alias-activation-name-cleanup-dry-run-2026-06-19.json`](./approved-alias-activation-name-cleanup-dry-run-2026-06-19.json)

## Counts

- Source-backed receipt rows considered: 9
- Review-only candidates selected: 2
- Evaluator-eligible candidates: 2
- Promotion candidates after supplemental review: 2
- False positives: 0
- Wrong-canonical matches: 0
- Ambiguous aliases: 0
- DB writes: 0

## Candidate Decisions

| Candidate | Decision |
| --- | --- |
| Cocoa Pebbles `884912129512` | Source-reviewed exact-alias candidate remains approved for the separate activation path. |
| Pesek Zman `7290119373048` | Source-reviewed exact-alias candidate is now eligible for the separate activation path after parser/name cleanup and supplemental review. |

## Boundaries

- Runtime fuzzy matching remains disabled.
- No aliases were activated in this slice.
- No canonical/source/store-price rows were written.
- Adjacent OCR names are not promotion evidence; they are retained only for audit/display.
- Active aliases remain exact and code-compatible when the OCR row has a source code.
- Broad arbitrary Hebrew receipt support remains blocked.
- Live proof is not promoted by this report; activation/evaluator/live smoke must run in a separate strict write/release slice.
