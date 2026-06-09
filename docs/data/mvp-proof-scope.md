# MVP Proof Scope Data Artifact

**Status:** DB-independent proof-scope artifact
**Source plan:** [`../../.omx/plans/backend-mvp-proof-scope-20260608T213653Z.md`](../../.omx/plans/backend-mvp-proof-scope-20260608T213653Z.md)
**Created:** 2026-06-09

This artifact defines the first backend MVP proof dataset. It is intentionally not an import, seed script, OCR benchmark, runtime matcher, or frontend contract. All IDs here are local proof handles until a later implementation slice maps them to source rows and database IDs.

## Scope Boundaries

- Chains: Shufersal + Rami Levy only.
- Store scope: one primary locked-candidate store per chain.
- Active products: 24 manual-review canonical seed candidates.
- Receipt proof: 4 matching-demo receipt placeholders.
- Gold set: 52 draft labeled cases; none are approved for auto-accept yet.
- Precision rule: false positives must be `0` before live proof.
- Coverage rule: missed matches are acceptable and reported separately.

## Locked-Candidate Stores

These stores are the human proof target. They are not final import rows until a later source-resolution slice confirms `chain_code`, `external_store_id`, source-row presence, freshness, and selected-product row counts.

| store_ref | chain_key | chain_name | candidate_store_name | address | city | status | source_resolution_gate |
|---|---|---|---|---|---|---|---|
| `store_shufersal_express_ramat_gan_haraa_152` | `shufersal` | Shufersal | `שופרסל אקספרס רמת גן - הרא"ה 152` | `הרא"ה 152` | Ramat Gan | `locked_candidate` | Resolve official/import source row before import |
| `store_rami_levy_ramat_hahayal_dvora_127` | `rami_levy` | Rami Levy | `רמת החייל דבורה הנביאה 127` | `דבורה הנביאה 127` | Tel Aviv-Yafo | `locked_candidate` | Resolve source `external_store_id` and product rows before import |

## Fallback-Only Store Registry

Fallback stores are not active proof stores. They cannot be imported, labeled, or used for receipt proof unless a primary candidate fails source resolution or selected-product coverage.

| store_ref | chain_key | fallback_candidate | trigger | status |
|---|---|---|---|---|
| `store_shufersal_sheli_hayarden_90` | `shufersal` | `שופרסל שלי הירדן 90, רמת גן` | Primary Shufersal candidate is absent from source rows or lacks usable selected-product coverage | `fallback_only` |
| `store_rami_levy_nearby_source_resolved_metro` | `rami_levy` | Later promotion record must name exactly one source-resolved Rami Levy branch in the Tel Aviv/Ramat Gan/Givat Shmuel metro area | Primary Rami Levy candidate is absent from source rows or lacks usable selected-product coverage | `fallback_only` |

Source-row presence may be verified by read-only source inspection before import. Actual DB import remains out of scope until the later import phase. A fallback promotion must record the selected source row, distance/tie-break rule, freshness, and selected-product coverage before the fallback can be used.

## Artifact-Local Identifier Rules

| local_key | meaning | later_mapping |
|---|---|---|
| `canonical_key` | Stable proof-local canonical product handle | Later maps to `canonical_products.id` |
| `store_ref` | Stable proof-local store handle | Later maps to `stores.id` after `chain_code + external_store_id` resolution |
| `receipt_ref` | Stable proof-local demo receipt handle | Later maps to receipt artifacts and, where possible, source products by line |
| `case_id` | Stable proof-local gold-set case handle | Stays evaluator-local for reporting |

`unit_of_measure` is not a canonical seed field in this artifact because the current `canonical_products` table does not persist it.

## Matching-Demo Receipt Placeholders

These 4 receipt placeholders support product identity proof and chat/API demonstration planning only. They do not prove OCR quality, live imported-price readiness, or the later 10-receipt OCR provider benchmark.

| receipt_ref | chain_key | store_ref | required_lines | canonical_overlap_min | required_near_miss_pressure | image_status | notes |
|---|---|---|---:|---:|---|---|---|
| `receipt_shufersal_demo_01` | `shufersal` | `store_shufersal_express_ramat_gan_haraa_152` | 12-20 | 8 | dairy percent or package-size conflict | `placeholder_needed` | Real receipt preferred; manual lines allowed only for matching proof |
| `receipt_shufersal_demo_02` | `shufersal` | `store_shufersal_express_ramat_gan_haraa_152` | 12-20 | 8 | private-label, variant, or multipack conflict | `placeholder_needed` | Strip payment, loyalty, and personal data |
| `receipt_rami_levy_demo_01` | `rami_levy` | `store_rami_levy_ramat_hahayal_dvora_127` | 12-20 | 8 | dairy percent or package-size conflict | `placeholder_needed` | Preserve Hebrew product names verbatim |
| `receipt_rami_levy_demo_02` | `rami_levy` | `store_rami_levy_ramat_hahayal_dvora_127` | 12-20 | 8 | private-label, weighted/internal, or multipack conflict | `placeholder_needed` | Manual/demo fixture lines do not satisfy OCR benchmark |

## Canonical Seed Product Definitions

All canonical products below are manual-review seed candidates. `source_evidence_refs` stays `source_resolution_pending` until a later read-only source inspection or receipt labeling slice attaches source rows and receipt lines.

