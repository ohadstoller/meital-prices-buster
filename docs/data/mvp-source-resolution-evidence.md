# MVP Source-Resolution Evidence Contract

**Status:** DB-independent selected-product source evidence partially collected; seed/import/evaluator still blocked
**Source plan:** [../../.omx/plans/backend-selected-product-row-evidence-20260610T053834Z.md](../../.omx/plans/backend-selected-product-row-evidence-20260610T053834Z.md)
**Scope artifact:** [mvp-proof-scope.md](./mvp-proof-scope.md)
**Receipt collection contract:** [mvp-receipt-input-collection-contract.md](./mvp-receipt-input-collection-contract.md)
**Evidence log:** [mvp-source-resolution-inspection-log.md](./mvp-source-resolution-inspection-log.md)
**Updated:** 2026-06-10T05:55:29Z

This artifact records the source-resolution evidence collected for the locked Shufersal + Rami Levy MVP proof scope. It remains DB-independent and does not implement scraping, import, OCR, runtime matching, seed writes, API/frontend work, DB migrations, Railway/Postgres changes, or broad product matching.

## Evidence Summary

| gate | status |
|---|---|
| Source candidates | Partially inspected; Shufersal and Rami Levy primary stores source-resolved; selected-product row evidence reviewed from current selected-store PriceFull files |
| Shufersal locked store | Resolved from official current Stores file |
| Rami Levy locked store | Resolved from official current Stores file through verified-TLS Cerberus login |
| Fallback registry | Shufersal fallback row observed, no fallback promoted |
| Canonical product coverage | 24 products reviewed; 10/24 Shufersal rows accepted, 12/24 Rami Levy rows accepted, 8 products accepted in both stores |
| Barcode replacements | 8 proof-only placeholders still unresolved |
| Receipt inputs | 4 required inputs still missing; collection criteria contract exists but is not accepted receipt evidence |
| Gold-set ledger | 52 rows still draft, review-required, evaluator-blocked |
| Handoff readiness | blocked_pending_product_barcode_receipt_gold_evidence |

## Source Candidates

| source_candidate_id | source_kind | inspection_status | freshness_status | accepted evidence |
|---|---|---|---|---|
| `source_kaggle_israeli_supermarkets` | `kaggle` | `metadata_only` | `partial` | Public Kaggle metadata page exposed dataset version `577`, `dateModified=2026-06-09T02:36:50.593Z`, and a 2.3GB archive path. No row proof was accepted because broad dataset download/import is out of scope. |
| `source_openisraeli_scrapers_reference` | `openisraeli_scraper_reference` | `inspected` | `reference_only` | Reference repo supports `SHUFERSAL` and `RAMI_LEVY`, with chain ids `7290027600007` and `7290058140886`. |
| `source_openisraeli_daily_publish_reference` | `daily_publish_reference` | `inspected` | `reference_only` | Reference repo documents daily scrape, Kaggle publish, and serving API patterns. |
| `source_official_price_portals` | `official_portal` | `partially_inspected` | `current` | Shufersal current selected-store `PriceFull7290027600007-007-179-20260610-030000.gz` exposed 3501 item rows. Rami Levy verified-TLS Cerberus access exposed current `Stores7290058140886-000-20260610-050500.xml` and selected-store `PriceFull7290058140886-055-202606100010.gz` with 9943 item rows. |
| `source_manual_receipt_inputs` | `manual_receipt` | `not_started` | `not_applicable` | No real redacted receipts or manual-demo receipt lines were provided. |

## Primary Store Resolution

| store_ref | chain_key | chain_code | external_store_id | source_row_presence | freshness_status | usable_for_import |
|---|---|---|---|---|---|---|
| `store_shufersal_express_ramat_gan_haraa_152` | `shufersal` | `7290027600007` | `179` | `confirmed` | `current` | false |
| `store_rami_levy_ramat_hahayal_dvora_127` | `rami_levy` | `7290058140886` | `055` | `confirmed` | `current` | false |

Shufersal source row accepted:

| field | value |
|---|---|
| source_row_ref | `Stores7290027600007-000-20260609-020.gz#SubChainID=7&StoreID=179&BikoretNo=7` |
| source_row_name | `שופרסל אקספרס הרוא"ה רמת גן` |
| source_row_address | `רח' הרוא"ה 152` |
| source_row_city | `8600` |
| source_timestamp | `LastUpdateDate=2026-06-09`, `LastUpdateTime=02:01:07` |

Rami Levy source row accepted:

| field | value |
|---|---|
| source_row_ref | `Stores7290058140886-000-20260610-050500.xml#SubChainID=001&StoreID=055&BikoretNo=7` |
| source_row_name | `רמת החייל` |
| source_row_address | `דבורה הנביאה 127` |
| source_row_city | `5000` |
| source_timestamp | `LastUpdateDate=2026-06-10`, `LastUpdateTime=05:05:00.123`, `Last-Modified=2026-06-10T02:04:23Z` |
| selected_store_pricefull | `PriceFull7290058140886-055-202606100010.gz`, `Last-Modified=2026-06-09T21:09:36Z`, 9943 item rows |

The Rami Levy PriceFull row count proves selected-store source-file availability. The v1.2 artifact also reviews selected-product rows, but accepted rows remain evidence only and do not trigger seed/import/evaluator readiness.

## Fallback Registry

