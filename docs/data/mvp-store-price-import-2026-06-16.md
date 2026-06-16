# MVP Store-Price Import Evidence — 2026-06-16

> Supersession note: this document records the first strict importer implementation and the original 18-row dry-run blocker. It is superseded for current implementation status by [`mvp-store-price-row-gap-decision-2026-06-16.md`](./mvp-store-price-row-gap-decision-2026-06-16.md) and [`mvp-store-price-import-adjusted-2026-06-16.md`](./mvp-store-price-import-adjusted-2026-06-16.md), where the first live price proof is explicitly scoped to 16 imported `store_prices` rows and keeps live comparison blocked pending evaluator approval.

## Scope

Strict store-price import successor for the locked 2-chain MVP seed slice:

- Shufersal chain `7290027600007`, store `179`
- Rami Levy chain `7290058140886`, store `055`
- 18 selected source-product rows from `docs/data/mvp-canonical-seed-fixture.json`

The existing seed approval remains unchanged and still forbids `store_prices` writes. The successor approval is `docs/data/mvp-store-price-import-approval.json`.

## Implementation

Added `web/scripts/db/import-mvp-store-prices.mjs` with:

- live Shufersal PriceFull discovery/download,
- live Rami Levy Cerberus PriceFull discovery/download through the system TLS trust store,
- bounded PriceFull XML parsing for selected item codes,
- offline gzipped PriceFull fixture mode for tests,
- dry-run, write, and verify-only modes,
- DB transaction and advisory lock for write mode,
- idempotent `store_prices` upsert by `(store_id, source_product_id, snapshot_date)`,
- one `import_snapshots` audit row keyed by `price_import_id`,
- fail-closed checks that prevent partial selected-row writes.

## Verification Evidence

Local tests:

```bash
pnpm --dir web exec vitest run src/lib/__tests__/db-import-mvp-store-prices-cli.test.ts --pool=forks --maxWorkers=1
```

Result: passed, 1 file / 4 tests.

Full test suite was also run by the first test command:

```bash
pnpm --dir web test -- src/lib/__tests__/db-import-mvp-store-prices-cli.test.ts
```

Result: passed, 95 files / 537 tests.

Live portal dry-run:

```bash
pnpm --dir web db:import:mvp-store-prices -- --dry-run --format=json
```

Result: blocked before any DB write.

Current files inspected:

- `PriceFull7290027600007-007-179-20260615-125709.gz`
- `PriceFull7290058140886-055-202606160010.gz`

Blocker:

- Rami Levy store `055` current PriceFull is missing selected source item code `7290000047621` for `cp_tnuva_white_cheese_5pct_250g`.

## Gate State

- `store_prices` were not written.
- `storePricesAvailable` remains false until a complete approved import succeeds.
- `livePriceComparisonReady` remains false.
- Alias activation remains blocked.
- Runtime/fuzzy matching remains blocked.
- OCR/parser/live-proof gates remain blocked.

## Required Follow-Up

Pick one conservative path before running the write mode:

1. Replace `cp_tnuva_white_cheese_5pct_250g` with a selected product that has accepted current rows in both locked stores.
2. Keep the product in the catalog but exclude it from the current store-price import proof and update the successor approval row counts.
3. Wait for or locate a newer official Rami Levy store `055` PriceFull where item code `7290000047621` appears again.

Do not import partial selected price rows under the current successor approval.
