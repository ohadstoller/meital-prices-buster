# Osher Ad Local Operational Import - 2026-06-27

This is a local Postgres proof for adding Osher Ad (`osher_ad`,
`7290103152017`, `אושר עד`) to the operational catalog path. It does not imply
Railway production data changes, customer-facing savings eligibility, or a
production deploy.

## Local Target

- Database: `postgresql:///meital_combined_osher_ad_local_20260627`
- Base: cloned from the combined Shufersal/Rami Levy/Carrefour local catalog DB.
- Raw official files remain local under `data/official-catalogs/osher-ad/...`;
  only curated evidence artifacts are tracked.

## Evidence Artifacts

- Manifest:
  [`osher-ad-full-catalog-manifest-2026-06-27.json`](./osher-ad-full-catalog-manifest-2026-06-27.json)
- Store metadata write:
  [`osher-ad-store-metadata-backfill-2026-06-27.json`](./osher-ad-store-metadata-backfill-2026-06-27.json)
- Store metadata verify:
  [`osher-ad-store-metadata-backfill-verify-2026-06-27.json`](./osher-ad-store-metadata-backfill-verify-2026-06-27.json)
- Source-code collision gate:
  [`osher-ad-source-code-collision-summary-2026-06-27.json`](./osher-ad-source-code-collision-summary-2026-06-27.json)
- Import dry run:
  [`osher-ad-full-catalog-import-dry-run-2026-06-27.json`](./osher-ad-full-catalog-import-dry-run-2026-06-27.json)
- Import write:
  [`osher-ad-full-catalog-import-report-2026-06-27.json`](./osher-ad-full-catalog-import-report-2026-06-27.json)
- Import verify:
  [`osher-ad-full-catalog-import-verify-2026-06-27.json`](./osher-ad-full-catalog-import-verify-2026-06-27.json)

## Operational Counts

- Selected PriceFull files: `24`
- Selected PromoFull files: `24`
- Official store metadata rows: `24`; verified `24`
- Accepted source-code candidates: `3,142`
  - Global barcode candidates: `2,715`
  - Osher private candidates: `427`
- Blocked collision/unsupported/weighted candidates: `7,071`
- Accepted store-price rows: `44,631`
- Runtime distinct source products: `3,142`
- Runtime regular effective prices: `44,631`
- Private source codes written as `barcode_global` aliases: `0`
- Promo rows seen: `69,679`
- Safe promo rows applied to runtime: `0`

## Gates Preserved

- Collision-blocked and unsupported rows stayed out of runtime truth.
- Osher private codes are source-bound and require Osher receipt context.
- Osher remains out of short-code runtime matching until a separate Osher
  receipt/evaluator gate proves it safe.
- PromoFull rows are retained as staging evidence, but no promo price was
  materialized because all live promo rows were classified unsafe/ambiguous.
- Re-running the import replaces the owned runtime promo staging rows instead of
  appending duplicates.

## Production Boundary

This run makes the data operational in the local combined catalog database only.
Production promotion still requires a reviewed migration/import run against the
approved production target, production backup/rollback notes, and post-import
real receipt smoke evidence.
