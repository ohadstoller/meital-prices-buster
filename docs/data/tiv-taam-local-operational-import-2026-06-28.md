# Tiv Taam Local Operational Import - 2026-06-28

This is a local Postgres proof for adding Tiv Taam (`tiv_taam`,
`7290873255550`, `טיב טעם`) to the operational catalog path. It does not imply
Railway production data changes, customer-facing savings eligibility, or a
production deploy.

## Local Target

- Database: `postgresql:///meital_combined_tiv_taam_local_20260628`
- Base: cloned from the combined Shufersal/Rami Levy/Carrefour/Osher Ad local
  catalog database.
- Source portal: `https://url.publishedprices.co.il/login/`, username
  `TivTaam`, no password.
- Raw official files remain local under `data/official-catalogs/tiv-taam/...`;
  only curated evidence artifacts are tracked.

## Evidence Artifacts

- Manifest:
  [`tiv-taam-full-catalog-manifest-2026-06-28.json`](./tiv-taam-full-catalog-manifest-2026-06-28.json)
- Staging summary:
  [`tiv-taam-full-catalog-staging-summary-2026-06-28.json`](./tiv-taam-full-catalog-staging-summary-2026-06-28.json)
- Staging disposition:
  [`tiv-taam-phase2-staged-row-disposition-2026-06-28.json`](./tiv-taam-phase2-staged-row-disposition-2026-06-28.json)
- Store metadata write:
  [`tiv-taam-store-metadata-backfill-2026-06-28.json`](./tiv-taam-store-metadata-backfill-2026-06-28.json)
- Store metadata verify:
  [`tiv-taam-store-metadata-backfill-verify-2026-06-28.json`](./tiv-taam-store-metadata-backfill-verify-2026-06-28.json)
- Source-code collision gate:
  [`tiv-taam-source-code-collision-summary-2026-06-28.json`](./tiv-taam-source-code-collision-summary-2026-06-28.json)
- Import dry run:
  [`tiv-taam-full-catalog-import-dry-run-2026-06-28.json`](./tiv-taam-full-catalog-import-dry-run-2026-06-28.json)
- Import verify:
  [`tiv-taam-full-catalog-import-verify-2026-06-28.json`](./tiv-taam-full-catalog-import-verify-2026-06-28.json)
- DB state readback:
  [`tiv-taam-full-catalog-import-db-state-2026-06-28.json`](./tiv-taam-full-catalog-import-db-state-2026-06-28.json)
- Runtime readback:
  [`tiv-taam-runtime-readback-2026-06-28.json`](./tiv-taam-runtime-readback-2026-06-28.json)
- Real-receipt runtime replay:
  [`tiv-taam-real-receipt-runtime-replay-local-e2e-2026-06-28.json`](./tiv-taam-real-receipt-runtime-replay-local-e2e-2026-06-28.json)

## Operational Counts

- Selected PriceFull files: `53`
- Selected PromoFull files: `53`
- Official store metadata rows: `53`; verified `53`
- Accepted source-code candidates: `29,248`
  - New global barcode candidates: `15,592`
  - Global barcodes reused from an existing canonical product: `12,416`
  - Tiv private candidates: `1,240`
- Blocked collision/unsupported/weighted candidates: `1,944`
  - Unsupported codes: `73`
  - Weighted/internal codes: `1,871`
  - Conflicting identity rows: `0`
  - Existing global barcode canonical conflicts: `0`
- Accepted store-price rows: `546,617`
- Runtime distinct source products: `29,248`
- Runtime regular effective prices: `546,617`
- Private source codes written as `barcode_global` aliases: `0`
- Promo rows staged: `1,298,023`
- Safe promo rows applied to runtime: `0`

## Cross-Chain Reuse

Tiv global barcodes that already had exactly one canonical barcode identity in
the combined local catalog were kept and attached to that existing product.
That preserves cross-chain price comparison for identical global barcodes
instead of removing useful Tiv rows.

Tiv private codes remain source-bound. The runtime can use them only with a
compatible Tiv receipt/store context, and Tiv remains out of short-code matching
until a separate Tiv receipt/evaluator gate proves it safe.

## E2E Boundary

Fresh image OCR e2e was blocked in this worktree because no Google Vision API
key is available. The next-best local proof replayed three prior successful
real-receipt OCR artifacts through `/api/scan`, `/api/chat-step`, and
`/api/share` against the Tiv combined local DB:

- Receipts replayed: `3`
- Input rows: `23`
- Customer-facing cheaper products: `21`
- Located-but-not-cheaper rows: `2`
- True unmatched rows: `0`
- Tiv Taam cheapest products found: `0`

This proves the Tiv-augmented local DB does not break the existing Shufersal,
Rami Levy, and Carrefour receipt flows. It does not prove a fresh Tiv receipt
scan, because no Tiv receipt sample was available and image OCR could not run
without the provider key.

## Gates Preserved

- Intra-chain conflicting identities, unsupported rows, and weighted/internal
  rows stayed out of runtime truth.
- Single existing global barcode canonicals are reused for cross-chain price
  comparison.
- Tiv private codes are source-bound and require Tiv receipt context.
- Tiv remains out of short-code runtime matching.
- PromoFull rows are retained as staging evidence, but no promo price was
  materialized because all live promo rows stayed unsafe/ambiguous.

## Production Boundary

This run makes the data operational in the local combined catalog database only.
Production promotion still requires a reviewed import run against the approved
production target, backup/rollback notes, post-import real receipt smoke
evidence, and a Railway deploy after this branch is merged to `main`.
