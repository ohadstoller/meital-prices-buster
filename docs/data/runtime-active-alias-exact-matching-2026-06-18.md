# Runtime Active-Alias Exact Matching - 2026-06-18

## Scope

Implemented runtime support for approved active-alias exact-name matching.

This slice does not activate aliases, import source rows, run fuzzy matching, promote live proof, or widen the product catalog.

## Runtime Contract

- Match order is exact source/global code first, then exact active alias by normalized receipt-line name.
- Active alias rows are read from `product_aliases.active=true` only when they are source-backed with `source_product_id IS NOT NULL`.
- Duplicate active `normalized_alias` rows are allowed only when they resolve to one canonical product.
- If a normalized active alias resolves to multiple canonical products, the receipt line is returned unmatched with `ambiguous_active_alias`.
- If the selected alias/source rows have no price while live comparison is requested, the line is returned unmatched with `matched_alias_price_missing`.
- If the cheapest alias-backed price is not strictly cheaper than the receipt line, the line is returned unmatched with `matched_alias_not_cheaper`.
- `fuzzyMatchingEnabled` remains `false`.

## Current DB Result

Current local/Railway proof data still has `0` unambiguous active aliases, so the runtime support is dormant:

- `activeAliasMatchingEnabled=false`
- blocker: `active_alias_matching_unavailable_no_unambiguous_active_aliases`
- local controlled receipt result remains `1` cheaper matched product and `7` unmatched or filtered rows

## Local Browser E2E

Command:

```bash
pnpm --dir web smoke:live -- --base-url http://127.0.0.1:3000 --receipt /Users/ohadstoller/Development/meital-prices-buster/receipts/receipt-sample-20260610-05-rami-levy-long-327.jpg --expect-ocr --expect-live-price-comparison --expect-products 1 --expect-unmatched 7 --browser
```

Result:

- `/api/health`: 11 canonical products, 22 source products, 11 inactive aliases, 20 store prices
- `/api/scan`: Google Vision OCR attempted, 1 matched cheaper product, 7 unmatched/filtered rows, detected receipt total `327`
- `/api/chat-step`: 1 product, 1 page
- `/api/share`: `image/png`, 24035 bytes
- browser flow: upload -> chat -> reveal -> share, final path `/share`

## Verification

- `pnpm --dir web exec vitest run src/lib/backend/__tests__/runtime-matcher.test.ts src/app/api/scan/__tests__/route.test.ts src/lib/server/__tests__/mvp-catalog-repository.test.ts --pool=forks --maxWorkers=1`
- `pnpm --dir web exec tsc --noEmit`
- `pnpm --dir web lint`
- `pnpm --dir web test -- --pool=forks --maxWorkers=1`
- local browser smoke command above

## Next Gate

Feed row-bearing official `PriceFull` staging data into the source-backed alias candidate generator, rerun the alias promotion gate, and only activate aliases that pass zero-false-positive evaluator checks.
