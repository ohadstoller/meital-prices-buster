# MVP Selected-Product Evidence Gap Report

Status: blocked-valid selected-product and barcode evidence gap report.

This Markdown is derived documentation only. The machine source of truth is the JSON report emitted by:

```bash
pnpm --dir web exec tsx scripts/backend-readiness/selected-product-evidence-gap-report.ts --format=json
```

## Current Summary

- `status = blocked_selected_product_evidence_gap_report`
- `canonicalProducts = 24`
- `resolvedProducts = 9`
- `partialProducts = 5`
- `conflictProducts = 5`
- `missingOrInsufficientProducts = 5`
- `evaluatorBlockingProducts = 15`
- `acceptedSourceRowsTotal = 23`
- `acceptedShufersalRows = 11`
- `acceptedRamiLevyRows = 12`
- `barcodeCases = 8`
- `barcodeTwoStoreNonLiveCandidates = 3`
- `barcodePartialOneChainCases = 3`
- `barcodeUnresolvedOrExcludedCases = 2`
- `barcodeGateClearableCases = 0`

All capability flags remain false. This report does not promote evaluator readiness, activate aliases, run runtime matching, seed/import a database, run OCR, call API/frontend code, change Railway, or clear live proof.

## Selected-Product Gaps

| canonical_key | coverage | accepted chains | Shufersal | Rami Levy | blocker category |
|---|---|---:|---|---|---|
| `cp_tnuva_milk_3pct_1l` | resolved | 2/2 | accepted | accepted | none_resolved |
| `cp_tara_milk_3pct_1l` | conflict | 0/2 | missing | conflict | conflict_requires_source_review |
| `cp_tnuva_cottage_5pct_250g` | partial | 1/2 | insufficient | accepted | partial_one_chain_or_insufficient |
| `cp_tara_cottage_5pct_250g` | resolved | 2/2 | accepted | accepted | none_resolved |
| `cp_tnuva_white_cheese_5pct_250g` | resolved | 2/2 | accepted | accepted | none_resolved |
| `cp_tnuva_sour_cream_15pct_200ml` | resolved | 2/2 | accepted | accepted | none_resolved |
| `cp_tnuva_butter_200g` | resolved | 2/2 | accepted | accepted | none_resolved |
| `cp_large_eggs_12` | resolved | 2/2 | accepted | accepted | none_resolved |
| `cp_angel_sliced_bread_750g` | missing | 0/2 | missing | insufficient | missing_or_insufficient_source_rows |
| `cp_osem_spaghetti_500g` | resolved | 2/2 | accepted | accepted | none_resolved |
| `cp_sugat_rice_1kg` | conflict | 0/2 | insufficient | insufficient | conflict_requires_source_review |
| `cp_sugat_sugar_1kg` | missing | 0/2 | insufficient | insufficient | missing_or_insufficient_source_rows |
| `cp_flour_1kg` | missing | 0/2 | missing | missing | missing_or_insufficient_source_rows |
| `cp_canola_oil_1l` | missing | 0/2 | missing | insufficient | missing_or_insufficient_source_rows |
| `cp_neviot_water_1_5l` | partial | 1/2 | conflict | accepted | partial_one_chain_or_insufficient |
| `cp_ein_gedi_water_1_5l` | conflict | 0/2 | conflict | conflict | conflict_requires_source_review |
| `cp_coca_cola_1_5l` | partial | 1/2 | conflict | accepted | partial_one_chain_or_insufficient |
| `cp_prigat_orange_1l` | conflict | 0/2 | conflict | insufficient | conflict_requires_source_review |
| `cp_starkist_tuna_oil_160g` | conflict | 0/2 | conflict | insufficient | conflict_requires_source_review |
| `cp_hashachar_spread_500g` | resolved | 2/2 | accepted | accepted | none_resolved |
| `cp_elite_turkish_coffee_100g` | partial | 1/2 | accepted | conflict | partial_one_chain_or_insufficient |
| `cp_osem_bamba_80g` | resolved | 2/2 | accepted | accepted | none_resolved |
| `cp_sano_dish_soap_1l` | missing | 0/2 | missing | missing | missing_or_insufficient_source_rows |
| `cp_lily_toilet_paper_32` | partial | 1/2 | accepted | missing | partial_one_chain_or_insufficient |

## Barcode Gap Buckets

| case_id | canonical_key | replacement status | bucket | source item code | gate clear allowed |
|---|---|---|---|---|---|
| `GC-B01` | `cp_tnuva_milk_3pct_1l` | resolved_from_accepted_source_evidence_non_live | two_store_non_live_candidate_blocked | 7290004131074 | false |
| `GC-B02` | `cp_tnuva_cottage_5pct_250g` | partially_resolved_one_chain_non_live | partial_one_chain_requires_more_evidence | 7290000041445 | false |
| `GC-B03` | `cp_osem_spaghetti_500g` | resolved_from_accepted_source_evidence_non_live | two_store_non_live_candidate_blocked | 7290000060880 | false |
| `GC-B04` | `cp_sugat_rice_1kg` | unresolved_variant_ambiguity_keep_placeholder | unresolved_or_excluded_from_mvp_live_proof | missing | false |
| `GC-B05` | `cp_coca_cola_1_5l` | partially_resolved_one_chain_non_live | partial_one_chain_requires_more_evidence | 7290110115845 | false |
| `GC-B06` | `cp_starkist_tuna_oil_160g` | unresolved_no_accepted_row_keep_placeholder | unresolved_or_excluded_from_mvp_live_proof | missing | false |
| `GC-B07` | `cp_elite_turkish_coffee_100g` | partially_resolved_one_chain_non_live | partial_one_chain_requires_more_evidence | 7290000176062 | false |
| `GC-B08` | `cp_osem_bamba_80g` | resolved_from_accepted_source_evidence_non_live | two_store_non_live_candidate_blocked | 7290000066318 | false |

## Handoff

Future source-review or import-preflight work should start with the 15 evaluator-blocking products above, especially the 5 partial products and 3 partial barcode cases. The two unresolved barcode cases, `GC-B04` and `GC-B06`, stay excluded from MVP live proof until source replacement evidence or an explicit scope decision exists.

The local receipt corpus remains useful only for test/OCR-smoke candidates. It does not satisfy matching-demo input, evaluator input, source-resolution input, OCR benchmark evidence, or live proof.
