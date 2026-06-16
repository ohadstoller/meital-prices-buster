# MVP Store-Price Import Adjusted Result - 2026-06-16

## Scope

Strict scope-adjusted store-price import for the first live proof subset:

- Shufersal chain `7290027600007`, store `179`
- Rami Levy chain `7290058140886`, store `055`
- included price-proof products: 8 canonical products
- included store-price rows: 16
- excluded from first price proof: `cp_tnuva_white_cheese_5pct_250g`

The excluded product remains in the seeded identity catalog. It is excluded only from store-price-backed live proof because current Rami Levy store `055` PriceFull data is missing selected item code `7290000047621`.

## Approval Artifact

Updated:

- `docs/data/mvp-store-price-import-approval.json`

Important fields:

- `price_import_id`: `mvp-store-price-import-v1-first-live-subset`
- `store_price_scope.scope_status`: `approved_first_live_proof_subset`
- `row_counts.source_products`: 18
- `row_counts.store_prices`: 16
- `store_price_scope.excluded_canonical_keys`: `["cp_tnuva_white_cheese_5pct_250g"]`

## Live Dry-Run

Command:

```bash
pnpm --dir web db:import:mvp-store-prices -- --dry-run --format=json
```

Result: passed.

Source files:

- `PriceFull7290027600007-007-179-20260616-030000.gz`, 3496 item rows
- `PriceFull7290058140886-055-202606161200.gz`, 10038 item rows

Planned counts:

- selected source products: 16
- source files: 2
- store prices: 16
- import snapshots: 1

## Railway Write

Command shape:

```bash
railway run --project 428884af-5dee-475e-ad1b-a258aa3add80 --environment production --service Postgres -- \
  sh -lc 'DATABASE_URL="$DATABASE_PUBLIC_URL" DATABASE_SSL_INSECURE=true pnpm --dir web db:import:mvp-store-prices -- --format=json'
```

Result: passed.

Written/verified counts:

- selected source products: 16
- store prices: 16
- import snapshots: 1
- missing store prices: 0
- active seed aliases: 0

## Verify-Only

Command shape:

```bash
railway run --project 428884af-5dee-475e-ad1b-a258aa3add80 --environment production --service Postgres -- \
  sh -lc 'DATABASE_URL="$DATABASE_PUBLIC_URL" DATABASE_SSL_INSECURE=true pnpm --dir web db:import:mvp-store-prices -- --verify-only --format=json'
```

Result: passed.

## Live API Smoke

Command:

```bash
pnpm --dir web smoke:live -- --browser
```

Result: passed.

Observed live API facts:

- `/api/health` reports `storePrices=16`
- `/api/scan` reports `storePricesAvailable=true`
- `/api/scan` still reports `livePriceComparisonReady=false`
- browser homepage/upload entry remains visible
- share PNG still works

## Gate State

Moved:

- store-price rows are now present for the first live proof subset.

Still blocked:

- live price comparison
- live proof
- active aliases
- fuzzy matching
- OCR benchmark/parser acceptance
- OCR-derived product matching proof
- evaluator approval with imported prices
