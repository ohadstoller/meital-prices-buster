# Local E2E Proof-Store Decision Refresh - 2026-06-20

Machine-readable evidence:
[`local-e2e-proof-store-decision-refresh-2026-06-20.json`](./local-e2e-proof-store-decision-refresh-2026-06-20.json)

## Summary

The local OCR/API/browser smoke still passes after refreshing the private-code
proof-store widening decision against sanitized header evidence.

This is a local controlled proof only. It does not widen private-code matching,
activate aliases, enable broad fuzzy matching, write database rows, or promote
arbitrary Hebrew receipt support.

## Evidence

- Local DB: `postgresql:///meital_runtime_candidate_e2e_20260619_2008`.
- Local DB counts: `2` chains, `4` stores, `10,908` canonical products,
  `12,511` source products, and `12,510` store prices.
- Receipt fixture:
  `receipts/receipt-sample-20260610-05-rami-levy-long-327.jpg`.
- OCR/API result: `3` strictly cheaper products and `4` unmatched or filtered
  rows.
- Browser result: upload flow reached `/share`.
- Share result: PNG generated with `26,526` bytes.

## Gate Decision

The smoke re-proves the existing local controlled path only:

- exact/global-code matching remains usable;
- guarded runtime candidate flags are explicit;
- broad fuzzy matching remains disabled;
- private-code proof-store widening remains blocked because the current
  sanitized evidence has chain-only context and `0` selected-store contexts.

## Verification

```bash
pnpm --dir web smoke:local:e2e -- --port 3014 --expect-products 3 --expect-unmatched 4
```
