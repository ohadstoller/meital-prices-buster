# Live Broader-Store Exact-Code Smoke — 2026-06-19

## Scope

This evidence records the public Railway smoke after pushing the verified broader-store exact-code import branch state to `main` at commit `caf25a44fd3220dbec5d91ebd9286af412e2202c`.

The smoke is still a controlled Rami Levy fixture proof. It does not enable fuzzy matching, does not activate new aliases, and does not claim arbitrary Hebrew receipt support.

## Evidence

- Smoke report: [`live-broader-store-exact-code-import-browser-smoke-2026-06-19.json`](./live-broader-store-exact-code-import-browser-smoke-2026-06-19.json)
- DB/import evidence: [`broader-store-exact-code-cheaper-import-2026-06-19.md`](./broader-store-exact-code-cheaper-import-2026-06-19.md)

## Result

- Public URL: `https://web-production-f564a.up.railway.app`
- Health status: `200`
- DB counts: `2` chains, `4` stores, `1,599` canonical products, `3,195` source products, `1,599` inactive aliases, `3,216` store prices
- Google Vision OCR scan status: `200`
- Matched cheaper findings: `4`
- Unmatched or filtered rows: `4`
- Browser path: upload -> chat -> share
- Final browser path: `/share`
- Share PNG status: `200`

## Remaining Blocker

The smoke proves public behavior, but authenticated Railway CLI/API deployment metadata readback is still blocked. The smoke report therefore keeps `acceptedAsLatestProof=false` and `remote_deploy_freshness_unverified` for deployment-identity proof only.
