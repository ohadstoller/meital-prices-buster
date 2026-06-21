# Receipt Corpus Global Exact-Source Decision - 2026-06-21

Machine-readable evidence:
[`receipt-corpus-global-exact-source-decision-2026-06-21.json`](./receipt-corpus-global-exact-source-decision-2026-06-21.json)

This read-only decision report consumes the current unmatched-cluster report and
the broader official source-evidence inspection. It answers whether the `9`
global exact-code rows in the local receipt corpus can safely move into a
controlled selected-store source/store-price import.

## Result

Status: `blocked_no_global_exact_import_candidates`.

- Exact-global cluster rows: `9`
- Unique exact-global codes: `4`
- Selected-store import candidate codes: `0`
- Codes not found in the broader official-source sample: `4`
- Private/chain-code rows waiting after this decision: `20`

## Codes Reviewed

| Code | Receipt rows | Broader official rows found | Decision |
| --- | ---: | ---: | --- |
| `7290117264492` | `6` | `0` | blocked: not found in broader source evidence |
| `501141753976` | `1` | `0` | blocked: not found in broader source evidence |
| `290011199395` | `1` | `0` | blocked: not found in broader source evidence |
| `7702018981564` | `1` | `0` | blocked: not found in broader source evidence |

## Next Safe Work

1. Skip global exact-code import for this current cluster.
2. Move to private-code source context and guarded scorer work for the `20`
   private/chain-code rows.
3. Then handle the `3` no-code/name-only rows.

## Boundaries

This report is diagnostic only. It does not write database rows, activate
aliases, enable runtime candidate matching, enable broad fuzzy matching, promote
live proof, or claim arbitrary Hebrew receipt support.