| canonical_key | canonical_name | normalized_name | brand | manufacturer_name | category | quantity_value | quantity_unit | pack_count | review_status | seed_reason | source_evidence_refs |
|---|---|---|---|---|---|---:|---|---:|---|---|---|
| `cp_tnuva_milk_3pct_1l` | `חלב תנובה 3% 1 ליטר` | `חלב תנובה 3% 1 ליטר` | `תנובה` | `תנובה` | `dairy_chilled` | 1 | `ליטר` | 1 | `manual` | Common dairy item; percent-sensitive near misses | `source_resolution_pending` |
| `cp_tara_milk_3pct_1l` | `חלב טרה 3% 1 ליטר` | `חלב טרה 3% 1 ליטר` | `טרה` | `טרה` | `dairy_chilled` | 1 | `ליטר` | 1 | `manual` | Common dairy item; brand-sensitive near misses | `source_resolution_pending` |
| `cp_tnuva_cottage_5pct_250g` | `קוטג תנובה 5% 250 גרם` | `קוטג תנובה 5% 250 גרם` | `תנובה` | `תנובה` | `dairy_chilled` | 250 | `גרם` | 1 | `manual` | High-frequency dairy; percent and size-sensitive | `source_resolution_pending` |
| `cp_tara_cottage_5pct_250g` | `קוטג טרה 5% 250 גרם` | `קוטג טרה 5% 250 גרם` | `טרה` | `טרה` | `dairy_chilled` | 250 | `גרם` | 1 | `manual` | Brand-sensitive cottage near miss | `source_resolution_pending` |
| `cp_tnuva_white_cheese_5pct_250g` | `גבינה לבנה תנובה 5% 250 גרם` | `גבינה לבנה תנובה 5% 250 גרם` | `תנובה` | `תנובה` | `dairy_chilled` | 250 | `גרם` | 1 | `manual` | Common dairy; percent-sensitive | `source_resolution_pending` |
| `cp_tnuva_sour_cream_15pct_200ml` | `שמנת חמוצה תנובה 15% 200 מל` | `שמנת חמוצה תנובה 15% 200 מל` | `תנובה` | `תנובה` | `dairy_chilled` | 200 | `מל` | 1 | `manual` | Common chilled dairy; percent-sensitive | `source_resolution_pending` |
| `cp_tnuva_butter_200g` | `חמאה תנובה 200 גרם` | `חמאה תנובה 200 גרם` | `תנובה` | `תנובה` | `dairy_chilled` | 200 | `גרם` | 1 | `manual` | Common chilled staple; size-sensitive | `source_resolution_pending` |
| `cp_large_eggs_12` | `ביצים L מארז 12 יחידות` | `ביצים l מארז 12 יחידות` | `unknown` | `unknown` | `eggs_bread` | 12 | `unit` | 12 | `manual` | Common basket item; pack-count-sensitive | `source_resolution_pending` |
| `cp_angel_sliced_bread_750g` | `לחם פרוס אנג'ל 750 גרם` | `לחם פרוס אנגל 750 גרם` | `אנג'ל` | `מאפיית אנג'ל` | `eggs_bread` | 750 | `גרם` | 1 | `manual` | Common bread; brand and size-sensitive | `source_resolution_pending` |
| `cp_osem_spaghetti_500g` | `ספגטי אסם 500 גרם` | `ספגטי אסם 500 גרם` | `אסם` | `אסם` | `pantry_staples` | 500 | `גרם` | 1 | `manual` | Common pantry staple | `source_resolution_pending` |
| `cp_sugat_rice_1kg` | `אורז סוגת 1 קג` | `אורז סוגת 1 קג` | `סוגת` | `סוגת` | `pantry_staples` | 1 | `קג` | 1 | `manual` | Common staple; unit normalization proof | `source_resolution_pending` |
| `cp_sugat_sugar_1kg` | `סוכר לבן סוגת 1 קג` | `סוכר לבן סוגת 1 קג` | `סוגת` | `סוגת` | `pantry_staples` | 1 | `קג` | 1 | `manual` | Common staple; generic-name near miss possible | `source_resolution_pending` |
| `cp_flour_1kg` | `קמח לבן הטחנות הגדולות 1 קג` | `קמח לבן הטחנות הגדולות 1 קג` | `הטחנות הגדולות` | `הטחנות הגדולות` | `pantry_staples` | 1 | `קג` | 1 | `manual` | Branded flour positive; generic flour remains review-only | `source_resolution_pending` |
| `cp_canola_oil_1l` | `שמן קנולה עץ הזית 1 ליטר` | `שמן קנולה עץ הזית 1 ליטר` | `עץ הזית` | `עץ הזית` | `pantry_staples` | 1 | `ליטר` | 1 | `manual` | Branded oil positive; generic oil remains review-only | `source_resolution_pending` |
| `cp_neviot_water_1_5l` | `מים נביעות 1.5 ליטר` | `מים נביעות 1.5 ליטר` | `נביעות` | `נביעות` | `beverages` | 1.5 | `ליטר` | 1 | `manual` | Common beverage; size-sensitive | `source_resolution_pending` |
| `cp_ein_gedi_water_1_5l` | `מים עין גדי 1.5 ליטר` | `מים עין גדי 1.5 ליטר` | `עין גדי` | `עין גדי` | `beverages` | 1.5 | `ליטר` | 1 | `manual` | Brand-sensitive water near miss | `source_resolution_pending` |
| `cp_coca_cola_1_5l` | `קוקה קולה 1.5 ליטר` | `קוקה קולה 1.5 ליטר` | `קוקה קולה` | `החברה המרכזית` | `beverages` | 1.5 | `ליטר` | 1 | `manual` | Common beverage; multipack near miss | `source_resolution_pending` |
| `cp_prigat_orange_1l` | `פריגת תפוזים 1 ליטר` | `פריגת תפוזים 1 ליטר` | `פריגת` | `החברה המרכזית` | `beverages` | 1 | `ליטר` | 1 | `manual` | Common beverage; flavor-sensitive | `source_resolution_pending` |
| `cp_starkist_tuna_oil_160g` | `טונה סטארקיסט בשמן 160 גרם` | `טונה סטארקיסט בשמן 160 גרם` | `סטארקיסט` | `סטארקיסט` | `canned_spreads_snacks` | 160 | `גרם` | 1 | `manual` | Common canned item; pack-count near miss | `source_resolution_pending` |
| `cp_hashachar_spread_500g` | `ממרח השחר 500 גרם` | `ממרח השחר 500 גרם` | `השחר` | `השחר העולה` | `canned_spreads_snacks` | 500 | `גרם` | 1 | `manual` | Common spread; size-sensitive | `source_resolution_pending` |
| `cp_elite_turkish_coffee_100g` | `קפה טורקי עלית 100 גרם` | `קפה טורקי עלית 100 גרם` | `עלית` | `שטראוס` | `canned_spreads_snacks` | 100 | `גרם` | 1 | `manual` | Common coffee; brand and size-sensitive | `source_resolution_pending` |
| `cp_osem_bamba_80g` | `במבה אסם 80 גרם` | `במבה אסם 80 גרם` | `אסם` | `אסם` | `canned_spreads_snacks` | 80 | `גרם` | 1 | `manual` | Common snack; size-sensitive | `source_resolution_pending` |
| `cp_sano_dish_soap_1l` | `נוזל כלים סנו 1 ליטר` | `נוזל כלים סנו 1 ליטר` | `סנו` | `סנו` | `household_paper` | 1 | `ליטר` | 1 | `manual` | Common household item if present in receipts | `source_resolution_pending` |
| `cp_lily_toilet_paper_32` | `נייר טואלט לילי 32 גלילים` | `נייר טואלט לילי 32 גלילים` | `לילי` | `חוגלה קימברלי` | `household_paper` | 32 | `unit` | 32 | `manual` | Pack-count-sensitive household example | `source_resolution_pending` |

## Gold-Set Schema

Every gold-set case must include these fields when later materialized as JSON/CSV or used by an evaluator:

| field | required | allowed_or_expected_values |
|---|---|---|
| `case_id` | yes | Stable ID such as `GC-P01` |
| `case_type` | yes | `positive_alias`, `barcode_positive`, `negative_near_miss`, `ambiguous_no_auto_match` |
| `chain_key` | yes | `shufersal` or `rami_levy`; pairwise cases use the left-side proof store here and comparison fields in the materialized overlay |
| `store_ref` | yes | Active locked-candidate store ref; pairwise cases use the left-side proof store here and comparison fields in the materialized overlay |
| `receipt_ref` | when receipt-derived | One of the 4 placeholders or `source_only` |
| `raw_name` | yes | Verbatim receipt/source display string |
| `normalized_name` | yes | Normalized comparison string |
| `source_item_code` | when known | Source code/barcode; proof-only barcode placeholders are valid-checksum test values and must be replaced before live proof |
| `barcode_kind` | yes | `global_ean13`, `chain_private`, `weighted_internal`, `invalid`, `unknown` |
| `canonical_key` | when candidate exists | Candidate canonical key under review |
| `expected_canonical_key` | positive only | Null for negatives/unmatched |
| `expected_decision` | yes | `accept`, `reject`, `unmatched`, `needs_review` |
| `expected_match_type` | yes | `barcode`, `fuzzy`, `unmatched` |
| `expected_runtime_match_method` | yes | Evaluator-local expectation only, not an API/frontend contract; `barcode_global`, `alias_exact`, `alias_fuzzy`, `unmatched` |
| `expected_confidence_band` | yes | `exact`, `high`, `review`, `none` |
| `expected_unmatched_reason` | when unmatched/rejected | Examples: `percent_conflict`, `size_conflict`, `brand_conflict`, `ambiguous_candidates` |
| `reason_category` | yes | Human-readable reason group |
| `quantity_value` | when comparable | Numeric size/amount used by hard gates |
| `quantity_unit` | when comparable | Canonical unit such as `ליטר`, `מל`, `גרם`, `קג`, or `unit` |
| `pack_count` | yes | `1` for explicit single-pack products |
| `brand` | when known | Brand expected by hard gates, or `unknown` |
| `manufacturer_name` | when known | Manufacturer expected by hard gates, or `unknown` |
| `category` | yes | Coarse proof category |
| `label_status` | yes | `draft`, `reviewed`, `approved`, `rejected` |
| `labeler` | yes | Initial label owner |
| `reviewed_by` | yes for approval | `review_pending` until reviewed |
| `label_date` | yes | ISO date |
| `notes` | optional | Edge-case notes or later reviewer comments |

