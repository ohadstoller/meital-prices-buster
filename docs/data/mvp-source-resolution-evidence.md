# MVP Source-Resolution Evidence Contract

**Status:** DB-independent selected-product and barcode source evidence partially collected; seed/import/evaluator still blocked
**Source plan:** [../../.omx/plans/backend-barcode-replacement-evidence-20260610T062246Z.md](../../.omx/plans/backend-barcode-replacement-evidence-20260610T062246Z.md)
**Scope artifact:** [mvp-proof-scope.md](./mvp-proof-scope.md)
**Receipt collection contract:** [mvp-receipt-input-collection-contract.md](./mvp-receipt-input-collection-contract.md)
**Evidence log:** [mvp-source-resolution-inspection-log.md](./mvp-source-resolution-inspection-log.md)
**Updated:** 2026-06-11T11:24:08Z

This artifact records the source-resolution evidence collected for the locked Shufersal + Rami Levy MVP proof scope. It remains DB-independent and does not implement scraping, import, OCR, runtime matching, seed writes, API/frontend work, DB migrations, Railway/Postgres changes, or broad product matching.

## Evidence Summary

| gate | status |
|---|---|
| Source candidates | Partially inspected; Shufersal and Rami Levy primary stores source-resolved; selected-product row evidence reviewed from selected-store PriceFull files with a 2026-06-11 continuation |
| Shufersal locked store | Resolved from official current Stores file |
| Rami Levy locked store | Resolved from official current Stores file through verified-TLS Cerberus login |
| Fallback registry | Shufersal fallback row observed, no fallback promoted |
| Canonical product coverage | 24 products reviewed; 11/24 Shufersal rows accepted, 12/24 Rami Levy rows accepted, 9 products accepted in both stores |
| Barcode replacements | 6 non-live source item-code replacements recorded; 2 proof-only placeholders remain unresolved |
| Receipt inputs | 4 required inputs still missing; collection criteria contract exists but is not accepted receipt evidence |
| Receipt intake manifest | [mvp-receipt-input-intake-manifest.json](./mvp-receipt-input-intake-manifest.json) records no-input collection readiness only; source-resolution `receipt_inputs` remain missing |
| Receipt test surrogates | Five ignored local receipt images are documented separately in [mvp-receipt-test-surrogates.json](./mvp-receipt-test-surrogates.json) as test-only non-evidence; one is line-level and four are total-only, and source-resolution `receipt_inputs` remain missing |
| Gold-set ledger | 52 rows still draft, review-required, evaluator-blocked |
| Handoff readiness | blocked_pending_product_barcode_receipt_gold_evidence |

## Source Candidates

| source_candidate_id | source_kind | inspection_status | freshness_status | accepted evidence |
|---|---|---|---|---|
| `source_kaggle_israeli_supermarkets` | `kaggle` | `metadata_only` | `partial` | Public Kaggle metadata page exposed dataset version `577`, `dateModified=2026-06-09T02:36:50.593Z`, and a 2.3GB archive path. No row proof was accepted because broad dataset download/import is out of scope. |
| `source_openisraeli_scrapers_reference` | `openisraeli_scraper_reference` | `inspected` | `reference_only` | Reference repo supports `SHUFERSAL` and `RAMI_LEVY`, with chain ids `7290027600007` and `7290058140886`. |
| `source_openisraeli_daily_publish_reference` | `daily_publish_reference` | `inspected` | `reference_only` | Reference repo documents daily scrape, Kaggle publish, and serving API patterns. |
| `source_official_price_portals` | `official_portal` | `partially_inspected` | `current` | Baseline selected-product evidence used Shufersal `PriceFull7290027600007-007-179-20260610-030000.gz` with 3501 item rows and Rami Levy `PriceFull7290058140886-055-202606100010.gz` with 9943 item rows. The 2026-06-11 continuation inspected Shufersal `PriceFull7290027600007-007-179-20260611-030000.gz`, 3510 item rows, and Rami Levy `PriceFull7290058140886-055-202606111200.gz`, 10008 item rows. |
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
| selected_store_pricefull | Baseline `PriceFull7290058140886-055-202606100010.gz`, `Last-Modified=2026-06-09T21:09:36Z`, 9943 item rows; continuation-inspected `PriceFull7290058140886-055-202606111200.gz`, `Last-Modified=2026-06-11T09:00:13Z`, 10008 item rows |