| store_ref | chain_key | status | evidence |
|---|---|---|---|
| `store_shufersal_sheli_hayarden_90` | `shufersal` | `fallback_only` | Current Shufersal Stores file contains `StoreID=32`, `SubChainID=1`, `שלי רמת גן- קסם`, address `הירדן 90`. Not promoted. |
| `store_rami_levy_nearby_source_resolved_metro` | `rami_levy` | `fallback_only` | No fallback promoted because the locked Rami Levy primary store is source-resolved and artifact/schema v1.2 keeps `fallback_promotions` empty. |

## Selected Product Evidence

The v1.2 artifact reviews the 24 canonical MVP products against current selected-store PriceFull files. It accepts only rows with enough chain/source identity evidence for this planning artifact. Conservative misses are intentional: ambiguous variant, pack, brand, or quantity evidence stays `insufficient`, `conflict`, or `missing` rather than creating a false match.

| canonical_key | Shufersal StoreID `179` | Rami Levy StoreID `055` | coverage |
|---|---|---|---|
| `cp_tnuva_milk_3pct_1l` | accepted | accepted | resolved |
| `cp_tara_milk_3pct_1l` | missing | conflict | conflict |
| `cp_tnuva_cottage_5pct_250g` | insufficient | accepted | partial |
| `cp_tara_cottage_5pct_250g` | accepted | accepted | resolved |
| `cp_tnuva_white_cheese_5pct_250g` | accepted | accepted | resolved |
| `cp_tnuva_sour_cream_15pct_200ml` | accepted | accepted | resolved |
| `cp_tnuva_butter_200g` | accepted | accepted | resolved |
| `cp_large_eggs_12` | conflict | accepted | partial |
| `cp_angel_sliced_bread_750g` | missing | insufficient | missing |
| `cp_osem_spaghetti_500g` | accepted | accepted | resolved |
| `cp_sugat_rice_1kg` | insufficient | insufficient | conflict |
| `cp_sugat_sugar_1kg` | insufficient | insufficient | missing |
| `cp_flour_1kg` | missing | missing | missing |
| `cp_canola_oil_1l` | missing | insufficient | missing |
| `cp_neviot_water_1_5l` | conflict | accepted | partial |
| `cp_ein_gedi_water_1_5l` | conflict | conflict | conflict |
| `cp_coca_cola_1_5l` | conflict | accepted | partial |
| `cp_prigat_orange_1l` | conflict | insufficient | conflict |
| `cp_starkist_tuna_oil_160g` | conflict | insufficient | conflict |
| `cp_hashachar_spread_500g` | accepted | accepted | resolved |
| `cp_elite_turkish_coffee_100g` | accepted | conflict | partial |
| `cp_osem_bamba_80g` | accepted | accepted | resolved |
| `cp_sano_dish_soap_1l` | missing | missing | missing |
| `cp_lily_toilet_paper_32` | accepted | missing | partial |

Summary counts:

- Accepted source rows: 22 total, split as 10 Shufersal rows and 12 Rami Levy rows.
- Product coverage: 8 resolved in both stores, 6 partial, 5 conflict, and 5 missing/insufficient.
- Accepted rows expose real source item codes, but the 8 proof-only barcode placeholders remain unresolved until a dedicated barcode replacement evidence slice.

## Product, Barcode, Receipt Gates

- `selected_product_coverage`: partially collected. Accepted selected-product source rows now exist for 8 products in both stores and 6 products in one store only. The remaining products are blocked by missing rows or variant/pack/quantity/brand ambiguity.
- `barcode_replacements`: all 8 proof-only valid-checksum placeholders remain unresolved and `live_proof_allowed=false`.
- Future barcode evidence must be a separate schema/artifact version bump or explicit v1.2 continuation. Do not relax `resolved_source_item_code`, `evidence_rows`, or `live_proof_allowed` without collecting accepted source item-code evidence for the specific placeholder cases.
- `receipt_inputs`: all 4 matching-demo receipt placeholders remain missing and `ocr_benchmark_eligible=false`. The collection criteria are documented in [mvp-receipt-input-collection-contract.md](./mvp-receipt-input-collection-contract.md), but that contract is not accepted receipt evidence.
- `gold_set_cases`: all 52 cases remain `review_required=true`, `auto_accept_allowed=false`, `ready_for_evaluator=false`, and `ready_for_live_proof=false`.
- `fallback_promotions`: empty. No fallback store is promoted because both locked primary stores are source-resolved, and v1.2 keeps fallback promotion out of scope.

## Validation Summary

| field | value |
|---|---|
| overall_status | `partial_source_evidence_collected` |
| handoff_readiness | `blocked_pending_product_barcode_receipt_gold_evidence` |
| allowed_next_steps | `continue_source_resolution_evidence`, `collect_receipt_inputs` |
| blocked_next_steps | `seed_db_writes`, `import_db_writes`, `runtime_matching`, `evaluator_live_proof`, `frontend_changes`, `deployment_changes` |

The handoff remains blocked because selected-product coverage is still incomplete, barcode placeholders are unresolved, receipt inputs are missing, and the gold-set labels are still review-required. Receipt collection is contract-ready through [mvp-receipt-input-collection-contract.md](./mvp-receipt-input-collection-contract.md), but no real redacted receipts or approved manual-demo lines have been collected. The next backend slice should convert accepted source item codes into explicit barcode replacement evidence where they correspond to proof-only placeholders, then collect receipt inputs and review the 52-case gold set before seed/import/evaluator work.
