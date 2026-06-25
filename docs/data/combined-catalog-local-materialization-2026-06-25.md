# Combined Catalog Local Materialization - 2026-06-25

## Scope

Created a local combined operational-catalog candidate database:

- `postgresql:///meital_combined_catalog_local_20260625`

The database was cloned from the current broad Shufersal local database:

- `postgresql:///meital_shufersal_local_20260624`

Then the full accepted Rami Levy catalog import was staged and written into the
clone. The original Shufersal database and Railway transfer dumps were not
mutated.

## Rami Levy Import Evidence

- Raw source cache:
  `data/official-catalogs/rami-levy/pricefull/snapshot-2026-06-25`
- Staging write:
  `rami-levy-combined-catalog-staging-write-2026-06-25.json`
- Collision gate:
  `rami-levy-combined-source-code-collision-summary-2026-06-25.json`
- Store metadata backfill:
  `rami-levy-combined-store-metadata-backfill-2026-06-25.json`
- Import dry-run:
  `rami-levy-combined-full-catalog-import-dry-run-2026-06-25.json`
- Import write:
  `rami-levy-combined-full-catalog-import-report-2026-06-25.json`
- Import verify:
  `rami-levy-combined-full-catalog-import-verify-2026-06-25.json`
- Runtime targeted smoke:
  `combined-catalog-runtime-targeted-smoke-2026-06-25.json`
- Combined short-code materialization:
  `combined-chain-short-code-candidates-write-2026-06-25.json`
- Local transfer dump:
  `tmp/db-transfer/combined-catalog-runtime-20260625T101759+0300.dump`

## Final Chain Counts

| Chain | Stores | Source products | Store prices | Effective store prices | Staging rows |
| --- | ---: | ---: | ---: | ---: | ---: |
| `shufersal` | 421 | 36,792 | 2,281,929 | 2,281,929 | 2,370,749 |
| `rami_levy` | 34 | 4,205 | 8,214 | 8,214 | 115,459 |

Final `chain_short_code_candidates` counts:

| Chain | Active runtime | Blocked ambiguous |
| --- | ---: | ---: |
| `shufersal` | 97,483 | 12,893 |
| `rami_levy` | 11,629 | 158 |

Rami Levy accepted import counts:

- Accepted candidates: `4,205`
- Accepted global codes: `3,929`
- Accepted chain-private codes: `276`
- Accepted source/store-price rows: `8,214`
- Blocked collision/weighted codes: `14,122`
- Private codes written as `barcode_global` aliases: `0`

The small legacy Rami POC slice from store `055` was removed from the combined
candidate after import because it was not part of the full-catalog snapshot.

## Runtime Smoke

`combined-catalog-runtime-targeted-smoke-2026-06-25.json` verified:

- Rami Levy private exact code `7290000005998` returns `33` Rami catalog rows.
- Rami Levy chain short code `000019` resolves to global code `7297395000019`.
- Shufersal global exact code `7290016509786` returns `421` Shufersal catalog
  rows.

This artifact is targeted runtime-catalog readback evidence. Browser scan e2e
coverage is verified separately and does not imply this local combined catalog
has been promoted to Railway.

## Boundaries

- This is a local Postgres materialization only.
- No Railway production database write is implied by this artifact.
- Store metadata for the Rami full import is still placeholder-only until an
  official Rami store metadata source is identified and imported.
- Customer-facing cheaper claims remain gated by evaluator and smoke evidence.
- The detailed full staging and collision-row reports were kept as local
  debugging artifacts under `tmp/rami-levy-local-evidence-2026-06-25/`; this
  committed evidence keeps compact summaries and verification counts only.
