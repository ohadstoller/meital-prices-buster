# MVP Source-Resolution Evidence Contract

**Status:** DB-independent partial source evidence collected; seed/import/evaluator still blocked
**Source plan:** [../../.omx/plans/backend-mvp-source-resolution-evidence-slice-20260609T020645Z.md](../../.omx/plans/backend-mvp-source-resolution-evidence-slice-20260609T020645Z.md)
**Scope artifact:** [mvp-proof-scope.md](./mvp-proof-scope.md)
**Receipt collection contract:** [mvp-receipt-input-collection-contract.md](./mvp-receipt-input-collection-contract.md)
**Evidence log:** [mvp-source-resolution-inspection-log.md](./mvp-source-resolution-inspection-log.md)
**Updated:** 2026-06-09T21:00:30Z

This artifact records the source-resolution evidence collected for the locked Shufersal + Rami Levy MVP proof scope. It remains DB-independent and does not implement scraping, import, OCR, runtime matching, seed writes, API/frontend work, DB migrations, Railway/Postgres changes, or broad product matching.

## Evidence Summary

| gate | status |
|---|---|
| Source candidates | Partially inspected; Shufersal and Rami Levy primary stores source-resolved; product identity coverage still unaccepted |
| Shufersal locked store | Resolved from official current Stores file |
| Rami Levy locked store | Resolved from official current Stores file through verified-TLS Cerberus login |
| Fallback registry | Shufersal fallback row observed, no fallback promoted |
| Canonical product coverage | Shufersal candidate probe and Rami Levy PriceFull availability only; 24 accepted slots still pending |
| Barcode replacements | 8 proof-only placeholders still unresolved |
| Receipt inputs | 4 required inputs still missing; collection criteria contract exists but is not accepted receipt evidence |
| Gold-set ledger | 52 rows still draft, review-required, evaluator-blocked |
| Handoff readiness | blocked_pending_rami_product_receipt_evidence |

## Source Candidates

| source_candidate_id | source_kind | inspection_status | freshness_status | accepted evidence |
|---|---|---|---|---|
| `source_kaggle_israeli_supermarkets` | `kaggle` | `metadata_only` | `partial` | Public Kaggle metadata page exposed dataset version `577`, `dateModified=2026-06-09T02:36:50.593Z`, and a 2.3GB archive path. No row proof was accepted because broad dataset download/import is out of scope. |
| `source_openisraeli_scrapers_reference` | `openisraeli_scraper_reference` | `inspected` | `reference_only` | Reference repo supports `SHUFERSAL` and `RAMI_LEVY`, with chain ids `7290027600007` and `7290058140886`. |
| `source_openisraeli_daily_publish_reference` | `daily_publish_reference` | `inspected` | `reference_only` | Reference repo documents daily scrape, Kaggle publish, and serving API patterns. |
| `source_official_price_portals` | `official_portal` | `partially_inspected` | `partial` | Shufersal current Stores file confirmed the locked store row and current `PriceFull7290027600007-007-179-20260609-030000` exposed candidate product rows. Rami Levy's official price-transparency instructions identify username `RamiLevi` with no password; verified-TLS Cerberus login exposed `Stores7290058140886-000-20260609-050500.xml` and selected-store `PriceFull7290058140886-055-202606091800.gz`. |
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
| source_row_ref | `Stores7290058140886-000-20260609-050500.xml#SubChainID=001&StoreID=055&BikoretNo=7` |
| source_row_name | `רמת החייל` |
| source_row_address | `דבורה הנביאה 127` |
| source_row_city | `5000` |
| source_timestamp | `LastUpdateDate=2026-06-09`, `LastUpdateTime=05:05:00.373`, `Last-Modified=2026-06-09T02:04:24Z` |
| selected_store_pricefull | `PriceFull7290058140886-055-202606091800.gz`, `Last-Modified=2026-06-09T14:59:44Z`, 9943 item rows |

The Rami Levy PriceFull row count proves selected-store source-file availability only. It is not accepted selected-product identity coverage and does not trigger seed/import/evaluator readiness.

## Fallback Registry

| store_ref | chain_key | status | evidence |
|---|---|---|---|
| `store_shufersal_sheli_hayarden_90` | `shufersal` | `fallback_only` | Current Shufersal Stores file contains `StoreID=32`, `SubChainID=1`, `שלי רמת גן- קסם`, address `הירדן 90`. Not promoted. |
| `store_rami_levy_nearby_source_resolved_metro` | `rami_levy` | `fallback_only` | No fallback promoted because the locked Rami Levy primary store is source-resolved and artifact/schema v1.1 keeps `fallback_promotions` empty. |

## Product, Barcode, Receipt Gates

- `selected_product_coverage`: all 24 canonical candidates remain pending for accepted coverage. A bounded Shufersal PriceFull token probe found candidate hits for 20 of 24 MVP products, but it also produced obvious false/near-miss candidates such as `חלב תנובה 3% 1 ליטר` hitting 2L milk and cottage/cheese rows, `קוקה קולה 1.5 ליטר` hitting a `6*1.5` multipack, and `פריגת תפוזים 1 ליטר` hitting a 1.5L variant. Rami Levy selected-store PriceFull availability was confirmed with 9943 item rows, but no row was reviewed as an exact selected-product identity match. These rows are not accepted identity proof and do not trigger seed/import/evaluator readiness.
- `barcode_replacements`: all 8 proof-only valid-checksum placeholders remain unresolved and `live_proof_allowed=false`.
- Future barcode evidence must be a separate schema/artifact version bump. Do not relax `resolved_source_item_code`, `evidence_rows`, or `live_proof_allowed` in this v1.1 artifact without collecting accepted source product rows for both chains in the same approved slice.
- `receipt_inputs`: all 4 matching-demo receipt placeholders remain missing and `ocr_benchmark_eligible=false`. The collection criteria are now documented in [mvp-receipt-input-collection-contract.md](./mvp-receipt-input-collection-contract.md), but that contract is not accepted receipt evidence and does not change schema v1.1 missing-input semantics.
- `gold_set_cases`: all 52 cases remain `review_required=true`, `auto_accept_allowed=false`, `ready_for_evaluator=false`, and `ready_for_live_proof=false`.
- `fallback_promotions`: empty. No fallback store is promoted because both locked primary stores are source-resolved, and artifact/schema v1.1 cannot encode fallback promotions.

## Validation Summary

| field | value |
|---|---|
| overall_status | `partial_source_evidence_collected` |
| handoff_readiness | `blocked_pending_rami_product_receipt_evidence` |
| allowed_next_steps | `continue_source_resolution_evidence`, `collect_receipt_inputs` |
| blocked_next_steps | `seed_db_writes`, `import_db_writes`, `runtime_matching`, `evaluator_live_proof`, `frontend_changes`, `deployment_changes` |

The `handoff_readiness` enum remains `blocked_pending_rami_product_receipt_evidence` because product and receipt proof is still missing, not because the Rami Levy store row remains unresolved. Receipt collection is contract-ready through [mvp-receipt-input-collection-contract.md](./mvp-receipt-input-collection-contract.md), but no real redacted receipts or approved manual-demo lines have been collected. The next backend slice can collect receipt inputs against that contract for the now-stable Shufersal + Rami Levy proof stores or continue selected-product row evidence. Seed/import/evaluator implementation remains blocked until accepted selected product row coverage exists for both chains, replacement evidence exists for the 8 barcode placeholders where available, 4 receipt inputs or explicitly labeled manual-demo lines are provided, and the 52-case gold set is reviewed.
