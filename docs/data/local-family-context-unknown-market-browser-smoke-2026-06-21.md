# Local-Family Context Unknown-Market Browser Smoke - 2026-06-21

## Scope

This is a local DB-backed OCR/API/browser smoke for sanitized receipt
`ignored_local_receipt_019`, using the guarded runtime-candidate path with
explicit flags. It verifies the current unknown-market behavior without
promoting broad receipt support.

The smoke uses Google Vision OCR, the local expanded catalog database, mocks
off, exact source-code matching, active aliases, and explicit guarded runtime
candidate flags. It does not write DB rows, activate aliases, enable broad or
default fuzzy matching, or claim arbitrary Hebrew receipt support.

## Evidence

Machine-readable artifact:

- [`local-family-context-unknown-market-browser-smoke-2026-06-21.json`](./local-family-context-unknown-market-browser-smoke-2026-06-21.json)

## Result

| Metric | Count |
|---|---:|
| Parsed OCR product rows | `17` |
| Customer-facing cheaper cards | `0` |
| Safely located rows | `2` |
| Located but not cheaper rows | `2` |
| True unmatched rows | `15` |
| Share PNG status | `200` |

Unmatched reason counts:

- `no_seed_source_match`: `13`
- `invalid_source_code`: `1`
- `composite_or_option_receipt_line`: `1`
- `matched_runtime_candidate_not_cheaper`: `2`

The two safely located rows are withheld from customer-facing cheaper evidence
because their official comparable prices are not cheaper than the receipt price.
This is the correct conservative behavior: Meital may say there is no cheaper
finding while still recording that OCR and guarded matching located some rows.

## Gate Status

- DB writes: not performed
- Alias activation: not performed
- Broad/default fuzzy matching: disabled
- Runtime candidates: enabled only under explicit local guardrail flags
- Customer-facing display: limited to strictly cheaper evidence
- Majority receipt-corpus coverage: still blocked
- Arbitrary Hebrew receipt support: not claimed
- Railway/live promotion: not moved by this local smoke

## Next Work

The remaining gap for this receipt is source-backed coverage for the `13`
`no_seed_source_match` rows, plus parser/scorer quality for private/no-code
rows. Future work should continue to prefer a safe miss over a false cheaper
finding.