The Rami Levy PriceFull row count proves selected-store source-file availability. The v1.3 artifact also records selected-product and barcode replacement evidence, but accepted rows remain evidence only and do not trigger seed/import/evaluator readiness.

## Fallback Registry

| store_ref | chain_key | status | evidence |
|---|---|---|---|
| `store_shufersal_sheli_hayarden_90` | `shufersal` | `fallback_only` | Current Shufersal Stores file contains `StoreID=32`, `SubChainID=1`, `שלי רמת גן- קסם`, address `הירדן 90`. Not promoted. |
| `store_rami_levy_nearby_source_resolved_metro` | `rami_levy` | `fallback_only` | No fallback promoted because the locked Rami Levy primary store is source-resolved and artifact/schema v1.3 keeps `fallback_promotions` empty. |

## Selected Product Evidence

The selected-product review covers the 24 canonical MVP products against selected-store PriceFull files, including the 2026-06-11 continuation for the locked Shufersal and Rami Levy stores. It accepts only rows with enough chain/source identity evidence for this planning artifact. Conservative misses are intentional: ambiguous variant, pack, brand, or quantity evidence stays `insufficient`, `conflict`, or `missing` rather than creating a false match.

| canonical_key | Shufersal StoreID `179` | Rami Levy StoreID `055` | coverage |
|---|---|---|---|
| `cp_tnuva_milk_3pct_1l` | accepted | accepted | resolved |
| `cp_tara_milk_3pct_1l` | missing | conflict | conflict |
| `cp_tnuva_cottage_5pct_250g` | insufficient | accepted | partial |
| `cp_tara_cottage_5pct_250g` | accepted | accepted | resolved |
| `cp_tnuva_white_cheese_5pct_250g` | accepted | accepted | resolved |
| `cp_tnuva_sour_cream_15pct_200ml` | accepted | accepted | resolved |
| `cp_tnuva_butter_200g` | accepted | accepted | resolved |
| `cp_large_eggs_12` | accepted | accepted | resolved |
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

- Accepted source rows: 23 total, split as 11 Shufersal rows and 12 Rami Levy rows.
- Product coverage: 9 resolved in both stores, 5 partial, 5 conflict, and 5 missing/insufficient.
- Accepted rows expose real source item codes. The v1.3 barcode slice records 6 non-live replacements and leaves 2 placeholders unresolved.

## Barcode Replacement Evidence

The v1.3 artifact replaces proof-only placeholders only where accepted selected-product rows support a real source item code. This is still not live proof: every row keeps `live_proof_allowed=false`, and conflict/insufficient rows are preserved as evidence rather than used as matches.

