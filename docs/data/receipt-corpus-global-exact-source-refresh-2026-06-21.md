# Receipt Corpus Global Exact-Source Refresh - 2026-06-21

Machine-readable evidence:

- [`receipt-corpus-broader-source-evidence-refresh-2026-06-21.json`](./receipt-corpus-broader-source-evidence-refresh-2026-06-21.json)
- [`receipt-corpus-global-exact-source-decision-refresh-2026-06-21.json`](./receipt-corpus-global-exact-source-decision-refresh-2026-06-21.json)

## Result

Status: `blocked_no_global_exact_import_candidates`.

This refresh reran the broader official `PriceFull` evidence inspection against
the post source-backed located-only import corpus, using a larger live official
sample than the previous exact-code decision.

- Shufersal files inspected: `60`
- Shufersal source rows inspected: `390,554`
- Rami Levy files inspected: `60`
- Rami Levy source rows inspected: `533,171`
- Snapshot date: `2026-06-21`
- Manual receipt-code entry used: `false`
- Strict import candidate codes: `0`

## Exact-Global Misses

The latest unmatched-cluster report has `5` exact-global receipt-row instances
across `4` unique codes. None are found in the refreshed broader official
source sample:

| Code | Receipt rows | Broader official rows found | Decision |
| --- | ---: | ---: | --- |
| `7290117264492` | `2` | `0` | blocked: not found in broader source evidence |
| `501141753976` | `1` | `0` | blocked: not found in broader source evidence |
| `290011199395` | `1` | `0` | blocked: not found in broader source evidence |
| `7702018981564` | `1` | `0` | blocked: not found in broader source evidence |

The refreshed report still finds `7290000189192` in both broader chains, but it
remains source-identity-only: selected-store proof has only `1` of `2` required
rows and broader source names/quantity units differ. It is not a controlled
import candidate in this slice.

## Handoff

Exact-code import is exhausted for the current post-import corpus unless a new
official source file or selected-store proof path appears. The next safe coverage
lane is:

1. Private/chain-code source context and guarded scorer work for the `12`
   remaining private/chain-code rows.
2. No-code parser and guarded scorer work for the `3` no-code rows.
3. Match-rate and local browser smoke reruns only after one of those gates moves.

## Gates Kept Closed

- No DB writes.
- No canonical/source/store-price import.
- No active alias writes.
- No default runtime candidate matching.
- No broad fuzzy matching.
- No live-proof promotion.
- No arbitrary Hebrew receipt support claim.
