# Runtime Match Evidence API/UI - 2026-06-19

## Outcome

The runtime matcher now exposes match evidence metadata on each matched product,
and the chat product card renders the short evidence label when present.

This closes the API/UI observability part of the full selected-store catalog
runtime matching pivot without changing matching authority:

- exact global codes report `global_barcode` / `ברקוד רשמי`;
- private selected-store source codes report `private_source_code` / `קוד מקור רשמי`;
- approved active aliases report `active_alias` / `שם מאושר`;
- guarded runtime catalog candidates report `runtime_candidate` /
  `התאמת שם שמורה`.

## Safety Boundary

This slice is read/write-neutral for product truth:

- no canonical products were written;
- no source products were written;
- no store prices were written;
- no aliases were activated;
- runtime candidate matches remain optional, flag-gated, evaluator-guarded, and
  non-persistent;
- fuzzy matching is still disabled by default.

## Verification

- `pnpm --dir web exec vitest run src/lib/backend/__tests__/runtime-matcher.test.ts src/app/api/scan/__tests__/route.test.ts src/components/__tests__/ProductCard.test.tsx --pool=forks --maxWorkers=1`
- `pnpm --dir web exec tsc --noEmit --pretty false`
- `pnpm --silent --dir web smoke:live -- --base-url https://web-production-f564a.up.railway.app --receipt ../receipts/receipt-sample-20260610-05-rami-levy-long-327.jpg --expect-ocr --expect-live-price-comparison --expect-products 3 --expect-unmatched 4 --browser`

Live evidence:

- Browser/API smoke: [`live-runtime-match-evidence-browser-smoke-2026-06-19.json`](./live-runtime-match-evidence-browser-smoke-2026-06-19.json)
- Sanitized API detail: [`live-runtime-match-evidence-api-detail-2026-06-19.json`](./live-runtime-match-evidence-api-detail-2026-06-19.json)
- Deployed matched products: `3`
- Deployed unmatched/filtered rows: `4`
- Match evidence labels present on all 3 deployed matched rows.

## Next

Run a mocks-off local browser smoke with runtime candidate flags enabled after
the next backend behavior change that can improve candidate/name match count.
Do not treat this exact-code live smoke as broad arbitrary-receipt proof.
