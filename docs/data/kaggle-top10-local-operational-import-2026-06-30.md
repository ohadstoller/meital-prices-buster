# Kaggle Top-10 Local Operational Import - 2026-06-30

This is local-only operational import evidence for the Kaggle supermarket
snapshot. No Railway database, production database, or live deployment was
written.

## Cleanup And DB Creation

Freed local disk by removing superseded local Postgres databases and generated
`tmp/` artifacts. Kept the source DB and Kaggle zip:

- Kept source DB: `postgresql:///meital_combined_tiv_taam_local_20260628`
- Created target DB: `postgresql:///meital_combined_top10_local_20260629`
- Source archive kept: `data-full-temp/israeli-supermarkets-2024.zip`
- Free space after import: about `91 GiB`
- Target DB size after import: about `30 GB`

The target DB was cloned from the Tiv combined local DB, then imported in this
order: Yohananof, Mahsanei Hashuk, Victory, Zol VeGadol.

## Operational Counts

Post-import aggregate counts in
`postgresql:///meital_combined_top10_local_20260629`:

| Chain | Stores | Source products | Store prices | Effective prices |
| --- | ---: | ---: | ---: | ---: |
| Carrefour | 150 | 18,684 | 787,175 | 787,175 |
| Mahsanei Hashuk | 71 | 12,622 | 224,767 | 224,767 |
| Osher Ad | 24 | 8,372 | 134,397 | 179,028 |
| Rami Levy | 34 | 4,205 | 8,214 | 8,214 |
| Shufersal | 421 | 36,792 | 2,281,929 | 2,281,929 |
| Tiv Taam | 53 | 24,499 | 428,315 | 428,315 |
| Victory | 70 | 8,550 | 356,248 | 356,248 |
| Yohananof | 46 | 10,151 | 297,743 | 297,743 |
| Zol VeGadol | 34 | 7,235 | 83,360 | 83,360 |

The four new chains have `0` private/local codes written as
`barcode_global` aliases and `0` rows in `chain_short_code_candidates`.

## New Chain Import Results

| Chain | Staging snapshot | Accepted source products | Accepted store prices | Existing global canonical reuse | Private source-bound codes | Blocked collision codes | Safe promo effective rows |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Yohananof | 76 | 10,151 | 297,743 | 5,467 | 1,062 | 6,382 | 18 |
| Mahsanei Hashuk | 78 | 12,622 | 224,767 | 4,872 | 3,332 | 13,502 | 0 |
| Victory | 80 | 8,550 | 356,248 | 5,860 | 912 | 6,868 | 0 |
| Zol VeGadol | 82 | 7,235 | 83,360 | 5,205 | 737 | 7,017 | 551 |

Zol VeGadol import and verify were run with
`NODE_OPTIONS=--max-old-space-size=8192` because its expanded PromoFull
evidence has `632,384` staged promo rows. The default Node heap was not enough
for the current import script to build the full promo-aware plan in memory.

## Eilat Exclusions

Applied reviewed Eilat exclusions to the top-10 DB with
[`top10-eilat-store-exclusions-apply-2026-06-30.json`](./top10-eilat-store-exclusions-apply-2026-06-30.json).

Mahsanei Hashuk active exclusions:

| Store | City | Name | Reason |
| --- | --- | --- | --- |
| `098` | `אילת` | `98 אילת` | `tax_free_eilat` |
| `274` | `אילת` | `274 ברקת אילת מחסני השוק` | `tax_free_eilat` |

Mahsanei store `096` stayed rejected/review-only because it is an online Eilat
label with blank city/address evidence.

## Evidence Files

- [`kaggle-supermarkets-2024-yohananof-summary.json`](./kaggle-supermarkets-2024-yohananof-summary.json)
- [`yohananof-source-code-collision-summary-2026-06-30.json`](./yohananof-source-code-collision-summary-2026-06-30.json)
- [`kaggle-supermarkets-2024-mahsani-hashuk-summary.json`](./kaggle-supermarkets-2024-mahsani-hashuk-summary.json)
- [`mahsani-hashuk-source-code-collision-summary-2026-06-30.json`](./mahsani-hashuk-source-code-collision-summary-2026-06-30.json)
- [`kaggle-supermarkets-2024-victory-summary.json`](./kaggle-supermarkets-2024-victory-summary.json)
- [`victory-source-code-collision-summary-2026-06-30.json`](./victory-source-code-collision-summary-2026-06-30.json)
- [`kaggle-supermarkets-2024-zol-vebegadol-summary.json`](./kaggle-supermarkets-2024-zol-vebegadol-summary.json)
- [`zol-vebegadol-source-code-collision-summary-2026-06-30.json`](./zol-vebegadol-source-code-collision-summary-2026-06-30.json)

Detailed staging/write/verify JSON reports and full collision reports are
local-only under `tmp/top10-import-2026-06-30/` or ignored `docs/data/*`
generated report names. They are not intended for commit/review.
