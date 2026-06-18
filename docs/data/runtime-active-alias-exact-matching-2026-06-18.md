# Runtime Active-Alias Exact Matching - 2026-06-18

## Scope

Implemented runtime support for approved active-alias exact-name matching.

This slice originally implemented dormant runtime support. The follow-up activation slice on 2026-06-18 activated only the approved Cocoa Pebbles source-backed alias rows. It does not import new source rows, run fuzzy matching, promote live proof, or widen the product catalog.

## Runtime Contract

- Match order is exact source/global code first, then exact active alias by normalized receipt-line name.
- Active alias rows are read from `product_aliases.active=true` only when they are source-backed with `source_product_id IS NOT NULL`.
- Duplicate active `normalized_alias` rows are allowed only when they resolve to one canonical product.
- If a normalized active alias resolves to multiple canonical products, the receipt line is returned unmatched with `ambiguous_active_alias`.
- If the selected alias/source rows have no price while live comparison is requested, the line is returned unmatched with `matched_alias_price_missing`.
- If the cheapest alias-backed price is not strictly cheaper than the receipt line, the line is returned unmatched with `matched_alias_not_cheaper`.
- `fuzzyMatchingEnabled` remains `false`.

## Current DB Result

Current local/Railway proof data has the approved Cocoa Pebbles source-backed alias rows active:

- approved active aliases: `2` source-backed rows
- approved canonical key: `cp_cocoa_pebbles_cereal_311g`
- approved source item code: `884912129512`
- evaluator false positives: `0`
- `activeAliasMatchingReady=true`
- runtime `activeAliasMatchingEnabled=true`
- fuzzy matching remains `false`
- local controlled receipt result remains `1` cheaper matched product and `7` unmatched or filtered rows because the OCR fixture still has only one current DB-backed cheaper overlap

## Local Browser E2E

Command:

```bash
pnpm --silent --dir web smoke:live -- --base-url http://127.0.0.1:3000 --receipt "<ignored local Rami Levy fixture>" --expect-ocr --expect-live-price-comparison --browser
```

Result:

- `/api/health`: 11 canonical products, 22 source products, 11 inactive aliases, 37 total store prices
- `/api/scan`: Google Vision OCR attempted, active alias matching enabled, 1 matched cheaper product, 7 unmatched/filtered rows, detected receipt total `327`
- `/api/chat-step`: 1 product, 1 page
- `/api/share`: `image/png`, 24055 bytes
- browser flow: upload -> chat -> reveal -> share, final path `/share`
- evidence: [`local-ocr-active-alias-browser-e2e-2026-06-18.json`](./local-ocr-active-alias-browser-e2e-2026-06-18.json)

## Local Active-Alias API Proof

A direct local API smoke with no source item code matched the approved alias by normalized receipt name:

- input shape: one manual line with `rawName="דגני בוקר קוקו פבלס 311 גרם"` and `itemCode=null`
- match type: `active_alias`
- fair price: `21.90`
- paid price: `26.90`
- diff: `5.00`
- `activeAliasMatchingEnabled=true`
- evidence: [`local-active-alias-api-smoke-2026-06-18.json`](./local-active-alias-api-smoke-2026-06-18.json)

## Verification

- `pnpm --dir web exec vitest run src/lib/backend/__tests__/runtime-matcher.test.ts src/app/api/scan/__tests__/route.test.ts src/lib/server/__tests__/mvp-catalog-repository.test.ts --pool=forks --maxWorkers=1`
- `pnpm --dir web exec vitest run src/lib/backend/__tests__/db-source-of-truth-evaluator.test.ts src/lib/backend/__tests__/runtime-matcher.test.ts src/app/api/scan/__tests__/route.test.ts src/lib/server/__tests__/mvp-catalog-repository.test.ts --pool=forks --maxWorkers=1`
- `pnpm --dir web exec tsc --noEmit`
- live Railway DB evaluator rerun in [`db-source-of-truth-evaluator-after-alias-activation-2026-06-18.json`](./db-source-of-truth-evaluator-after-alias-activation-2026-06-18.json)
- local browser smoke command above

## Next Gate

Continue source-backed alias expansion from official `PriceFull` staging rows only. Additional aliases still require source review, zero-false-positive evaluator proof, and a separate activation slice. Fuzzy matching remains disabled.
