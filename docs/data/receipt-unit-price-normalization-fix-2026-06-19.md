# Receipt Unit-Price Normalization Fix - 2026-06-19

## Result

The controlled Rami Levy receipt row for `8410376037883` now compares unit price to unit price instead of comparing the receipt line total to the official store unit price.

Corrected evidence for the row:

- receipt line total: `37.20`
- receipt quantity: `3`
- receipt unit price: `12.40`
- official comparison unit price: `11.90`
- fair line total: `35.70`
- customer-facing saving: `1.50`

## What Changed

- The Hebrew OCR parser now attaches standalone multiplier rows such as `12.40 X 3` to the recent product row whose line total reconciles, including Google Vision line orders where intervening product rows appear between the product and multiplier.
- Standalone multiplier rows emitted before their product row can be carried forward and attached when the next product line reconciles.
- If multiplier evidence cannot reconcile safely, the row is blocked for cheaper-claim purposes.
- Runtime matching compares official store unit prices against the receipt comparable unit price, while matched/unmatched receipt totals remain line-total based.
- Product cards show receipt unit price, quantity, and total saving separately for multi-unit receipt rows.

## Evidence

- API evidence: [`local-receipt-unit-price-normalization-api-evidence-2026-06-19.json`](./local-receipt-unit-price-normalization-api-evidence-2026-06-19.json)
- Local mocks-off browser smoke: [`local-receipt-unit-price-normalization-browser-smoke-2026-06-19.json`](./local-receipt-unit-price-normalization-browser-smoke-2026-06-19.json)

Verification commands:

- `pnpm --dir web exec vitest run src/lib/server/ocr/__tests__/parse-hebrew-receipt.test.ts src/lib/backend/__tests__/runtime-matcher.test.ts src/app/api/scan/__tests__/route.test.ts src/components/__tests__/ProductCard.test.tsx --pool=forks --maxWorkers=1`
- `pnpm --dir web exec tsc --noEmit`
- `pnpm --dir web lint`
- `pnpm --dir web test -- --pool=forks --maxWorkers=1`
- `pnpm --silent --dir web smoke:live -- --base-url http://localhost:3000 --receipt ../receipts/receipt-sample-20260610-05-rami-levy-long-327.jpg --expect-ocr --expect-live-price-comparison --expect-products 1 --expect-unmatched 7 --browser`

## Boundaries

- No catalog rows were imported.
- No aliases were activated.
- Runtime fuzzy matching remains disabled.
- Broad arbitrary Hebrew receipt support remains blocked.
- Broad live-proof gates remain blocked.
- Live Railway smoke still needs to be rerun after this code is deployed.