When the markdown matrix is materialized as JSON/CSV for evaluator tests, every case must also include the overlay fields below. They are derived from the matrix and the overlay rules in this artifact:

| field | required | allowed_or_expected_values |
|---|---|---|
| `comparison_chain_key` | pairwise only | `rami_levy` for the current pairwise proof cases; null for single-store cases |
| `comparison_store_ref` | pairwise only | `store_rami_levy_ramat_hahayal_dvora_127` for the current pairwise proof cases; null for single-store cases |
| `source_evidence_status` | yes | `source_resolution_pending`, `proof_placeholder_valid_checksum`, `receipt_placeholder_pending`, `source_resolved` |
| `review_required` | yes | `true` while `label_status='draft'` or `expected_confidence_band='review'` |
| `auto_accept_allowed` | yes | `false` for every current draft case; can become `true` only after human review, source evidence, and evaluator gates pass |

## Gold-Set Case Matrix

The 52 cases below are draft labels. They define the expected proof shape and must be reviewed before any auto-accept rule uses them.

| case_id | case_type | chain_key | store_ref | receipt_ref | raw_name | normalized_name | source_item_code | barcode_kind | canonical_key | expected_canonical_key | expected_decision | expected_match_type | expected_runtime_match_method | expected_confidence_band | expected_unmatched_reason | reason_category | quantity_value | quantity_unit | pack_count | brand | manufacturer_name | category | label_status | labeler | reviewed_by | label_date | notes |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `GC-P01` | `positive_alias` | `shufersal` | `store_shufersal_express_ramat_gan_haraa_152` | `receipt_shufersal_demo_01` | `תנובה חלב 3 אחוז 1 ליטר` | `תנובה חלב 3% 1 ליטר` | `source_resolution_pending` | `unknown` | `cp_tnuva_milk_3pct_1l` | `cp_tnuva_milk_3pct_1l` | `accept` | `fuzzy` | `alias_exact` | `high` |  | `word_order_variant` | `1` | `ליטר` | `1` | `תנובה` | `תנובה` | `dairy_chilled` | `draft` | `artifact_draft` | `review_pending` | `2026-06-09` |  |
| `GC-P02` | `positive_alias` | `rami_levy` | `store_rami_levy_ramat_hahayal_dvora_127` | `receipt_rami_levy_demo_01` | `חלב 3% תנובה ליטר` | `חלב 3% תנובה ליטר` | `source_resolution_pending` | `unknown` | `cp_tnuva_milk_3pct_1l` | `cp_tnuva_milk_3pct_1l` | `accept` | `fuzzy` | `alias_fuzzy` | `high` |  | `word_order_variant` | `1` | `ליטר` | `1` | `תנובה` | `תנובה` | `dairy_chilled` | `draft` | `artifact_draft` | `review_pending` | `2026-06-09` |  |
| `GC-P03` | `positive_alias` | `shufersal` | `store_shufersal_express_ramat_gan_haraa_152` | `receipt_shufersal_demo_01` | `חלב טרה 3% 1ל` | `חלב טרה 3% 1 ליטר` | `source_resolution_pending` | `unknown` | `cp_tara_milk_3pct_1l` | `cp_tara_milk_3pct_1l` | `accept` | `fuzzy` | `alias_fuzzy` | `high` |  | `unit_variant` | `1` | `ליטר` | `1` | `טרה` | `טרה` | `dairy_chilled` | `draft` | `artifact_draft` | `review_pending` | `2026-06-09` |  |
| `GC-P04` | `positive_alias` | `rami_levy` | `store_rami_levy_ramat_hahayal_dvora_127` | `receipt_rami_levy_demo_01` | `טרה חלב 3 אחוז 1 ליטר` | `טרה חלב 3% 1 ליטר` | `source_resolution_pending` | `unknown` | `cp_tara_milk_3pct_1l` | `cp_tara_milk_3pct_1l` | `accept` | `fuzzy` | `alias_exact` | `high` |  | `percent_spelling_variant` | `1` | `ליטר` | `1` | `טרה` | `טרה` | `dairy_chilled` | `draft` | `artifact_draft` | `review_pending` | `2026-06-09` |  |
| `GC-P05` | `positive_alias` | `shufersal` | `store_shufersal_express_ramat_gan_haraa_152` | `receipt_shufersal_demo_01` | `קוטג' תנובה 5% 250 ג'` | `קוטג תנובה 5% 250 גרם` | `source_resolution_pending` | `unknown` | `cp_tnuva_cottage_5pct_250g` | `cp_tnuva_cottage_5pct_250g` | `accept` | `fuzzy` | `alias_exact` | `high` |  | `quote_and_unit_variant` | `250` | `גרם` | `1` | `תנובה` | `תנובה` | `dairy_chilled` | `draft` | `artifact_draft` | `review_pending` | `2026-06-09` |  |
| `GC-P06` | `positive_alias` | `rami_levy` | `store_rami_levy_ramat_hahayal_dvora_127` | `receipt_rami_levy_demo_01` | `תנובה קוטג 5 אחוז 250 גרם` | `תנובה קוטג 5% 250 גרם` | `source_resolution_pending` | `unknown` | `cp_tnuva_cottage_5pct_250g` | `cp_tnuva_cottage_5pct_250g` | `accept` | `fuzzy` | `alias_exact` | `high` |  | `percent_spelling_variant` | `250` | `גרם` | `1` | `תנובה` | `תנובה` | `dairy_chilled` | `draft` | `artifact_draft` | `review_pending` | `2026-06-09` |  |
| `GC-P07` | `positive_alias` | `shufersal` | `store_shufersal_express_ramat_gan_haraa_152` | `receipt_shufersal_demo_02` | `קוטג טרה 5% 250גרם` | `קוטג טרה 5% 250 גרם` | `source_resolution_pending` | `unknown` | `cp_tara_cottage_5pct_250g` | `cp_tara_cottage_5pct_250g` | `accept` | `fuzzy` | `alias_exact` | `high` |  | `spacing_variant` | `250` | `גרם` | `1` | `טרה` | `טרה` | `dairy_chilled` | `draft` | `artifact_draft` | `review_pending` | `2026-06-09` |  |
| `GC-P08` | `positive_alias` | `rami_levy` | `store_rami_levy_ramat_hahayal_dvora_127` | `receipt_rami_levy_demo_02` | `טרה קוטג' 5 250 גר` | `טרה קוטג 5 250 גרם` | `source_resolution_pending` | `unknown` | `cp_tara_cottage_5pct_250g` | `cp_tara_cottage_5pct_250g` | `accept` | `fuzzy` | `alias_fuzzy` | `review` |  | `receipt_abbreviation` | `250` | `גרם` | `1` | `טרה` | `טרה` | `dairy_chilled` | `draft` | `artifact_draft` | `review_pending` | `2026-06-09` |  |
| `GC-P09` | `positive_alias` | `shufersal` | `store_shufersal_express_ramat_gan_haraa_152` | `receipt_shufersal_demo_02` | `גבינה לבנה 5% תנובה 250 ג` | `גבינה לבנה 5% תנובה 250 גרם` | `source_resolution_pending` | `unknown` | `cp_tnuva_white_cheese_5pct_250g` | `cp_tnuva_white_cheese_5pct_250g` | `accept` | `fuzzy` | `alias_fuzzy` | `high` |  | `word_order_variant` | `250` | `גרם` | `1` | `תנובה` | `תנובה` | `dairy_chilled` | `draft` | `artifact_draft` | `review_pending` | `2026-06-09` |  |
| `GC-P10` | `positive_alias` | `rami_levy` | `store_rami_levy_ramat_hahayal_dvora_127` | `receipt_rami_levy_demo_02` | `תנובה גבינה לבנה 5 אחוז 250 גרם` | `תנובה גבינה לבנה 5% 250 גרם` | `source_resolution_pending` | `unknown` | `cp_tnuva_white_cheese_5pct_250g` | `cp_tnuva_white_cheese_5pct_250g` | `accept` | `fuzzy` | `alias_exact` | `high` |  | `percent_spelling_variant` | `250` | `גרם` | `1` | `תנובה` | `תנובה` | `dairy_chilled` | `draft` | `artifact_draft` | `review_pending` | `2026-06-09` |  |
| `GC-P11` | `positive_alias` | `shufersal` | `store_shufersal_express_ramat_gan_haraa_152` | `receipt_shufersal_demo_01` | `שמנת חמוצה תנובה 15 אחוז 200 מל` | `שמנת חמוצה תנובה 15% 200 מל` | `source_resolution_pending` | `unknown` | `cp_tnuva_sour_cream_15pct_200ml` | `cp_tnuva_sour_cream_15pct_200ml` | `accept` | `fuzzy` | `alias_exact` | `high` |  | `percent_spelling_variant` | `200` | `מל` | `1` | `תנובה` | `תנובה` | `dairy_chilled` | `draft` | `artifact_draft` | `review_pending` | `2026-06-09` |  |
| `GC-P12` | `positive_alias` | `rami_levy` | `store_rami_levy_ramat_hahayal_dvora_127` | `receipt_rami_levy_demo_01` | `חמאה תנובה 200ג` | `חמאה תנובה 200 גרם` | `source_resolution_pending` | `unknown` | `cp_tnuva_butter_200g` | `cp_tnuva_butter_200g` | `accept` | `fuzzy` | `alias_exact` | `high` |  | `unit_variant` | `200` | `גרם` | `1` | `תנובה` | `תנובה` | `dairy_chilled` | `draft` | `artifact_draft` | `review_pending` | `2026-06-09` |  |
| `GC-P13` | `positive_alias` | `shufersal` | `store_shufersal_express_ramat_gan_haraa_152` | `receipt_shufersal_demo_02` | `ביצים L 12 יח` | `ביצים l 12 יח` | `source_resolution_pending` | `unknown` | `cp_large_eggs_12` | `cp_large_eggs_12` | `accept` | `fuzzy` | `alias_fuzzy` | `review` |  | `pack_count_variant` | `12` | `unit` | `12` | `unknown` | `unknown` | `eggs_bread` | `draft` | `artifact_draft` | `review_pending` | `2026-06-09` |  |
| `GC-P14` | `positive_alias` | `rami_levy` | `store_rami_levy_ramat_hahayal_dvora_127` | `receipt_rami_levy_demo_02` | `מארז 12 ביצים L` | `מארז 12 ביצים l` | `source_resolution_pending` | `unknown` | `cp_large_eggs_12` | `cp_large_eggs_12` | `accept` | `fuzzy` | `alias_fuzzy` | `review` |  | `word_order_variant` | `12` | `unit` | `12` | `unknown` | `unknown` | `eggs_bread` | `draft` | `artifact_draft` | `review_pending` | `2026-06-09` |  |
| `GC-P15` | `positive_alias` | `shufersal` | `store_shufersal_express_ramat_gan_haraa_152` | `receipt_shufersal_demo_01` | `לחם אנגל פרוס 750 גרם` | `לחם אנגל פרוס 750 גרם` | `source_resolution_pending` | `unknown` | `cp_angel_sliced_bread_750g` | `cp_angel_sliced_bread_750g` | `accept` | `fuzzy` | `alias_fuzzy` | `high` |  | `spelling_variant` | `750` | `גרם` | `1` | `אנג'ל` | `מאפיית אנג'ל` | `eggs_bread` | `draft` | `artifact_draft` | `review_pending` | `2026-06-09` |  |
| `GC-P16` | `positive_alias` | `rami_levy` | `store_rami_levy_ramat_hahayal_dvora_127` | `receipt_rami_levy_demo_01` | `ספגטי אסם 500ג` | `ספגטי אסם 500 גרם` | `source_resolution_pending` | `unknown` | `cp_osem_spaghetti_500g` | `cp_osem_spaghetti_500g` | `accept` | `fuzzy` | `alias_exact` | `high` |  | `unit_variant` | `500` | `גרם` | `1` | `אסם` | `אסם` | `pantry_staples` | `draft` | `artifact_draft` | `review_pending` | `2026-06-09` |  |
| `GC-P17` | `positive_alias` | `shufersal` | `store_shufersal_express_ramat_gan_haraa_152` | `receipt_shufersal_demo_02` | `אורז סוגת 1 קילו` | `אורז סוגת 1 קג` | `source_resolution_pending` | `unknown` | `cp_sugat_rice_1kg` | `cp_sugat_rice_1kg` | `accept` | `fuzzy` | `alias_exact` | `high` |  | `unit_variant` | `1` | `קג` | `1` | `סוגת` | `סוגת` | `pantry_staples` | `draft` | `artifact_draft` | `review_pending` | `2026-06-09` |  |
| `GC-P18` | `positive_alias` | `rami_levy` | `store_rami_levy_ramat_hahayal_dvora_127` | `receipt_rami_levy_demo_02` | `סוכר סוגת לבן 1 קג` | `סוכר סוגת לבן 1 קג` | `source_resolution_pending` | `unknown` | `cp_sugat_sugar_1kg` | `cp_sugat_sugar_1kg` | `accept` | `fuzzy` | `alias_fuzzy` | `high` |  | `word_order_variant` | `1` | `קג` | `1` | `סוגת` | `סוגת` | `pantry_staples` | `draft` | `artifact_draft` | `review_pending` | `2026-06-09` |  |
| `GC-P19` | `positive_alias` | `shufersal` | `store_shufersal_express_ramat_gan_haraa_152` | `receipt_shufersal_demo_01` | `קמח לבן הטחנות הגדולות 1 קג` | `קמח לבן הטחנות הגדולות 1 קג` | `source_resolution_pending` | `unknown` | `cp_flour_1kg` | `cp_flour_1kg` | `accept` | `fuzzy` | `alias_exact` | `high` |  | `brand_and_size_match` | `1` | `קג` | `1` | `הטחנות הגדולות` | `הטחנות הגדולות` | `pantry_staples` | `draft` | `artifact_draft` | `review_pending` | `2026-06-09` | `generic_flour_covered_by_GC-A01` |
| `GC-P20` | `positive_alias` | `rami_levy` | `store_rami_levy_ramat_hahayal_dvora_127` | `receipt_rami_levy_demo_01` | `שמן קנולה עץ הזית 1 ליטר` | `שמן קנולה עץ הזית 1 ליטר` | `source_resolution_pending` | `unknown` | `cp_canola_oil_1l` | `cp_canola_oil_1l` | `accept` | `fuzzy` | `alias_exact` | `high` |  | `brand_and_size_match` | `1` | `ליטר` | `1` | `עץ הזית` | `עץ הזית` | `pantry_staples` | `draft` | `artifact_draft` | `review_pending` | `2026-06-09` | `generic_oil_covered_by_GC-A02` |
| `GC-P21` | `positive_alias` | `shufersal` | `store_shufersal_express_ramat_gan_haraa_152` | `receipt_shufersal_demo_02` | `מים נביעות 1.5 ל` | `מים נביעות 1.5 ליטר` | `source_resolution_pending` | `unknown` | `cp_neviot_water_1_5l` | `cp_neviot_water_1_5l` | `accept` | `fuzzy` | `alias_exact` | `high` |  | `unit_variant` | `1.5` | `ליטר` | `1` | `נביעות` | `נביעות` | `beverages` | `draft` | `artifact_draft` | `review_pending` | `2026-06-09` |  |
| `GC-P22` | `positive_alias` | `rami_levy` | `store_rami_levy_ramat_hahayal_dvora_127` | `receipt_rami_levy_demo_02` | `מי עין גדי 1.5 ליטר` | `מי עין גדי 1.5 ליטר` | `source_resolution_pending` | `unknown` | `cp_ein_gedi_water_1_5l` | `cp_ein_gedi_water_1_5l` | `accept` | `fuzzy` | `alias_fuzzy` | `high` |  | `name_variant` | `1.5` | `ליטר` | `1` | `עין גדי` | `עין גדי` | `beverages` | `draft` | `artifact_draft` | `review_pending` | `2026-06-09` |  |
| `GC-P23` | `positive_alias` | `shufersal` | `store_shufersal_express_ramat_gan_haraa_152` | `receipt_shufersal_demo_01` | `קוקה-קולה 1.5 ליטר` | `קוקה קולה 1.5 ליטר` | `source_resolution_pending` | `unknown` | `cp_coca_cola_1_5l` | `cp_coca_cola_1_5l` | `accept` | `fuzzy` | `alias_exact` | `high` |  | `punctuation_variant` | `1.5` | `ליטר` | `1` | `קוקה קולה` | `החברה המרכזית` | `beverages` | `draft` | `artifact_draft` | `review_pending` | `2026-06-09` |  |
| `GC-P24` | `positive_alias` | `rami_levy` | `store_rami_levy_ramat_hahayal_dvora_127` | `receipt_rami_levy_demo_01` | `פריגת תפוזים 1ל` | `פריגת תפוזים 1 ליטר` | `source_resolution_pending` | `unknown` | `cp_prigat_orange_1l` | `cp_prigat_orange_1l` | `accept` | `fuzzy` | `alias_exact` | `high` |  | `unit_variant` | `1` | `ליטר` | `1` | `פריגת` | `החברה המרכזית` | `beverages` | `draft` | `artifact_draft` | `review_pending` | `2026-06-09` |  |
| `GC-P25` | `positive_alias` | `shufersal` | `store_shufersal_express_ramat_gan_haraa_152` | `receipt_shufersal_demo_02` | `טונה סטארקיסט שמן 160 גרם` | `טונה סטארקיסט שמן 160 גרם` | `source_resolution_pending` | `unknown` | `cp_starkist_tuna_oil_160g` | `cp_starkist_tuna_oil_160g` | `accept` | `fuzzy` | `alias_fuzzy` | `high` |  | `name_variant` | `160` | `גרם` | `1` | `סטארקיסט` | `סטארקיסט` | `canned_spreads_snacks` | `draft` | `artifact_draft` | `review_pending` | `2026-06-09` |  |
| `GC-P26` | `positive_alias` | `rami_levy` | `store_rami_levy_ramat_hahayal_dvora_127` | `receipt_rami_levy_demo_02` | `ממרח שוקולד השחר 500 ג` | `ממרח שוקולד השחר 500 גרם` | `source_resolution_pending` | `unknown` | `cp_hashachar_spread_500g` | `cp_hashachar_spread_500g` | `accept` | `fuzzy` | `alias_fuzzy` | `high` |  | `name_variant` | `500` | `גרם` | `1` | `השחר` | `השחר העולה` | `canned_spreads_snacks` | `draft` | `artifact_draft` | `review_pending` | `2026-06-09` |  |
| `GC-P27` | `positive_alias` | `shufersal` | `store_shufersal_express_ramat_gan_haraa_152` | `receipt_shufersal_demo_01` | `קפה עלית טורקי 100 גרם` | `קפה עלית טורקי 100 גרם` | `source_resolution_pending` | `unknown` | `cp_elite_turkish_coffee_100g` | `cp_elite_turkish_coffee_100g` | `accept` | `fuzzy` | `alias_fuzzy` | `high` |  | `word_order_variant` | `100` | `גרם` | `1` | `עלית` | `שטראוס` | `canned_spreads_snacks` | `draft` | `artifact_draft` | `review_pending` | `2026-06-09` |  |
| `GC-P28` | `positive_alias` | `rami_levy` | `store_rami_levy_ramat_hahayal_dvora_127` | `receipt_rami_levy_demo_01` | `במבה אסם 80 ג'` | `במבה אסם 80 גרם` | `source_resolution_pending` | `unknown` | `cp_osem_bamba_80g` | `cp_osem_bamba_80g` | `accept` | `fuzzy` | `alias_exact` | `high` |  | `unit_variant` | `80` | `גרם` | `1` | `אסם` | `אסם` | `canned_spreads_snacks` | `draft` | `artifact_draft` | `review_pending` | `2026-06-09` |  |
| `GC-P29` | `positive_alias` | `shufersal` | `store_shufersal_express_ramat_gan_haraa_152` | `receipt_shufersal_demo_02` | `נוזל כלים סנו 1 ל` | `נוזל כלים סנו 1 ליטר` | `source_resolution_pending` | `unknown` | `cp_sano_dish_soap_1l` | `cp_sano_dish_soap_1l` | `accept` | `fuzzy` | `alias_exact` | `high` |  | `unit_variant` | `1` | `ליטר` | `1` | `סנו` | `סנו` | `household_paper` | `draft` | `artifact_draft` | `review_pending` | `2026-06-09` |  |
| `GC-P30` | `positive_alias` | `rami_levy` | `store_rami_levy_ramat_hahayal_dvora_127` | `receipt_rami_levy_demo_02` | `נייר טואלט לילי 32 גליל` | `נייר טואלט לילי 32 גליל` | `source_resolution_pending` | `unknown` | `cp_lily_toilet_paper_32` | `cp_lily_toilet_paper_32` | `accept` | `fuzzy` | `alias_fuzzy` | `high` |  | `pack_count_variant` | `32` | `unit` | `32` | `לילי` | `חוגלה קימברלי` | `household_paper` | `draft` | `artifact_draft` | `review_pending` | `2026-06-09` |  |
| `GC-B01` | `barcode_positive` | `shufersal` | `store_shufersal_express_ramat_gan_haraa_152` | `source_only` | `חלב תנובה 3% 1 ליטר - ברקוד גלובלי` | `חלב תנובה 3% 1 ליטר ברקוד גלובלי` | `9990000000012` | `global_ean13` | `cp_tnuva_milk_3pct_1l` | `cp_tnuva_milk_3pct_1l` | `accept` | `barcode` | `barcode_global` | `exact` |  | `global_barcode_with_compatible_fields` | `1` | `ליטר` | `1` | `תנובה` | `תנובה` | `dairy_chilled` | `draft` | `artifact_draft` | `review_pending` | `2026-06-09` | `proof_ean13_placeholder_replace_before_live; comparison_side_rami_levy_primary` |
| `GC-B02` | `barcode_positive` | `shufersal` | `store_shufersal_express_ramat_gan_haraa_152` | `source_only` | `קוטג תנובה 5% 250 גרם - ברקוד גלובלי` | `קוטג תנובה 5% 250 גרם ברקוד גלובלי` | `9990000000029` | `global_ean13` | `cp_tnuva_cottage_5pct_250g` | `cp_tnuva_cottage_5pct_250g` | `accept` | `barcode` | `barcode_global` | `exact` |  | `global_barcode_with_compatible_fields` | `250` | `גרם` | `1` | `תנובה` | `תנובה` | `dairy_chilled` | `draft` | `artifact_draft` | `review_pending` | `2026-06-09` | `proof_ean13_placeholder_replace_before_live; comparison_side_rami_levy_primary` |
| `GC-B03` | `barcode_positive` | `shufersal` | `store_shufersal_express_ramat_gan_haraa_152` | `source_only` | `ספגטי אסם 500 גרם - ברקוד גלובלי` | `ספגטי אסם 500 גרם ברקוד גלובלי` | `9990000000036` | `global_ean13` | `cp_osem_spaghetti_500g` | `cp_osem_spaghetti_500g` | `accept` | `barcode` | `barcode_global` | `exact` |  | `global_barcode_with_compatible_fields` | `500` | `גרם` | `1` | `אסם` | `אסם` | `pantry_staples` | `draft` | `artifact_draft` | `review_pending` | `2026-06-09` | `proof_ean13_placeholder_replace_before_live; comparison_side_rami_levy_primary` |
| `GC-B04` | `barcode_positive` | `shufersal` | `store_shufersal_express_ramat_gan_haraa_152` | `source_only` | `אורז סוגת 1 קג - ברקוד גלובלי` | `אורז סוגת 1 קג ברקוד גלובלי` | `9990000000043` | `global_ean13` | `cp_sugat_rice_1kg` | `cp_sugat_rice_1kg` | `accept` | `barcode` | `barcode_global` | `exact` |  | `global_barcode_with_compatible_fields` | `1` | `קג` | `1` | `סוגת` | `סוגת` | `pantry_staples` | `draft` | `artifact_draft` | `review_pending` | `2026-06-09` | `proof_ean13_placeholder_replace_before_live; comparison_side_rami_levy_primary` |
| `GC-B05` | `barcode_positive` | `shufersal` | `store_shufersal_express_ramat_gan_haraa_152` | `source_only` | `קוקה קולה 1.5 ליטר - ברקוד גלובלי` | `קוקה קולה 1.5 ליטר ברקוד גלובלי` | `9990000000050` | `global_ean13` | `cp_coca_cola_1_5l` | `cp_coca_cola_1_5l` | `accept` | `barcode` | `barcode_global` | `exact` |  | `global_barcode_with_compatible_fields` | `1.5` | `ליטר` | `1` | `קוקה קולה` | `החברה המרכזית` | `beverages` | `draft` | `artifact_draft` | `review_pending` | `2026-06-09` | `proof_ean13_placeholder_replace_before_live; comparison_side_rami_levy_primary` |
| `GC-B06` | `barcode_positive` | `shufersal` | `store_shufersal_express_ramat_gan_haraa_152` | `source_only` | `טונה סטארקיסט בשמן 160 גרם - ברקוד גלובלי` | `טונה סטארקיסט בשמן 160 גרם ברקוד גלובלי` | `9990000000067` | `global_ean13` | `cp_starkist_tuna_oil_160g` | `cp_starkist_tuna_oil_160g` | `accept` | `barcode` | `barcode_global` | `exact` |  | `global_barcode_with_compatible_fields` | `160` | `גרם` | `1` | `סטארקיסט` | `סטארקיסט` | `canned_spreads_snacks` | `draft` | `artifact_draft` | `review_pending` | `2026-06-09` | `proof_ean13_placeholder_replace_before_live; comparison_side_rami_levy_primary` |
| `GC-B07` | `barcode_positive` | `shufersal` | `store_shufersal_express_ramat_gan_haraa_152` | `source_only` | `קפה טורקי עלית 100 גרם - ברקוד גלובלי` | `קפה טורקי עלית 100 גרם ברקוד גלובלי` | `9990000000074` | `global_ean13` | `cp_elite_turkish_coffee_100g` | `cp_elite_turkish_coffee_100g` | `accept` | `barcode` | `barcode_global` | `exact` |  | `global_barcode_with_compatible_fields` | `100` | `גרם` | `1` | `עלית` | `שטראוס` | `canned_spreads_snacks` | `draft` | `artifact_draft` | `review_pending` | `2026-06-09` | `proof_ean13_placeholder_replace_before_live; comparison_side_rami_levy_primary` |
| `GC-B08` | `barcode_positive` | `shufersal` | `store_shufersal_express_ramat_gan_haraa_152` | `source_only` | `במבה אסם 80 גרם - ברקוד גלובלי` | `במבה אסם 80 גרם ברקוד גלובלי` | `9990000000081` | `global_ean13` | `cp_osem_bamba_80g` | `cp_osem_bamba_80g` | `accept` | `barcode` | `barcode_global` | `exact` |  | `global_barcode_with_compatible_fields` | `80` | `גרם` | `1` | `אסם` | `אסם` | `canned_spreads_snacks` | `draft` | `artifact_draft` | `review_pending` | `2026-06-09` | `proof_ean13_placeholder_replace_before_live; comparison_side_rami_levy_primary` |
| `GC-N01` | `negative_near_miss` | `shufersal` | `store_shufersal_express_ramat_gan_haraa_152` | `source_only` | `חלב תנובה 1% 1 ליטר מול חלב תנובה 3% 1 ליטר` | `חלב תנובה 1% 1 ליטר מול חלב תנובה 3% 1 ליטר` | `source_resolution_pending` | `unknown` | `cp_tnuva_milk_3pct_1l` |  | `reject` | `unmatched` | `unmatched` | `none` | `percent_conflict` | `dairy_percent_conflict` | `1` | `ליטר` | `1` | `תנובה` | `תנובה` | `dairy_chilled` | `draft` | `artifact_draft` | `review_pending` | `2026-06-09` | `comparison_side_rami_levy_primary` |
| `GC-N02` | `negative_near_miss` | `shufersal` | `store_shufersal_express_ramat_gan_haraa_152` | `source_only` | `קוטג תנובה 3% 250 גרם מול קוטג תנובה 5% 250 גרם` | `קוטג תנובה 3% 250 גרם מול קוטג תנובה 5% 250 גרם` | `source_resolution_pending` | `unknown` | `cp_tnuva_cottage_5pct_250g` |  | `reject` | `unmatched` | `unmatched` | `none` | `percent_conflict` | `dairy_percent_conflict` | `250` | `גרם` | `1` | `תנובה` | `תנובה` | `dairy_chilled` | `draft` | `artifact_draft` | `review_pending` | `2026-06-09` | `comparison_side_rami_levy_primary` |
| `GC-N03` | `negative_near_miss` | `shufersal` | `store_shufersal_express_ramat_gan_haraa_152` | `source_only` | `חלב טרה 1.5 ליטר מול חלב טרה 1 ליטר` | `חלב טרה 1.5 ליטר מול חלב טרה 1 ליטר` | `source_resolution_pending` | `unknown` | `cp_tara_milk_3pct_1l` |  | `reject` | `unmatched` | `unmatched` | `none` | `size_conflict` | `quantity_conflict` | `1` | `ליטר` | `1` | `טרה` | `טרה` | `dairy_chilled` | `draft` | `artifact_draft` | `review_pending` | `2026-06-09` | `comparison_side_rami_levy_primary` |
| `GC-N04` | `negative_near_miss` | `shufersal` | `store_shufersal_express_ramat_gan_haraa_152` | `source_only` | `קוטג טרה 500 גרם מול קוטג טרה 250 גרם` | `קוטג טרה 500 גרם מול קוטג טרה 250 גרם` | `source_resolution_pending` | `unknown` | `cp_tara_cottage_5pct_250g` |  | `reject` | `unmatched` | `unmatched` | `none` | `size_conflict` | `quantity_conflict` | `250` | `גרם` | `1` | `טרה` | `טרה` | `dairy_chilled` | `draft` | `artifact_draft` | `review_pending` | `2026-06-09` | `comparison_side_rami_levy_primary` |
| `GC-N05` | `negative_near_miss` | `shufersal` | `store_shufersal_express_ramat_gan_haraa_152` | `source_only` | `קוטג תנובה 5% 250 גרם מול קוטג טרה 5% 250 גרם` | `קוטג תנובה 5% 250 גרם מול קוטג טרה 5% 250 גרם` | `source_resolution_pending` | `unknown` | `cp_tnuva_cottage_5pct_250g` |  | `reject` | `unmatched` | `unmatched` | `none` | `brand_conflict` | `brand_conflict` | `250` | `גרם` | `1` | `תנובה` | `תנובה` | `dairy_chilled` | `draft` | `artifact_draft` | `review_pending` | `2026-06-09` | `comparison_side_rami_levy_primary` |
| `GC-N06` | `negative_near_miss` | `shufersal` | `store_shufersal_express_ramat_gan_haraa_152` | `source_only` | `מים נביעות 1.5 ליטר מול מים עין גדי 1.5 ליטר` | `מים נביעות 1.5 ליטר מול מים עין גדי 1.5 ליטר` | `source_resolution_pending` | `unknown` | `cp_neviot_water_1_5l` |  | `reject` | `unmatched` | `unmatched` | `none` | `brand_conflict` | `brand_conflict` | `1.5` | `ליטר` | `1` | `נביעות` | `נביעות` | `beverages` | `draft` | `artifact_draft` | `review_pending` | `2026-06-09` | `comparison_side_rami_levy_primary` |
| `GC-N07` | `negative_near_miss` | `shufersal` | `store_shufersal_express_ramat_gan_haraa_152` | `source_only` | `קוקה קולה שישייה 1.5 ליטר מול בקבוק קוקה קולה 1.5 ליטר` | `קוקה קולה שישייה 1.5 ליטר מול בקבוק קוקה קולה 1.5 ליטר` | `source_resolution_pending` | `unknown` | `cp_coca_cola_1_5l` |  | `reject` | `unmatched` | `unmatched` | `none` | `pack_count_conflict` | `multipack_conflict` | `1.5` | `ליטר` | `1` | `קוקה קולה` | `החברה המרכזית` | `beverages` | `draft` | `artifact_draft` | `review_pending` | `2026-06-09` | `comparison_side_rami_levy_primary` |
| `GC-N08` | `negative_near_miss` | `shufersal` | `store_shufersal_express_ramat_gan_haraa_152` | `source_only` | `טונה סטארקיסט רביעייה מול טונה סטארקיסט יחידה 160 גרם` | `טונה סטארקיסט רביעייה מול טונה סטארקיסט יחידה 160 גרם` | `source_resolution_pending` | `unknown` | `cp_starkist_tuna_oil_160g` |  | `reject` | `unmatched` | `unmatched` | `none` | `pack_count_conflict` | `multipack_conflict` | `160` | `גרם` | `1` | `סטארקיסט` | `סטארקיסט` | `canned_spreads_snacks` | `draft` | `artifact_draft` | `review_pending` | `2026-06-09` | `comparison_side_rami_levy_primary` |
| `GC-N09` | `negative_near_miss` | `shufersal` | `store_shufersal_express_ramat_gan_haraa_152` | `receipt_shufersal_demo_02` | `חלב שופרסל 3% 1 ליטר מול חלב תנובה 3% 1 ליטר` | `חלב שופרסל 3% 1 ליטר מול חלב תנובה 3% 1 ליטר` | `chain_private_pending` | `chain_private` | `cp_tnuva_milk_3pct_1l` |  | `reject` | `unmatched` | `unmatched` | `none` | `private_label_conflict` | `private_label_conflict` | `1` | `ליטר` | `1` | `תנובה` | `תנובה` | `dairy_chilled` | `draft` | `artifact_draft` | `review_pending` | `2026-06-09` |  |
| `GC-N10` | `negative_near_miss` | `rami_levy` | `store_rami_levy_ramat_hahayal_dvora_127` | `receipt_rami_levy_demo_02` | `עוף במשקל 1 קג מול מוצר ארוז קפוא 1 קג` | `עוף במשקל 1 קג מול מוצר ארוז קפוא 1 קג` | `weighted_internal_pending` | `weighted_internal` |  |  | `unmatched` | `unmatched` | `unmatched` | `none` | `weighted_internal` | `weighted_product` | `1` | `קג` | `1` | `unknown` | `unknown` | `weighted_product` | `draft` | `artifact_draft` | `review_pending` | `2026-06-09` |  |
| `GC-N11` | `negative_near_miss` | `shufersal` | `store_shufersal_express_ramat_gan_haraa_152` | `source_only` | `פריגת תפוזים 1 ליטר מול פריגת ענבים 1 ליטר` | `פריגת תפוזים 1 ליטר מול פריגת ענבים 1 ליטר` | `source_resolution_pending` | `unknown` | `cp_prigat_orange_1l` |  | `reject` | `unmatched` | `unmatched` | `none` | `flavor_conflict` | `variant_conflict` | `1` | `ליטר` | `1` | `פריגת` | `החברה המרכזית` | `beverages` | `draft` | `artifact_draft` | `review_pending` | `2026-06-09` | `comparison_side_rami_levy_primary` |
| `GC-N12` | `negative_near_miss` | `shufersal` | `store_shufersal_express_ramat_gan_haraa_152` | `source_only` | `נייר טואלט לילי 32 גלילים מול נייר טואלט לילי 48 גלילים` | `נייר טואלט לילי 32 גלילים מול נייר טואלט לילי 48 גלילים` | `source_resolution_pending` | `unknown` | `cp_lily_toilet_paper_32` |  | `reject` | `unmatched` | `unmatched` | `none` | `pack_count_conflict` | `pack_count_conflict` | `32` | `unit` | `32` | `לילי` | `חוגלה קימברלי` | `household_paper` | `draft` | `artifact_draft` | `review_pending` | `2026-06-09` | `comparison_side_rami_levy_primary` |
| `GC-A01` | `ambiguous_no_auto_match` | `shufersal` | `store_shufersal_express_ramat_gan_haraa_152` | `source_only` | `קמח לבן 1 קג` | `קמח לבן 1 קג` | `source_resolution_pending` | `unknown` | `cp_flour_1kg` |  | `needs_review` | `unmatched` | `unmatched` | `none` | `ambiguous_candidates` | `generic_brand_missing` | `1` | `קג` | `1` | `unknown` | `unknown` | `pantry_staples` | `draft` | `artifact_draft` | `review_pending` | `2026-06-09` | `generic_name_without_brand_is_not_auto_accept; comparison_side_rami_levy_primary` |
| `GC-A02` | `ambiguous_no_auto_match` | `shufersal` | `store_shufersal_express_ramat_gan_haraa_152` | `source_only` | `שמן קנולה 1 ליטר` | `שמן קנולה 1 ליטר` | `source_resolution_pending` | `unknown` | `cp_canola_oil_1l` |  | `needs_review` | `unmatched` | `unmatched` | `none` | `ambiguous_candidates` | `generic_brand_missing` | `1` | `ליטר` | `1` | `unknown` | `unknown` | `pantry_staples` | `draft` | `artifact_draft` | `review_pending` | `2026-06-09` | `generic_name_without_brand_is_not_auto_accept; comparison_side_rami_levy_primary` |