| case_id | canonical_key | replacement_status | resolved_source_item_code | evidence summary |
|---|---|---|---|---|
| `GC-B01` | `cp_tnuva_milk_3pct_1l` | `resolved_from_accepted_source_evidence_non_live` | `7290004131074` | Shufersal and Rami Levy accepted the same code. |
| `GC-B02` | `cp_tnuva_cottage_5pct_250g` | `partially_resolved_one_chain_non_live` | `7290000041445` | Rami Levy accepted; Shufersal has the same code but remains insufficient because brand is not explicit. |
| `GC-B03` | `cp_osem_spaghetti_500g` | `resolved_from_accepted_source_evidence_non_live` | `7290000060880` | Shufersal and Rami Levy accepted the same code. |
| `GC-B04` | `cp_sugat_rice_1kg` | `unresolved_variant_ambiguity_keep_placeholder` | null | Both rows remain insufficient because the canonical product lacks a rice-variant decision. |
| `GC-B05` | `cp_coca_cola_1_5l` | `partially_resolved_one_chain_non_live` | `7290110115845` | Rami Levy accepted a single bottle; Shufersal conflict is a six-pack and is not used as proof. |
| `GC-B06` | `cp_starkist_tuna_oil_160g` | `unresolved_no_accepted_row_keep_placeholder` | null | No accepted row exists; conflict/insufficient evidence is retained for later review. |
| `GC-B07` | `cp_elite_turkish_coffee_100g` | `partially_resolved_one_chain_non_live` | `7290000176062` | Shufersal accepted plain coffee; Rami Levy conflict is cardamom and is not used as proof. |
| `GC-B08` | `cp_osem_bamba_80g` | `resolved_from_accepted_source_evidence_non_live` | `7290000066318` | Shufersal and Rami Levy accepted the same code. |

## Product, Barcode, Receipt Gates

- `selected_product_coverage`: partially collected. Accepted selected-product source rows now exist for 9 products in both stores and 5 products in one store only. The remaining products are blocked by missing rows or variant/pack/quantity/brand ambiguity.
- `barcode_replacements`: 6 proof-only placeholders now have non-live resolved source item codes from accepted evidence; `GC-B04` and `GC-B06` remain unresolved. `live_proof_allowed=false` for all 8.
- Future barcode work must not promote any case to live proof without receipt/gold/evaluator gates and explicit runtime-readiness review.
- `receipt_inputs`: all 4 matching-demo receipt placeholders remain missing and `ocr_benchmark_eligible=false`. The collection criteria are documented in [mvp-receipt-input-collection-contract.md](./mvp-receipt-input-collection-contract.md), but that contract is not accepted receipt evidence.
- `receipt_intake_manifest`: [mvp-receipt-input-intake-manifest.json](./mvp-receipt-input-intake-manifest.json) is a machine-readable collection checklist only. It does not change source-resolution JSON/schema, receipt input state, evaluator readiness, or OCR eligibility.
- `receipt_test_surrogates`: [mvp-receipt-test-surrogates.json](./mvp-receipt-test-surrogates.json) records five ignored local receipt images as quarantined test-only fixtures. They are outside locked-store proof scope and are not accepted receipt evidence, OCR benchmark evidence, matching-demo evidence, evaluator input, or live proof.
- `gold_set_cases`: all 52 cases remain `review_required=true`, `auto_accept_allowed=false`, `ready_for_evaluator=false`, and `ready_for_live_proof=false`.
- `fallback_promotions`: empty. No fallback store is promoted because both locked primary stores are source-resolved, and v1.3 keeps fallback promotion out of scope.

## Validation Summary

| field | value |
|---|---|
| overall_status | `partial_source_evidence_collected` |
| handoff_readiness | `blocked_pending_product_barcode_receipt_gold_evidence` |
| allowed_next_steps | `continue_source_resolution_evidence`, `collect_receipt_inputs` |
| blocked_next_steps | `seed_db_writes`, `import_db_writes`, `runtime_matching`, `evaluator_live_proof`, `frontend_changes`, `deployment_changes` |

The handoff remains blocked because selected-product coverage is still incomplete, two barcode placeholders remain unresolved, receipt inputs are missing, and the gold-set labels are still review-required. Receipt collection is contract-ready through [mvp-receipt-input-collection-contract.md](./mvp-receipt-input-collection-contract.md) and machine-readable through [mvp-receipt-input-intake-manifest.json](./mvp-receipt-input-intake-manifest.json), while [mvp-receipt-test-surrogates.json](./mvp-receipt-test-surrogates.json) provides five receipt-shaped local test surrogates only. No real redacted receipts or approved manual-demo lines have been collected. The next backend slice should collect receipt inputs against the contract, then review the 52-case gold set before seed/import/evaluator work.
