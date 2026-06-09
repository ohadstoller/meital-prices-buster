# MVP Source-Resolution Evidence Contract Scaffold

**Status:** DB-independent contract scaffold, source evidence pending
**Source plan:** [../../.omx/plans/backend-mvp-source-resolution-evidence-slice-20260609T020645Z.md](../../.omx/plans/backend-mvp-source-resolution-evidence-slice-20260609T020645Z.md)
**Scope artifact:** [mvp-proof-scope.md](./mvp-proof-scope.md)
**Generated:** 2026-06-09T03:00:40Z

This artifact set defines the evidence shape required before seed, import, evaluator, OCR, runtime matching, frontend, deployment, or Railway/Postgres work. It intentionally does not inspect external sources, download files, scrape, import data, or claim source evidence.

## Scaffold Summary

| gate | status |
|---|---|
| Primary store contracts | 2 present, source-derived values pending |
| Fallback registry | 2 fallback-only refs present |
| Canonical product coverage slots | 24 present, per-store rows pending |
| Barcode replacement slots | 8 present, all live-proof blocked |
| Receipt input placeholders | 4 present, all missing |
| Gold-set evidence ledger | 52 rows present, all review/source evidence pending |
| Fallback promotions | Empty array; no fallback triggered |
| Handoff readiness | contract_ready_for_evidence_collection |

## Source Candidates To Inspect Later

| source_candidate_id | source_kind | inspection_status | freshness_status | notes |
|---|---|---|---|---|
| source_kaggle_israeli_supermarkets | kaggle | not_started | unknown | Primary later inspection candidate for selected-chain files and freshness metadata. |
| source_openisraeli_scrapers_reference | openisraeli_parser | not_started | unknown | Later parser/reference candidate only; no repository inspection performed in this scaffold slice. |
| source_openisraeli_daily_publish_reference | daily_publish_reference | not_started | unknown | Later freshness/publication-pattern reference only. |
| source_official_price_portals | official_portal | not_started | unknown | Fallback authority for store/source-row presence and selected-product rows when primary source data is stale or incomplete. |
| source_manual_receipt_inputs | manual_receipt | not_started | unknown | Receipt inputs are missing in this scaffold and must be provided in a later approved slice. |

## Primary Store Contracts

| store_ref | chain_key | chain_code | external_store_id | source_row_presence | freshness_status | usable_for_import |
|---|---|---|---|---|---|---|
| store_shufersal_express_ramat_gan_haraa_152 | shufersal | pending | pending | pending | unknown | false |
| store_rami_levy_ramat_hahayal_dvora_127 | rami_levy | pending | pending | pending | unknown | false |

## Fallback Registry

| store_ref | chain_key | status | trigger |
|---|---|---|---|
| store_shufersal_sheli_hayarden_90 | shufersal | fallback_only | Primary Shufersal candidate is absent from source rows or lacks usable selected-product coverage |
| store_rami_levy_nearby_source_resolved_metro | rami_levy | fallback_only | Primary Rami Levy candidate is absent from source rows or lacks usable selected-product coverage |

## Coverage And Evidence Slots

- selected_product_coverage: 24 canonical candidates. Every per-store source row is pending and every product has coverage_status=pending.
- barcode_replacements: 8 proof-only placeholder cases. Every row has replacement_status=unresolved_keep_placeholder_for_tests_only, cross_chain_evidence_status=not_started, and live_proof_allowed=false.
- receipt_inputs: 4 receipt placeholders. Every row has input_kind=missing, image_status=not_available, and ocr_benchmark_eligible=false.
- gold_set_cases: 52 case ledger rows. Every row has review_required=true, auto_accept_allowed=false, ready_for_evaluator=false, and ready_for_live_proof=false.
- fallback_promotions: empty. Fallback stores remain inactive until a later evidence-collection slice justifies promotion.

## Barcode Placeholder Slots

| case_id | placeholder_source_item_code | canonical_key | replacement_status | cross_chain_evidence_status | live_proof_allowed |
|---|---|---|---|---|---|
| GC-B01 | 9990000000012 | cp_tnuva_milk_3pct_1l | unresolved_keep_placeholder_for_tests_only | not_started | false |
| GC-B02 | 9990000000029 | cp_tnuva_cottage_5pct_250g | unresolved_keep_placeholder_for_tests_only | not_started | false |
| GC-B03 | 9990000000036 | cp_osem_spaghetti_500g | unresolved_keep_placeholder_for_tests_only | not_started | false |
| GC-B04 | 9990000000043 | cp_sugat_rice_1kg | unresolved_keep_placeholder_for_tests_only | not_started | false |
| GC-B05 | 9990000000050 | cp_coca_cola_1_5l | unresolved_keep_placeholder_for_tests_only | not_started | false |
| GC-B06 | 9990000000067 | cp_starkist_tuna_oil_160g | unresolved_keep_placeholder_for_tests_only | not_started | false |
| GC-B07 | 9990000000074 | cp_elite_turkish_coffee_100g | unresolved_keep_placeholder_for_tests_only | not_started | false |
| GC-B08 | 9990000000081 | cp_osem_bamba_80g | unresolved_keep_placeholder_for_tests_only | not_started | false |

## Receipt Input Placeholders

| receipt_ref | chain_key | store_ref | input_kind | required_lines | canonical_overlap_min | ocr_benchmark_eligible |
|---|---|---|---|---:|---:|---|
| receipt_shufersal_demo_01 | shufersal | store_shufersal_express_ramat_gan_haraa_152 | missing | 12-20 | 8 | false |
| receipt_shufersal_demo_02 | shufersal | store_shufersal_express_ramat_gan_haraa_152 | missing | 12-20 | 8 | false |
| receipt_rami_levy_demo_01 | rami_levy | store_rami_levy_ramat_hahayal_dvora_127 | missing | 12-20 | 8 | false |
| receipt_rami_levy_demo_02 | rami_levy | store_rami_levy_ramat_hahayal_dvora_127 | missing | 12-20 | 8 | false |

## Validation Summary

| field | value |
|---|---|
| overall_status | contract_ready |
| handoff_readiness | contract_ready_for_evidence_collection |
| allowed_next_steps | source_evidence_collection |
| blocked_next_steps | seed_db_writes, import_db_writes, runtime_matching, evaluator_live_proof, frontend_changes, deployment_changes |

The only allowed next step is a separate read-only source evidence collection slice. Seed DB writes, import DB writes, runtime matching, evaluator live proof, frontend changes, and deployment changes remain blocked.

`overall_status` and `scope_status` only mean the contract scaffold is ready. Downstream seed/import/evaluator work must stay keyed to `validation_summary.handoff_readiness` and remain blocked until a later approved evidence slice explicitly changes the handoff state.

## Future Evidence Collection Requirements

A later slice may fill the pending fields only after approved read-only source inspection. It must resolve chain_code, external_store_id, source-row presence, freshness, selected-product row counts, barcode replacement evidence, receipt input evidence, fallback promotion evidence when triggered, and gold-set human review. Until then, this scaffold remains a contract only.
