# Live Guarded Unknown-Market Main Merge Smoke — 2026-06-21

## Scope

This records the public Railway readback after merging the latest guarded
unknown-market evidence branch into `main`.

## Evidence

- Machine-readable smoke:
  [`live-guarded-unknown-market-main-merge-smoke-2026-06-21.json`](./live-guarded-unknown-market-main-merge-smoke-2026-06-21.json)
- Railway branch: `main`
- Deployed commit: `6bf1525ab89d5d9252541dbbdf424106c8b09d8e`
- Railway deployment id: `d9cc5ff4-7fc5-4616-8ba1-cf92c7f06d90`
- Health seed counts: `10,975` canonical products, `12,577` source products,
  `12,598` store prices.

## Result

The sanitized unknown-market receipt smoke still parses `17` OCR rows and
detects receipt total `582.33`. It returns `0` customer-facing cheaper cards,
`2` safely located-but-not-cheaper rows, and `15` true unmatched rows.

Reason counts:

- `13` `no_seed_source_match`
- `1` `invalid_source_code`
- `1` `composite_or_option_receipt_line`
- `2` `matched_runtime_candidate_not_cheaper`

## Decision

This confirms the live zero-cheaper result is expected guarded behavior, not an
OCR/auth/deploy failure. The branch publish does not write DB truth, activate
aliases, enable broad fuzzy/default runtime matching, claim arbitrary Hebrew
receipt support, or move the receipt-corpus majority gate.

