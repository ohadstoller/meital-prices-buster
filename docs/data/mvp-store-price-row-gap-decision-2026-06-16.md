# MVP Store-Price Row Gap Decision - 2026-06-16

## Status

Decision state: `scope_adjustment_required_before_import`

The current 18-row store-price successor approval cannot be written safely because the live Rami Levy selected-store PriceFull file is missing one selected source item.

## Fresh Evidence

Command:

```bash
pnpm --dir web db:import:mvp-store-prices -- --dry-run --format=json
```

Result: blocked before any DB write.

Missing selected row:

- `store_rami_levy_ramat_hahayal_dvora_127:7290000047621`

Product affected:

- canonical key: `cp_tnuva_white_cheese_5pct_250g`
- chain: `rami_levy`
- locked store: Rami Levy store `055`
- prior accepted evidence file: `PriceFull7290058140886-055-202606100010.gz`

Observed implication:

- The blocker is one selected source row, not a broad failure of the selected import set.
- The importer still correctly fails closed and prevents partial `store_prices` writes.

## Decision

Use a strict successor scope-adjustment slice to exclude `cp_tnuva_white_cheese_5pct_250g` from the first store-price-backed live proof, while keeping the product in the seeded identity catalog.

The adjusted store-price proof should target the 8 currently complete canonical products and 16 selected store-price rows, unless the strict adjustment slice finds a safer current replacement before writing.

## Rejected Options

- Write the 17 available rows under the current 18-row approval: rejected because it violates the all-selected-rows policy and would create a silent partial proof.
- Switch the Rami Levy store immediately: rejected for this slice because it would widen store/source-resolution and receipt-demo assumptions.
- Wait for a future Rami Levy file: rejected as the default because it blocks MVP progress without improving current evidence.
- Replace the product immediately: not rejected permanently, but deferred unless the strict adjustment slice finds a current both-chain replacement with low review risk.

## Gate Impact

- `store_prices` remain at 0 until the strict scope-adjustment/import slice succeeds.
- `storePricesAvailable` remains false.
- `livePriceComparisonReady` remains false.
- Alias activation, fuzzy matching, OCR benchmark acceptance, and live proof remain blocked.

## Handoff

Next slice:

1. Update the successor store-price approval/target scope to 16 rows, or prove a safe replacement first.
2. Re-run dry-run.
3. Only if dry-run passes, run the non-destructive write mode against Railway Postgres.
4. Run verify-only mode and DB-backed evaluator before any API/UI live-price promotion.
