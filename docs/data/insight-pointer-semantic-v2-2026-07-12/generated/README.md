# Insight Pointer Expansion

This directory is a local proof and activation-readiness artifact for
52 Hebrew product-name pointers. It does not import
insights, activate insight rows in a database, write store prices, change
runtime matching, or call an LLM during scan.

The source-family anchors remain review-only. Legacy v1 exact-canonical rows may
still satisfy the existing generated-insight dry-run contract. The legacy bulk
importer accepts only v1 rows and remains write-frozen. Semantic-v2 rows can be
activated only by the separate pointer-scoped promotion CLI after a human-attested
corpus and target-bound packet prove current inventory, hostile-corpus, conflict,
quarantine, database-identity, and zero-live-session gates.

## Command

```bash
pnpm --dir web insights:proof:pointers -- --database-url postgresql:///meital_combined_top10_local_20260629 --output-dir docs/data/insight-pointer-semantic-v2-2026-07-12/generated --quarantine-manifest docs/data/insight-pointer-semantic-v2-2026-07-12/quarantine-manifest.json --no-anchor-limit --example-limit 12 --format json
```

## Source

- Mode: `read_only_pointer_proof`
- Generated at: `2026-07-12T16:24:41.100Z`
- Database: `meital_combined_top10_local_20260629`
- Read-only guard: `BEGIN READ ONLY`

## Semantic safety

- Quarantine revision: `1`
- Quarantine manifest hash: `sha256:f8841ffb9cf99d70235ab52442ecdad70905979f3588b054e21f45a28f5557b3`

## Files

- `pointer-specs.json`: reviewed pointer definitions and token gates.
- `anchors.jsonl`: review-only generated candidate anchors, including
  source-product-family anchors and exact canonical-product anchors.
- `examples.jsonl`: matched, ambiguous, and rejected catalog examples.
- `semantic-decisions.jsonl`: field-aware semantic decisions, including
  blocked and review-required canonical groups that never become activation rows.
- `summary.json`: full proof report with metadata and safety flags.
- `import-dry-run-summary.json`: existing generated-insight import dry run.
- `approved-pointer-copy.json`: the approved Hebrew pointer texts.
- `approved-canonical-candidates.jsonl`: approved exact canonical-product
  generated candidates, deduped to one row per canonical product.
- `approved-canonical-importable-rows.jsonl`: legacy v1 rows accepted by the
  current dry-run contract. Semantic-v2 rows are excluded until a future scoped
  importer validates the full promotion packet.
- `approved-canonical-import-dry-run-summary.json`: dry run separating legacy
  importable rows from semantic-v2 rows that still lack complete promotion gates.
- `fake-receipt-e2e-summary.json`: local fake-receipt scan smoke plus full
  local catalog pointer coverage counts, when generated separately.

Git tracking note: this directory commits only `README.md` and `.gitignore`.
The JSON/JSONL files are local operational import artifacts; regenerate them
with the command above when a fresh import packet is needed.

## Counts

