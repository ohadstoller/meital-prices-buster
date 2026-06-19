# Live Broader Evidence-Scope Browser Smoke — 2026-06-19

Machine-readable evidence: [`live-broader-evidence-scope-browser-smoke-2026-06-19.json`](./live-broader-evidence-scope-browser-smoke-2026-06-19.json)

## Result

Status: `passed`

The public Railway app at `https://web-production-f564a.up.railway.app` now exposes the runtime comparison scope added in commit `43fbf0e`.

Command:

```bash
pnpm --silent --dir web smoke:live -- --base-url https://web-production-f564a.up.railway.app --receipt ../receipts/receipt-sample-20260610-05-rami-levy-long-327.jpg --expect-ocr --expect-live-price-comparison --expect-products 3 --expect-unmatched 4 --browser
```

## Evidence

- Health: HTTP `200`
- Seed counts: `2` chains, `4` stores, `1599` canonical products, `3195` source products, `1599` inactive aliases, `3216` store prices
- OCR/browser result: `3` matched cheaper products, `4` unmatched or filtered rows
- Browser path: upload -> scan -> chat -> share (`/share`)
- Comparison scope: `approved_evidence_store_set`
- Evidence chains: `2`
- Evidence stores: `4`
- Broader proof stores included: `true`
- Scope release status: `diagnostic_until_live_smoke`
- Fuzzy matching: disabled
- Runtime candidate matching: disabled

## Claim Boundary

This proves the live app can return strictly cheaper official exact-code evidence from the current approved evidence-store set and clearly reports that the comparison scope includes broader proof stores.

It does not prove arbitrary Hebrew receipt support, broad fuzzy/name matching, active imported alias promotion, or strict two-selected-store-only comparison.