## Gold-Set Materialization Overlay

The markdown matrix stays compact, but the later machine-readable JSON/CSV fixture must expand the overlay fields from this section.

### Pairwise Scope Overlay

For `GC-B01`-`GC-B08`, `GC-N01`-`GC-N08`, `GC-N11`-`GC-N12`, and `GC-A01`-`GC-A02`:

- `chain_key` and `store_ref` in the matrix are the left-side Shufersal proof store.
- `comparison_chain_key` must be `rami_levy`.
- `comparison_store_ref` must be `store_rami_levy_ramat_hahayal_dvora_127`.

All other cases have null `comparison_chain_key` and `comparison_store_ref`.

### Barcode Placeholder Overlay

The barcode-positive rows use valid-checksum proof placeholders only. They make the future evaluator executable without pretending to be source evidence.

| case_id | source_item_code | source_evidence_status | live_proof_requirement |
|---|---|---|---|
| `GC-B01` | `9990000000012` | `proof_placeholder_valid_checksum` | Replace with resolved source barcode before live proof |
| `GC-B02` | `9990000000029` | `proof_placeholder_valid_checksum` | Replace with resolved source barcode before live proof |
| `GC-B03` | `9990000000036` | `proof_placeholder_valid_checksum` | Replace with resolved source barcode before live proof |
| `GC-B04` | `9990000000043` | `proof_placeholder_valid_checksum` | Replace with resolved source barcode before live proof |
| `GC-B05` | `9990000000050` | `proof_placeholder_valid_checksum` | Replace with resolved source barcode before live proof |
| `GC-B06` | `9990000000067` | `proof_placeholder_valid_checksum` | Replace with resolved source barcode before live proof |
| `GC-B07` | `9990000000074` | `proof_placeholder_valid_checksum` | Replace with resolved source barcode before live proof |
| `GC-B08` | `9990000000081` | `proof_placeholder_valid_checksum` | Replace with resolved source barcode before live proof |

