# Receipt Corpus Unmatched Clusters - 2026-06-21

Machine-readable evidence:
[`receipt-corpus-unmatched-clusters-2026-06-21.json`](./receipt-corpus-unmatched-clusters-2026-06-21.json)

This read-only report clusters the current local example-receipt rows that are
still truly unmatched after exact-code, active-alias, and guarded runtime
candidate handling. It separates "located but not cheaper" rows from actual
matching gaps so we can move toward the MVP majority-match target without
overstating customer-facing cheaper evidence.

## Result

- Accepted parsed product rows: `42`
- Customer-facing cheaper rows: `4`
- Located but not cheaper rows: `5`
- Rows counted as located/matched: `9`
- Truly unmatched rows: `33`
- Diagnostic majority target rows: `26`
- Rows still needed for majority: `17`

Status: `blocked_unmatched_rows_remain`.

## Current Gap Clusters

- Global exact-code rows missing official/runtime source coverage: `9`
- Source-backed exact-code rows blocked from customer-facing cheaper evidence:
  `1`
- Private or chain-code rows needing source context or guarded scorer work: `20`
- No-code/name-only rows needing parser or guarded scorer work: `3`
- Exact-code rows blocked only by unit-price evidence: `0`
- Located but not cheaper rows, intentionally not shown as cheaper findings:
  `5`

The top blocker pattern remains conservative name matching, not UI rendering:
`missing_official_exact_code_source_evidence` appears on `32` unmatched rows,
one source-backed row is blocked because the official price is not strictly
cheaper than the receipt unit price, the offline scorer has no candidate row for
`9` pure global exact-code misses, and the private/no-code candidate path is
still dominated by `missing_brand_evidence`,
`missing_category_evidence`, `private_code_chain_only_review_only`,
`ambiguous_score_tie`, and `token_overlap_too_low`.

## Next Safe Work

1. Inspect official source coverage for global exact-code misses first, then
   import only rows with verified selected-store coverage.
2. Import source-backed not-cheaper rows only as located coverage, never as
   customer-facing cheaper findings.
3. Improve private-code chain/store context plus guarded name/package scoring
   for the `20` private/chain-code rows.
4. Improve OCR name-only parsing and guarded scorer behavior for the `3`
   no-code rows.
5. Rerun match-rate and local browser smoke only after one of those gates moves.

## Boundaries

This report is diagnostic only. It does not write database rows, activate
aliases, enable runtime candidate matching, enable broad fuzzy matching, promote
live proof, or claim arbitrary Hebrew receipt support.
