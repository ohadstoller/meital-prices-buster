# Inside Category pointer collision-risk ranking

Audit date: 2026-07-13. Pointers ranked: 51. Frozen fish is excluded because it is already the reviewed v2 calibration pilot.

Rows are ordered globally by review priority after any confirmed incident; signal band is not the primary sort key. Scores order review work and are not probabilities. `lower_signal` requires zero observed direct dependency signals, but is not semantic approval or permission to defer. `insufficient_evidence` means the frozen evidence was incomplete.

Pre-deduplication overlaps are symmetric pair-level evidence. They remain visible for review but do not add lexical-signal points or determine a pointer band because this pass cannot attribute which pointer is overly broad.

Signal-band counts: high_signal=29, incident=0, insufficient_evidence=0, lower_signal=0, medium_signal=22.

| Rank | Pointer | Display term | Signal band | Lexical signal | Exposure | Review priority | Frozen v1 candidates | Source-dependent | Containment | Pre-dedupe overlaps |
|---:|---|---|---|---:|---:|---:|---:|---:|---:|---:|
| 1 | `body_wash` | תחליב רחצה | high_signal | 63 | 62.7 | 62.9 | 307 | 60 | 1 | 8 |
| 2 | `white_wine` | יין לבן | high_signal | 60 | 52.6 | 58.2 | 309 | 47 | 4 | 0 |
| 3 | `carbonated_drinks` | משקאות מוגזים | high_signal | 45 | 92 | 56.8 | 770 | 29 | 1 | 130 |
| 4 | `toothpaste` | משחת שיניים | high_signal | 55 | 47.8 | 53.2 | 223 | 80 | 0 | 0 |
| 5 | `red_wine` | יין אדום | medium_signal | 48 | 64.6 | 52.2 | 450 | 66 | 0 | 1 |
| 6 | `oat_drink` | משקה שיבולת שועל | high_signal | 55 | 34 | 49.8 | 134 | 19 | 0 | 5 |
| 7 | `fruits` | פירות | high_signal | 33 | 100 | 49.8 | 2985 | 153 | 5 | 469 |
| 8 | `vegetables` | ירקות | high_signal | 33 | 98 | 49.3 | 2875 | 132 | 11 | 33 |
| 9 | `laundry_powder` | אבקת כביסה | high_signal | 60 | 9.6 | 47.4 | 54 | 14 | 1 | 0 |
| 10 | `deodorant` | דאורדורנט | high_signal | 34 | 87.6 | 47.4 | 750 | 73 | 2 | 29 |
| 11 | `coffee` | קפה | high_signal | 35 | 81.8 | 46.7 | 501 | 48 | 4 | 17 |
| 12 | `dishwasher_detergent` | נוזל למדיח | high_signal | 57 | 15.4 | 46.6 | 72 | 17 | 0 | 0 |
| 13 | `bottled_water` | מים | medium_signal | 44 | 51 | 45.8 | 223 | 8 | 0 | 28 |
| 14 | `chocolate` | שוקולד | high_signal | 25 | 96 | 42.8 | 1708 | 217 | 3 | 106 |
| 15 | `wet_wipes` | מגבונים לחים | high_signal | 43 | 41.4 | 42.6 | 209 | 24 | 2 | 3 |
| 16 | `cheese` | גבינה | medium_signal | 25 | 94 | 42.3 | 966 | 185 | 0 | 88 |
| 17 | `flour` | קמח | high_signal | 31 | 75.6 | 42.2 | 455 | 20 | 4 | 46 |
| 18 | `tea` | תה | medium_signal | 28 | 79 | 40.8 | 659 | 30 | 0 | 11 |
| 19 | `chocolate_milk` | שוקו | high_signal | 32 | 65.5 | 40.4 | 286 | 27 | 3 | 59 |
| 20 | `ice_cream` | גלידה | high_signal | 33 | 60.9 | 40 | 355 | 73 | 1 | 23 |
| 21 | `canned_food` | קופסת שימורים | medium_signal | 45 | 23.7 | 39.7 | 113 | 10 | 0 | 34 |
| 22 | `pasta` | פסטה | medium_signal | 24 | 84.8 | 39.2 | 570 | 31 | 0 | 41 |
| 23 | `shampoo` | שמפו | high_signal | 23 | 87.4 | 39.1 | 749 | 19 | 3 | 12 |
| 24 | `breakfast_cereal` | דגני בוקר | high_signal | 41 | 30.7 | 38.4 | 132 | 23 | 2 | 17 |
| 25 | `beer` | בירה | medium_signal | 24 | 79.6 | 37.9 | 504 | 37 | 0 | 12 |
| 26 | `frozen_schnitzel` | שניצל קפוא | high_signal | 34 | 45 | 36.8 | 194 | 7 | 1 | 6 |
| 27 | `cream` | שמנת | high_signal | 29 | 58.4 | 36.4 | 244 | 24 | 1 | 66 |
| 28 | `bread` | לחם | medium_signal | 19 | 85.4 | 35.6 | 713 | 8 | 0 | 59 |
| 29 | `tuna` | טונה | high_signal | 22 | 72 | 34.5 | 465 | 7 | 2 | 12 |
| 30 | `soy_drink` | משקה סויה | high_signal | 41 | 14.4 | 34.4 | 43 | 3 | 1 | 0 |
| 31 | `hummus` | חומוס | high_signal | 23 | 63.3 | 33.1 | 265 | 6 | 4 | 11 |
| 32 | `pretzels` | בייגלה | high_signal | 22 | 62.9 | 32.2 | 280 | 17 | 2 | 12 |
| 33 | `grapes` | ענבים | high_signal | 41 | 4 | 31.8 | 27 | 1 | 1 | 2 |
| 34 | `cottage_cheese` | קוטג' | high_signal | 37 | 7.6 | 29.7 | 18 | 1 | 1 | 3 |
| 35 | `canola_oil` | שמן קנולה | high_signal | 35 | 13.9 | 29.7 | 66 | 3 | 1 | 4 |
| 36 | `rice` | אורז | medium_signal | 15 | 71.9 | 29.2 | 380 | 9 | 0 | 14 |
| 37 | `eggs` | ביצים | medium_signal | 17 | 54.9 | 26.5 | 282 | 15 | 0 | 15 |
| 38 | `mayonnaise` | מיונז | high_signal | 22 | 38.2 | 26.1 | 142 | 8 | 1 | 4 |
| 39 | `pastrami` | פסטרמה | medium_signal | 17 | 49.7 | 25.2 | 195 | 20 | 0 | 4 |
| 40 | `diapers` | חיתולים | high_signal | 25 | 24.1 | 24.8 | 80 | 48 | 0 | 0 |
| 41 | `sausages` | נקניקיות | medium_signal | 14 | 55.6 | 24.4 | 244 | 18 | 0 | 1 |
| 42 | `chicken_legs` | כרעיים | medium_signal | 19 | 36.5 | 23.4 | 213 | 2 | 0 | 0 |
| 43 | `bleach` | אקנומיקה | medium_signal | 23 | 19.5 | 22.1 | 77 | 13 | 0 | 0 |
| 44 | `chicken_breast` | חזה עוף | medium_signal | 22 | 17.8 | 21 | 111 | 5 | 0 | 2 |
| 45 | `ground_meat` | בשר טחון | medium_signal | 21 | 18.5 | 20.4 | 101 | 3 | 0 | 0 |
| 46 | `pita` | פיתות | medium_signal | 13 | 39.4 | 19.6 | 192 | 1 | 0 | 6 |
| 47 | `tomato_paste` | רסק עגבניות | medium_signal | 25 | 2 | 19.3 | 25 | 2 | 0 | 25 |
| 48 | `burekas` | בורקס | medium_signal | 10 | 37.4 | 16.9 | 118 | 3 | 0 | 18 |
| 49 | `ptitim` | פתיתים | medium_signal | 16 | 17.8 | 16.5 | 62 | 6 | 0 | 14 |
| 50 | `corn_schnitzel` | שניצל תירס | medium_signal | 18 | 2.9 | 14.2 | 17 | 1 | 0 | 1 |
| 51 | `ketchup` | קטשופ | medium_signal | 9 | 23.6 | 12.7 | 70 | 1 | 0 | 7 |
