# Kaggle Top-10 Local Import Readiness - 2026-06-29

This is local-only evidence for the full Kaggle supermarket snapshot import
work. No Railway database, production database, or live deployment was written.

Superseded execution note: the local operational import was completed on
2026-06-30 in `postgresql:///meital_combined_top10_local_20260629`. See
[`kaggle-top10-local-operational-import-2026-06-30.md`](./kaggle-top10-local-operational-import-2026-06-30.md).

## Snapshot

- Source archive: `data-full-temp/israeli-supermarkets-2024.zip`
- Archive SHA-256: `ed82e7586214d801f11b7a6ec40fde5ffe6b2d354fe1930b2f6fcdd0b85b83cf`
- Zip entries: `358`
- Uncompressed size: `30,039,625,561` bytes
- Handling: streaming reads from the zip; the archive was not fully extracted.
- Temp-data cleanup: the bad partial extraction folders were removed; the local
  temp-data directory is ignored by git.

## Implemented Import Surface

- Added `web/scripts/db/stage-kaggle-supermarket-snapshot.mjs`.
- Added the four cheapest-chain Kaggle mappings:
  `yohananof`, `mahsani_hashuk`, `victory`, and `zol_vebegadol`.
- Wired the new chains into the full-chain source-code collision report and
  full-chain catalog import scripts.
- Added `meital_combined_top10_local_20260629` to the local-only DB allowlists
  for staging, collision, import, and verify commands.
- Added runtime exact-source chain classification for the four new chains.
- Kept new chains out of short-code matching allowlists.
- Added Mahsanei Hashuk Eilat exclusion handling for reviewed stores `098` and
  `274`, with store `096` left as review-only because its city/address fields
  are blank.

## Read-Only Snapshot Counts

These reports were generated without writing to Postgres:

| Chain | PriceFull rows seen | Normalized staging rows | Price stores | Store metadata rows | Promo rows seen | Parsed promo rows | Safe promo rows | Duplicates | Skipped price rows | Eilat candidates |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Yohananof | 937,926 | 623,680 | 46 | 51 | 102,108 | 21,996 | 232 | 11,270 | 302,976 | 0 |
| Mahsanei Hashuk | 1,543,441 | 998,467 | 71 | 71 | 504,857 | 0 | 0 | 79,595 | 465,379 | 3 |
| Victory | 1,217,142 | 833,117 | 70 | 70 | 488,102 | 0 | 0 | 2 | 384,023 | 0 |
| Zol VeGadol | 405,883 | 200,654 | 34 | 35 | 99,677 | 632,384 | 4,038 | 98,207 | 107,022 | 0 |

Committed compact reports:

- [`kaggle-supermarkets-2024-yohananof-summary.json`](./kaggle-supermarkets-2024-yohananof-summary.json)
- [`kaggle-supermarkets-2024-mahsani-hashuk-summary.json`](./kaggle-supermarkets-2024-mahsani-hashuk-summary.json)
- [`kaggle-supermarkets-2024-victory-summary.json`](./kaggle-supermarkets-2024-victory-summary.json)
- [`kaggle-supermarkets-2024-zol-vebegadol-summary.json`](./kaggle-supermarkets-2024-zol-vebegadol-summary.json)

Promo evidence is conservative. Yohananof and Zol VeGadol produced safe
single-item promo evidence candidates. Mahsanei Hashuk and Victory PromoFull
files were readable, but their current shape did not normalize into safe promo
rows, so their first operational import should materialize regular prices only.

## Eilat Exclusion Evidence

Mahsanei Hashuk store candidates from the Kaggle store file:

| Store | Subchain | Status | City | Address | Store name |
| --- | --- | --- | --- | --- | --- |
| `096` | `001` | Review-only | blank | blank | `96 אינטרנט אילת` |
| `098` | `001` | Eilat exclusion candidate | `אילת` | `הספן 1` | `98 אילת` |
| `274` | `002` | Eilat exclusion candidate | `אילת` | `ברקת 13` | `274 ברקת אילת מחסני השוק` |

The implementation records exclusions through `store_comparison_exclusions`.
It does not delete source rows or strip store evidence from staging.

## Blocked DB Execution Gate

The intended local candidate database is
`postgresql:///meital_combined_top10_local_20260629`, cloned from
`postgresql:///meital_combined_tiv_taam_local_20260628`.

That clone/import was not executed because the local disk is short on space:

- Current source DB size: `26,743,186,211` bytes
- Local free space at the workspace volume: about `18 GiB`
- Target DB readback: no `meital_combined_top10_local_20260629` database exists

Do not drop older local DBs automatically. Free or move local Postgres storage
first, then run the staged import sequence below.

## Continuation Commands

After disk space is available:

```bash
createdb -T meital_combined_tiv_taam_local_20260628 meital_combined_top10_local_20260629
cd web
```

For each chain in this order:
`yohananof`, `mahsani_hashuk`, `victory`, `zol_vebegadol`:

```bash
node scripts/db/stage-kaggle-supermarket-snapshot.mjs \
  --zip ../data-full-temp/israeli-supermarkets-2024.zip \
  --chain <chain> \
  --include-promos \
  --database-url postgresql:///meital_combined_top10_local_20260629 \
  --write-staging \
  --manifest-output ../docs/data/<chain>-kaggle-staging-write-2026-06-29.json

node scripts/db/report-full-chain-source-code-collisions.mjs \
  --chain <chain> \
  --staging-import-snapshot-id <snapshot_id> \
  --database-url postgresql:///meital_combined_top10_local_20260629 \
  --report-detail full \
  > ../docs/data/<chain>-source-code-collision-full-2026-06-29.json

node scripts/db/import-full-chain-catalog.mjs \
  --chain <chain> \
  --staging-import-snapshot-id <snapshot_id> \
  --collision-report ../docs/data/<chain>-source-code-collision-full-2026-06-29.json \
  --database-url postgresql:///meital_combined_top10_local_20260629 \
  --write \
  > ../docs/data/<chain>-full-catalog-import-write-2026-06-29.json

node scripts/db/import-full-chain-catalog.mjs \
  --chain <chain> \
  --staging-import-snapshot-id <snapshot_id> \
  --collision-report ../docs/data/<chain>-source-code-collision-full-2026-06-29.json \
  --database-url postgresql:///meital_combined_top10_local_20260629 \
  --verify-only \
  > ../docs/data/<chain>-full-catalog-import-verify-2026-06-29.json
```

Keep promos evidence-only unless the chain report proves the candidate rows are
single-item, unambiguous, and safe to materialize.
