# Local Corpus Located-Counter Smoke - 2026-06-21

Machine-readable evidence:
[`local-corpus-located-counters-smoke-2026-06-21.json`](./local-corpus-located-counters-smoke-2026-06-21.json)

## Scope

This local smoke reruns the ignored receipt image corpus against a local Next
server with mocks off, Google Vision OCR execution enabled, and guarded runtime
candidate flags enabled.

The report is diagnostic only. It does not persist raw OCR text, receipt paths,
receipt filenames, secrets, or provider payloads.

## Result

- Images uploaded: `21`
- Local DB rows: `10,909` canonical products, `12,512` source products, `12,511` store prices
- Accepted parsed rows: `42`
- Customer-facing cheaper rows: `4`
- Located but not cheaper rows: `6`
- Total located rows: `10`
- Guarded runtime-candidate located rows: `3`
- True unmatched rows: `32`

Unmatched reasons:

- `27` `no_seed_source_match`
- `4` `matched_source_not_cheaper`
- `2` `matched_runtime_candidate_not_cheaper`
- `3` `missing_code`
- `1` `invalid_source_code`
- `1` `composite_or_option_receipt_line`

## Decision

The corpus smoke now distinguishes customer-facing cheaper findings from
source-backed located rows that are not cheaper. This makes the MVP match-rate
gap clearer: runtime candidate evidence can locate `3` rows under explicit
guardrail flags, but the corpus is still below majority coverage because `32`
accepted rows remain truly unmatched.

This moves observability only. It does not write DB truth rows, activate
aliases, enable broad fuzzy matching, claim arbitrary Hebrew receipt support, or
promote live proof.
