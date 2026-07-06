# Probable Top Supermarket Products Workbook

## Artifact

Workbook:
[`probable_top_supermarket_products_israel_2026-07-06.xlsx`](./probable_top_supermarket_products_israel_2026-07-06.xlsx)

Generator CSV snapshot:
[`probable_top_supermarket_products_israel_product_list_2026-07-06.csv`](./probable_top_supermarket_products_israel_product_list_2026-07-06.csv)

Source:
user-provided workbook received on 2026-07-06 and copied into `docs/data/`.

Committed copy:

- Size: 40,948 bytes.
- SHA-256:
  `e92ffffd1b87d530ba9026d916d587989578ec025af98dc03c3a335573802301`.

CSV snapshot:

- Sheet: `Product List`.
- Rows: 429 including the header row.
- Size: 147,865 bytes.
- SHA-256:
  `0caaefe68b0a23787a57f54f324573a612cb389cd2c7f2898f7508628d1a1459`.

## Purpose

This workbook is a demand-priority seed list for insight-bank expansion. It is
not treated as official unit-sales truth and is not treated as a SKU/barcode
source. The implementation uses it to prioritize which generic product concepts
to search for in the local catalog and store-price database.

## Workbook Shape

- Sheets: `Product List`, `Summary`, `Sources`.
- Product rows: 428.
- Product buckets:
  - Top 100: 125 rows.
  - Top 200: 164 rows.
  - Top 300: 112 rows.
  - Top 500: 27 rows.

## Main Product Categories

| Category | Product concepts |
| --- | ---: |
| מזון יבש ובישול | 69 |
| ירקות ופירות | 56 |
| חלב, ביצים ומוצרי חלב | 44 |
| בשר, עוף, דגים וחלבון | 37 |
| ניקיון וחד-פעמי | 35 |
| שימורים, רטבים וממרחים | 33 |
| משקאות | 31 |
| דגני בוקר, חטיפים ומתוקים | 31 |
| לחם ומאפים | 27 |
| קפואים ומוכנים | 23 |
| טואלטיקה ופארם | 22 |
| תינוקות וילדים | 13 |
| חיות מחמד | 7 |

## Planning Decision

Use the workbook only as the first ranking signal. Product-family candidates must
also be backed by local catalog evidence: representative catalog rows, chain and
store coverage, recent price rows, family width, and ambiguity checks.

For broad concepts such as meat, baby products, cleaning, or high-concentration
brands, v1 still materializes reviewed product-family anchors. It does not add
direct runtime category-only or brand-only insight matching.