All non-barcode cases keep `source_evidence_status='source_resolution_pending'` until source rows or receipt lines are attached.

### Review And Auto-Accept Overlay

- `review_required=true` for every current row because every row has `label_status='draft'`.
- `review_required=true` remains mandatory for any future row whose `expected_confidence_band='review'`, even after source evidence is attached.
- `auto_accept_allowed=false` for every current row.
- `auto_accept_allowed` can become `true` only after human label review, resolved source evidence where required, and a passing evaluator run with 0 false positives.

## Labeling Rules

1. A positive match requires compatible brand/manufacturer, quantity, unit, pack count, product variant, flavor, and percent.
2. Same generic name is not enough to accept a match.
3. Dairy percent conflicts are negatives unless the product category explicitly does not use percent as identity.
4. Size/unit differences are negatives when price comparison would mislead.
5. Multipack versus single-item conflicts are negatives unless the canonical product explicitly models `pack_count`.
6. Known brand conflicts are negatives unless the category has a documented generic-equivalence rule. No such generic-equivalence rule exists in this MVP slice.
7. Private-label, chain-private, weighted/internal, invalid, and unknown codes cannot create cross-chain global identity.
8. Ambiguous cases remain unmatched or `needs_review`; never best-effort matched.
9. Every accepted alias must carry method, confidence, and reasons.
10. It is acceptable to miss a real match; it is not acceptable to create a false match in the proof set.

