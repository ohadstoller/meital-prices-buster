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

The offline fuzzy/name candidate report is now aligned with the latest
match-rate corpus: both use `42` parsed rows. The scorer considered `259,725`
candidate pairs, prefiltered `249,706` pairs before expensive scoring, and
scored `10,019` pairs after requiring same-chain catalog context for both
private-code and missing-code rows with OCR/header chain context.
It now normalizes package quantities to base units before comparing candidates,
so `1 קג` and `1000 גרם` no longer create a false quantity-unit blocker. This
improves diagnostic quality but did not change the current candidate counts.
It also strips known leading promotion/personal-coupon fragments for scoring;
that reduces noisy blocked pairs to `10,014` but still creates no new
review/strong-review rows.

The single unsupported/private name-package candidate now has a read-only
guardrail evaluator artifact with `6` cases, `0` false positives, and `0`
wrong-canonical matches. Runtime candidate matching still remains disabled until
a local OCR/API/browser smoke proves the candidate works in the real flow.

Follow-up local browser smoke evidence is now recorded in
[`local-current-corpus-browser-smokes-2026-06-21.md`](./local-current-corpus-browser-smokes-2026-06-21.md).
The main demo receipt smoke safely locates `7` rows (`3` cheaper findings and
`4` matched-but-not-cheaper rows). The targeted Persil candidate smoke proves
the guarded runtime-candidate path can recognize the private-code/name row and
still keep it filtered as `matched_runtime_candidate_not_cheaper` when it is not
cheaper. This improves local proof detail but does not move the full corpus
majority gate by itself.

Current potential unlocks:

- Strict exact-code import candidates: `0`
- Unsupported/private name-package candidate rows: `1`
- Weak name-candidate pairs: `4`
- Strong name-candidate rows: `0`
- Source-backed but not cheaper rows: `5`

## Next Safe Work

1. Improve guarded name/package scorer quality for remaining private-code and
   no-code rows without enabling runtime fuzzy matching.
2. Expand official source coverage for exact-code misses only if new source
   evidence appears.
3. Rerun the match-rate gate and local browser smoke only after a safe scorer or
   source-coverage gate moves.

## Boundaries

This report does not write database rows, activate aliases, enable runtime
candidate matching, enable broad fuzzy matching, promote live proof, or claim
arbitrary Hebrew receipt support.
