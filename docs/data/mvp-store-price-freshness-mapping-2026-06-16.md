# MVP Store-Price Freshness/Mapping Verification - 2026-06-16

## Scope

Read-only verification of the scoped first live price-proof subset after the Railway Postgres store-price import.

This report does not write DB rows, activate aliases, run matching, run OCR, enable API/frontend promotion, or clear live-proof gates.

## Command

```bash
railway run --project 428884af-5dee-475e-ad1b-a258aa3add80 --environment production --service Postgres -- \
  sh -lc 'DATABASE_URL="$DATABASE_PUBLIC_URL" DATABASE_SSL_INSECURE=true pnpm --dir web db:report:mvp-store-prices -- --format=json'
```

Result: passed with `status=blocked_store_price_mapping_verified`.

## Verified Counts

- included source rows found: 16
- included store prices found: 16
- excluded source rows found: 2
- excluded store prices found: 0
- canonical cache mismatches: 0
- missing included plan rows: 0
- portal import snapshots: 1
- active seed aliases: 0

## Freshness

- import snapshot date: `2026-06-16`
- store-price snapshot date: `2026-06-16`
- source-file snapshot date: `2026-06-16`
- price update date range: `2024-09-15` to `2026-06-13`

Source files:

- `PriceFull7290027600007-007-179-20260616-030000.gz`, chain `7290027600007`, store `179`, 3496 item rows
- `PriceFull7290058140886-055-202606161200.gz`, chain `7290058140886`, store `055`, 10038 item rows, 11 duplicate item codes outside the selected rows

## Sample Rows

- `cp_tnuva_milk_3pct_1l`, Shufersal `7290004131074`, price `7.35`
- `cp_tnuva_milk_3pct_1l`, Rami Levy `7290004131074`, price `7.20`
- `cp_tara_cottage_5pct_250g`, Shufersal `7290002868996`, price `7.50`
- `cp_tara_cottage_5pct_250g`, Rami Levy `7290002868996`, price `6.00`
- `cp_tnuva_sour_cream_15pct_200ml`, Shufersal `7290004125455`, price `2.84`
- `cp_tnuva_sour_cream_15pct_200ml`, Rami Levy `7290004125455`, price `2.80`

## Capability Flags

- `storePricesAvailable=true`
- `livePriceComparisonReady=false`
- `liveProofReady=false`
- `activeAliasesPromoted=false`
- `runtimeMatchingEnabled=false`
- `ocrEnabled=false`

## Remaining Blockers

- price-aware DB evaluator has not rerun after the store-price import
- live price comparison is still blocked
- live proof is still blocked
- active aliases are still blocked
- OCR parser acceptance is still blocked