## Validation Gates For Later Slices

### Source-Resolution Gate

The selected primary candidate store for a chain passes only when all are known:

- `chain_code`
- source `external_store_id`
- source-row presence
- latest snapshot date or latest `price_update_date`
- selected-product row counts
- whether source data is fresh enough for live proof

If source freshness is older than 7 days, treat the proof as degraded/static-demo unless a later explicit decision accepts stale data.

### Matching/Gold Gate

- False positives must be `0` on the 52-case MVP gold set.
- Coverage and false negatives are reported separately and may be low.
- Ambiguous cases must resolve to unmatched or `needs_review`.
- Evaluator-local unmatched behavior must use `matchType='unmatched'`, no fair-price fields, and an explicit reason; API/frontend contracts remain in the API architecture docs.
- Every accepted alias must include method, confidence, and reasons.

### Price-Link Gate

Before runtime comparisons depend on imported prices:

- recompute `store_prices.canonical_product_id` from active aliases;
- clear denormalized canonical links for inactive, conflicted, or review-pending aliases;
- verify runtime fair-price queries ignore rows whose canonical link is missing or stale.

## Explicit Exclusions

This artifact does not implement scraping, imports, OCR, runtime matching, seed DB writes, API/frontend changes, DB migrations, Railway/Postgres changes, source downloads, or broad product matching.