| Pointer | ID | Matched source products | Matched canonical products | Ambiguous rows | Rejected rows | Source-family anchors | Canonical anchors | Total anchors |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| דגני בוקר | breakfast_cereal | 202 | 133 | 10 | 130898 | 189 | 133 | 322 |
| גבינה | cheese | 1882 | 994 | 382 | 128846 | 1629 | 994 | 2623 |
| קפה | coffee | 946 | 520 | 25 | 130139 | 819 | 520 | 1339 |
| חיתולים | diapers | 162 | 80 | 0 | 130948 | 67 | 80 | 147 |
| טונה | tuna | 790 | 483 | 100 | 130220 | 616 | 483 | 1099 |
| מים | bottled_water | 380 | 239 | 30 | 130700 | 289 | 239 | 528 |
| משקאות מוגזים | carbonated_drinks | 1732 | 826 | 10 | 129368 | 1351 | 826 | 2177 |
| ביצים | eggs | 412 | 282 | 0 | 130698 | 294 | 282 | 576 |
| לחם | bread | 1128 | 714 | 127 | 129855 | 1028 | 714 | 1742 |
| פיתות | pita | 323 | 209 | 0 | 130787 | 280 | 209 | 489 |
| אורז | rice | 810 | 441 | 162 | 130138 | 703 | 441 | 1144 |
| פסטה | pasta | 1168 | 606 | 85 | 129857 | 1032 | 606 | 1638 |
| פתיתים | ptitim | 150 | 70 | 0 | 130960 | 124 | 70 | 194 |
| שוקולד | chocolate | 3095 | 1768 | 877 | 127138 | 2788 | 1768 | 4556 |
| קטשופ | ketchup | 160 | 71 | 0 | 130950 | 135 | 71 | 206 |
| גלידה | ice_cream | 720 | 469 | 31 | 130359 | 661 | 469 | 1130 |
| תה | tea | 978 | 755 | 41 | 130091 | 915 | 755 | 1670 |
| מיונז | mayonnaise | 256 | 151 | 3 | 130851 | 227 | 151 | 378 |
| שמן קנולה | canola_oil | 113 | 69 | 63 | 130934 | 97 | 69 | 166 |
| חומוס | hummus | 617 | 268 | 45 | 130448 | 489 | 268 | 757 |
| אבקת כביסה | laundry_powder | 88 | 54 | 0 | 131022 | 67 | 54 | 121 |
| נוזל למדיח | dishwasher_detergent | 109 | 72 | 0 | 131001 | 89 | 72 | 161 |
| דאורדורנט | deodorant | 1216 | 765 | 0 | 129894 | 1020 | 765 | 1785 |
| שמפו | shampoo | 1178 | 758 | 42 | 129890 | 1086 | 758 | 1844 |
| אקנומיקה | bleach | 123 | 77 | 0 | 130987 | 107 | 77 | 184 |
| שניצל קפוא | frozen_schnitzel | 357 | 200 | 56 | 130697 | 335 | 200 | 535 |
| שניצל תירס | corn_schnitzel | 56 | 18 | 0 | 131054 | 45 | 18 | 63 |
| קופסת שימורים | canned_food | 167 | 119 | 0 | 130943 | 144 | 119 | 263 |
| בירה | beer | 840 | 506 | 17 | 130253 | 743 | 506 | 1249 |
| יין אדום | red_wine | 572 | 450 | 10 | 130528 | 545 | 450 | 995 |
| יין לבן | white_wine | 376 | 312 | 85 | 130649 | 356 | 312 | 668 |
| דג קפוא | frozen_fish | 123 | 106 | 822 | 1018 | 0 | 106 | 106 |
| ירקות | vegetables | 4867 | 3173 | 710 | 125533 | 4117 | 3173 | 7290 |
| פירות | fruits | 5291 | 3241 | 1005 | 124814 | 4785 | 3241 | 8026 |
| ענבים | grapes | 327 | 212 | 199 | 130584 | 286 | 212 | 498 |
| קוטג' | cottage_cheese | 66 | 19 | 0 | 131044 | 53 | 19 | 72 |
| שמנת | cream | 700 | 342 | 177 | 130233 | 591 | 342 | 933 |
| שוקו | chocolate_milk | 548 | 299 | 272 | 130290 | 508 | 299 | 807 |
| משקה שיבולת שועל | oat_drink | 279 | 161 | 72 | 130759 | 239 | 161 | 400 |
| משקה סויה | soy_drink | 105 | 46 | 0 | 131005 | 89 | 46 | 135 |
| חזה עוף | chicken_breast | 124 | 111 | 2 | 130984 | 109 | 111 | 220 |
| בשר טחון | ground_meat | 134 | 101 | 1 | 130975 | 128 | 101 | 229 |
| כרעיים | chicken_legs | 238 | 213 | 0 | 130872 | 211 | 213 | 424 |
| נקניקיות | sausages | 458 | 248 | 10 | 130642 | 395 | 248 | 643 |
| פסטרמה | pastrami | 389 | 195 | 0 | 130721 | 342 | 195 | 537 |
| בורקס | burekas | 235 | 118 | 0 | 130875 | 219 | 118 | 337 |
| בייגלה | pretzels | 593 | 299 | 3 | 130514 | 525 | 299 | 824 |
| מגבונים לחים | wet_wipes | 280 | 209 | 9 | 130821 | 236 | 209 | 445 |
| רסק עגבניות | tomato_paste | 33 | 25 | 7 | 131070 | 27 | 25 | 52 |
| משחת שיניים | toothpaste | 369 | 227 | 1 | 130740 | 294 | 227 | 521 |
| תחליב רחצה | body_wash | 565 | 312 | 37 | 130508 | 502 | 312 | 814 |
| קמח | flour | 901 | 505 | 39 | 130170 | 824 | 505 | 1329 |

- Source-family anchors: 32750
- Exact canonical-product anchors: 22641
- Matched source products represented: 35204
- Matched canonical products represented: 21120

## Import Dry Run

- Source candidates: 55391
- Importable rows: 0
- Blocked rows: 55391
- Review-only blocked rows: 55391
- Needs-fact-check blocked rows: 55391
- Missing-copy blocked rows: 55391

The original proof anchors in `anchors.jsonl` are intentionally
`reviewStatus=candidate`, `claimLevel=needs_fact_check`, and have no
`insightText`. The proof dry run must therefore keep `importableRows=0`; this
review-only output is not the scoped v2 promotion packet.

## Approved Canonical Activation Dry Run

- Copy reviewer: `user_supplied_pointer_copy`
- Approved at: `2026-07-12T16:24:41.100Z`
- Approved canonical candidates: 19686
- Source canonical anchors: 22641
- Duplicate canonical anchors skipped: 0
- Importable rows: 19580
- Blocked rows: 106
- Replay matched candidates: 19686
- Replay no-match candidates: 0

The approved canonical rows use `scopeType=exact_product`,
`matchScope=exact_only`, and a populated `canonicalProductId`. Legacy v1 rows
retain their existing review contract. Semantic-v2 rows remain blocked from the
importable output until complete inventory, hostile-corpus, conflict, and
quarantine promotion evidence is attached. No raw OCR substring pointer matching
is introduced.

## Fake Receipt E2E

`fake-receipt-e2e-summary.json`, when present, records a local scan smoke using
representative rows from the generated operational import packet.
