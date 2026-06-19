# Selected-Store Source Ingestion Readiness - 2026-06-19

## Scope

This batch closes the next raw-source ingestion readiness step for the locked MVP proof stores:

- Shufersal chain `7290027600007`, store `179`
- Rami Levy chain `7290058140886`, store `055`

It validates external source options and writes only raw staging rows to Railway Postgres. It does not write canonical/source truth rows, does not write store prices, does not activate aliases, does not enable fuzzy matching, and does not promote broad live proof.

## External Source Review

Kaggle dataset metadata was fetched from the public Kaggle dataset API for `erlichsefi/israeli-supermarkets-2024`:

- title: `israeli-supermarkets-data`
- subtitle: `A versioned daily dump of the data published by the Israeli supermarkets chain`
- last updated: `2026-06-18T04:36:27.553Z`
- total size: `23,440,755,342` bytes
- download count at inspection: `32,749`

OpenIsraeliSupermarkets repository freshness was checked through the GitHub API:

- `daily-publish-supermarket-data` pushed at `2026-06-18T20:35:23Z`
- `israeli-supermarket-scarpers` pushed at `2026-06-17T05:24:55Z`
- `israeli-supermarket-parsers` pushed at `2026-06-17T20:27:56Z`
- `product-matching-service` pushed at `2026-06-15T21:54:39Z`
- `entity-matching` is archived/read-only and remains reference-only

Adapter decision:

- For the current MVP, direct official portal `PriceFull` ingestion remains the authoritative path because it gives fresher selected-store rows and keeps the proof scope small.
- Kaggle is useful as a broad historical/offline dataset and future matching benchmark source, not as the first live selected-store import source.
- OpenIsraeliSupermarkets scraper/parser packages are useful references for future multi-chain download and parser adapters.
- `product-matching-service` is useful conceptually: global GS1 barcodes can be ground truth, insider/private codes need text similarity constrained by quantity/unit, and benchmarked thresholds are required before promotion. It is not copied into runtime matching.

References:

- https://www.kaggle.com/datasets/erlichsefi/israeli-supermarkets-2024
- https://github.com/OpenIsraeliSupermarkets/daily-publish-supermarket-data
- https://github.com/OpenIsraeliSupermarkets/israeli-supermarket-scarpers
- https://github.com/OpenIsraeliSupermarkets/israeli-supermarket-parsers
- https://github.com/OpenIsraeliSupermarkets/product-matching-service

## Selected-Store Staging Write

Evidence artifact:

- [`selected-store-staging-write-2026-06-19.json`](./selected-store-staging-write-2026-06-19.json)

Command:

```bash
pnpm --silent --dir web db:stage:official-catalog -- \
  --selected-stores-from-mapping ../docs/data/mvp-canonical-seed-import-mapping-contract.json \
  --report-detail summary \
  --write-staging
```

Result:

- status: `staging_write_completed`
- import snapshot ID: `23`
- source files: `2`
- source rows seen: `13,046`
- staging rows written: `13,036`
- batches written: `27`
- duplicate rows: `10`
- warnings: `356`

Source files:

- `PriceFull7290027600007-007-179-20260619-030000.gz`
  - source rows: `3,490`
  - staging rows: `3,490`
  - warnings: `1`
- `PriceFull7290058140886-055-202606190010.gz`
  - source rows: `9,556`
  - staging rows: `9,546`
  - warnings: `355`

Code-kind counts:

- global EAN-13: `12,437`
- global UPC-A: `141`
- chain-private: `314`
- invalid: `144`

DB read-back:

- latest raw staging snapshot: `23`
- latest `import_snapshots.row_counts.staging_rows`: `13,036`
- `staging_price_rows` rows for snapshot `23`: `13,036`

## Implementation Notes

The first remote staging-write attempt was stopped before commit because the old writer inserted rows one at a time and stayed open too long in a single remote transaction. Read-back confirmed rollback: `staging_price_rows` remained `0` and no new snapshot was committed.

The writer now batches staging inserts in chunks of `500` rows. The second attempt surfaced official rows with `quantity=0.00`; those values violate the existing DB check constraint. The normalizer now preserves the row, records `invalid_quantity_value:<value>`, and stages `quantity_value=null`, keeping raw source metadata while satisfying the staging schema.

## Capability Flags

This batch enables only raw staging evidence:

- `stagingRowsWritten=true`
- `canonicalWritesAllowed=false`
- `sourceTruthWritesAllowed=false`
- `sourceProductsWritten=false`
- `productAliasesWritten=false`
- `storePricesWritten=false`
- `aliasActivationAllowed=false`
- `fuzzyMatchingAllowed=false`
- `liveProofPromoted=false`

## Next Tasks

- Consume staged rows into stricter source-backed candidate generation only after a separate plan defines candidate rules.
- Keep aliases/fuzzy matching blocked until source/gold review and evaluator proof clear them.
- Use OpenIsraeliSupermarkets packages only as adapter references unless a later dependency review approves adoption.
