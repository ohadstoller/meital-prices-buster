# Smoke Located-Row Counters

Date: 2026-06-21

This slice adds explicit located-row counters to the local/live smoke JSON
artifacts. It does not change matching behavior, DB truth, OCR parsing, alias
activation, runtime candidate gates, or customer-facing cheaper findings.

## Contract

- `products` remains the customer-facing cheaper-products count.
- `unmatched` remains the API `unmatchedProducts` count.
- `locatedButNotCheaper` counts rows with safe source/runtime evidence but no
  cheaper result, currently:
  - `matched_source_not_cheaper`
  - `matched_runtime_candidate_not_cheaper`
- `locatedRows = products + locatedButNotCheaper`.
- `trueUnmatched = unmatched - locatedButNotCheaper`.

This keeps savings cards conservative while making coverage debugging honest.

## Evidence

Fresh local expanded-catalog smoke:

- Artifact: [`local-expanded-catalog-located-count-smoke-2026-06-21.json`](./local-expanded-catalog-located-count-smoke-2026-06-21.json)
- Local DB counts: `2` chains, `5` stores, `10909` canonical products,
  `12512` source products, `12511` store prices.
- Receipt result: `3` cheaper products, `4` located-but-not-cheaper rows,
  `7` located rows total, `0` true unmatched rows.
- Browser flow: upload -> OCR -> chat -> share passed.

Fresh live unknown-market smoke:

- Artifact: [`live-unknown-market-located-count-smoke-2026-06-21.json`](./live-unknown-market-located-count-smoke-2026-06-21.json)
- Live DB counts: `2` chains, `4` stores, `1599` canonical products,
  `3195` source products, `3216` store prices.
- Receipt result: `0` cheaper products, `0` located-but-not-cheaper rows,
  `0` located rows total, `3` true unmatched rows.
- The three OCR rows remain `no_seed_source_match`, so this receipt is still an
  expected fail-closed miss on live Railway.

## Verification

- `pnpm --dir web exec vitest run src/lib/__tests__/live-railway-smoke-static.test.ts src/lib/__tests__/local-e2e-ocr-browser-smoke-static.test.ts --pool=forks --maxWorkers=1`
- `pnpm --silent --dir web smoke:live -- --base-url https://web-production-f564a.up.railway.app --expect-ocr --expect-filtered-only --include-scan-details --receipt <local_test_receipt_uploaded>`
- `pnpm --silent --dir web smoke:local:e2e -- --port 3021 --include-scan-details`

## Gate Status

No DB write/import, alias activation, broad fuzzy/default runtime matching,
arbitrary Hebrew receipt support, or live-proof gate moved.
