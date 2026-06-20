# Receipt Corpus MVP Coverage Actions - 2026-06-21

Machine-readable evidence:
[`receipt-corpus-mvp-coverage-actions-2026-06-21.json`](./receipt-corpus-mvp-coverage-actions-2026-06-21.json)

This read-only aggregation answers the current MVP coverage question across the
local receipt examples: can Meital locate the majority of parsed products, not
only produce cheaper findings?

## Current Result

- Accepted parsed product rows: `42`
- Customer-facing cheaper rows: `4`
- Matched-but-not-cheaper rows: `5`
- Rows counted as located/matched: `9`
- Truly unmatched rows: `33`
- Current match rate: `21.43%`
- Diagnostic MVP majority target: `60%`
- Rows needed to reach majority: `17`

Status: `blocked_below_majority_match_rate`.

## Actionable Evidence

The current strict source-coverage report has `0` exact-code import candidates,
so exact-code import alone cannot move the corpus to majority from the current
evidence packet.

The offline fuzzy/name candidate report is also not aligned with the latest
match-rate corpus: it was generated from `40` parsed rows, while the match-rate
gate uses `42` accepted parsed rows. The delta is `-2`, so the next safe action
is to optimize or refresh the current-corpus name-candidate scorer before using
its output as release evidence.

Current potential unlocks:

- Strict exact-code import candidates: `0`
- Unsupported/private name-package candidate rows: `1`
- Weak name-candidate pairs: `4`
- Strong name-candidate rows: `0`
- Source-backed but not cheaper rows: `5`

## Next Safe Work

1. Optimize or refresh current-corpus name-candidate scoring so it can rerun on
   all `42` rows without timing out.
2. Improve guarded name/package scorer quality for private-code and no-code rows
   without enabling runtime fuzzy matching.
3. Expand official source coverage for exact-code misses only if new source
   evidence appears.
4. Rerun the match-rate gate and local browser smoke only after a safe scorer or
   source-coverage gate moves.

## Boundaries

This report does not write database rows, activate aliases, enable runtime
candidate matching, enable broad fuzzy matching, promote live proof, or claim
arbitrary Hebrew receipt support.
