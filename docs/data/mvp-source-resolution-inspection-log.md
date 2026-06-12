# MVP Source-Resolution Inspection Log

**Status:** Read-only partial source inspection; locked primary stores source-resolved, selected-product rows reviewed, and barcode evidence partially recorded
**Scope:** Shufersal + Rami Levy locked MVP proof scope in [mvp-proof-scope.md](./mvp-proof-scope.md)
**Updated:** 2026-06-11T11:24:08Z

This log records what was actually inspected and accepted. It does not authorize scraping/imports, seed DB writes, OCR, runtime matching, API/frontend changes, Railway/Postgres changes, or broad product matching.

## Sources Inspected

| source | result | accepted evidence |
|---|---|---|
| [OpenIsraeliSupermarkets/israeli-supermarket-scarpers](https://github.com/OpenIsraeliSupermarkets/israeli-supermarket-scarpers) | Inspected at `3f596f333829342f3fdf439ea487f448c0accca4` | `SHUFERSAL` and `RAMI_LEVY` scraper support; Shufersal chain id `7290027600007`; Rami Levy chain id `7290058140886`; Shufersal source URL `https://prices.shufersal.co.il/`; Rami Levy Cerberus username `RamiLevi`. |
| [OpenIsraeliSupermarkets/daily-publish-supermarket-data](https://github.com/OpenIsraeliSupermarkets/daily-publish-supermarket-data) | Inspected at `61598d2c92a50d47c4f160bd4ae0e3346d6ccb52` | Daily scrape/publish pattern, Kaggle publishing, and serving API reference. No current MVP source row was accepted from this repo. |
| [OpenIsraeliSupermarkets/israeli-supermarket-parsers](https://github.com/OpenIsraeliSupermarkets/israeli-supermarket-parsers) | Inspected at `e4c8511dd757be8c892abab46ed69aa46b977a87` | Parser factory contains `SHUFERSAL` and `RAMI_LEVY`; parser docs describe XML store/price/promo row conversion. Used as reference only. |
| [Shufersal official price portal](https://prices.shufersal.co.il/) | Current selected-store PriceFull file inspected | Baseline selected-product evidence used `PriceFull7290027600007-007-179-20260610-030000.gz`, 3501 parsed item rows. The 2026-06-11 continuation inspected `PriceFull7290027600007-007-179-20260611-030000.gz`, `Last-Modified=2026-06-11T10:21:10Z`, 3510 parsed item rows, and accepted the current L-size 12-egg row. Prior current Stores evidence remains accepted store-resolution proof. |
| [Rami Levy Cerberus portal](https://url.publishedprices.co.il/login) | Verified-TLS login accepted with published `RamiLevi` username and no password | Baseline selected-product evidence used `Stores7290058140886-000-20260610-050500.xml`, `LastUpdateDate=2026-06-10`, `LastUpdateTime=05:05:00.123`, `Last-Modified=2026-06-10T02:04:23Z`; `PriceFull7290058140886-055-202606100010.gz`, `Last-Modified=2026-06-09T21:09:36Z`, 9943 item rows. The 2026-06-11 continuation inspected `PriceFull7290058140886-055-202606111200.gz`, `Last-Modified=2026-06-11T09:00:13Z`, 10008 item rows, and did not promote any additional ambiguous rows. Prior anonymous FTP and hostname-mismatched FTPS attempts are superseded historical context only. |
| [Kaggle Israeli supermarkets dataset](https://www.kaggle.com/datasets/erlichsefi/israeli-supermarkets-2024) | Metadata-only | Public page exposed dataset version `577`, `dateModified=2026-06-09T02:36:50.593Z`, and a 2.3GB archive path. No row proof accepted because broad dataset download/import is out of scope. |

## Accepted Store Evidence

| proof target | evidence |
|---|---|
| Shufersal locked store | Chain `7290027600007`, `SubChainID=7`, `SubChainName=שופרסל אקספרס`, `StoreID=179`, `BikoretNo=7`, `StoreName=שופרסל אקספרס הרוא"ה רמת גן`, `Address=רח' הרוא"ה 152`, `City=8600`, `ZIPCode=5234302`. |
| Shufersal fallback store | Chain `7290027600007`, `SubChainID=1`, `SubChainName=שופרסל שלי`, `StoreID=32`, `StoreName=שלי רמת גן- קסם`, `Address=הירדן 90`, `City=8600`, `ZIPCode=5224701`. This remains fallback-only and is not promoted. |
| Rami Levy locked store | Chain `7290058140886`, `SubChainID=001`, `StoreID=055`, `BikoretNo=7`, `StoreName=רמת החייל`, `Address=דבורה הנביאה 127`, `City=5000`. |

## Selected Product Row Review

The selected-product review used selected-store PriceFull files for both chains and applied conservative identity judgment to all 24 canonical MVP products. The 2026-06-11 continuation accepted one additional Shufersal row for `cp_large_eggs_12`; all other reviewed blockers remained missing, insufficient, or conflict. Accepted rows are evidence-only and are not seed/import/evaluator inputs yet.

| result | count |
|---|---:|
| Shufersal accepted selected-product rows | 11 / 24 |
| Rami Levy accepted selected-product rows | 12 / 24 |
| Products accepted in both stores | 9 / 24 |
| Partial products with one accepted store row | 5 / 24 |
| Conflict products | 5 / 24 |
| Missing or insufficient products | 5 / 24 |

Accepted in both stores:

| canonical_key | accepted evidence |
|---|---|
| `cp_tnuva_milk_3pct_1l` | Same global item code `7290004131074`; compatible Tnuva 3% 1L rows in both stores. |
| `cp_tara_cottage_5pct_250g` | Same global item code `7290002868996`; compatible Tara 5% 250g rows. |
| `cp_tnuva_white_cheese_5pct_250g` | Same global item code `7290000047621`; compatible Tnuva 5% 250g rows. |
| `cp_tnuva_sour_cream_15pct_200ml` | Same global item code `7290004125455`; compatible Tnuva 15% 200ml rows. |
| `cp_tnuva_butter_200g` | Same global item code `7290116932033`; compatible Tnuva 200g butter rows. |
| `cp_large_eggs_12` | Same global item code `7290001201589`; current Shufersal StoreID `179` and Rami Levy StoreID `055` rows both explicitly match L eggs in a 12-unit pack. |
| `cp_osem_spaghetti_500g` | Same global item code `7290000060880`; compatible Osem spaghetti 500g rows. |
| `cp_hashachar_spread_500g` | Same global item code `7290000416021`; compatible Hashachar 500g spread rows. |
| `cp_osem_bamba_80g` | Same global item code `7290000066318`; compatible Osem Bamba 80g rows. |

Notable rejected or insufficient candidates:

- Tara 3% milk matched a 2L Rami Levy candidate, not the canonical 1L target.
- The earlier Shufersal egg mismatch is superseded: the 2026-06-11 Shufersal PriceFull file exposes L eggs in a 12-unit pack with the same accepted Rami Levy global item code.
- Shufersal Coca-Cola and Neviot candidates were multipacks, not single-bottle targets.
- Sugat rice and canola oil expose multiple variant rows, so the canonical seed needs a variant decision before aliasing.
- Starkist tuna exposes nominal-can versus drained-weight ambiguity and needs barcode/field review before acceptance.

This review confirms the product-matching risk that shaped the backend replan: token/name matching alone would create false positives. The artifact therefore records accepted, missing, conflict, and insufficient statuses separately.

## Barcode Replacement Evidence

The v1.3 barcode review converted accepted selected-product source item codes into non-live replacement evidence for 6 of the 8 proof-only placeholders. It did not collect new source files and did not promote any row to live proof.

| result | cases |
|---|---|
| Both-chain accepted same-code, non-live replacement | `GC-B01`, `GC-B03`, `GC-B08` |
| One-chain accepted, non-live partial replacement | `GC-B02`, `GC-B05`, `GC-B07` |
| Still unresolved | `GC-B04`, `GC-B06` |

Unresolved and partial caveats:

- `GC-B04` / Sugat rice remains unresolved because both selected-store rows are insufficient until the canonical rice variant is chosen.
- `GC-B06` / Starkist tuna remains unresolved because no accepted selected-product source row exists.
- `GC-B05` uses the accepted Rami Levy Coca-Cola single-bottle code only; the Shufersal six-pack row remains a rejected conflict.
- `GC-B07` uses the accepted Shufersal plain Turkish coffee code only; the Rami Levy cardamom row remains a rejected conflict.
- `live_proof_allowed=false` for all 8 barcode rows.

## Still Not Proven

- Complete accepted selected-product row coverage for all 24 canonical products in both chains.
- Complete barcode replacement coverage: 6 non-live source item-code replacements are recorded, but `GC-B04` and `GC-B06` remain unresolved and all 8 remain non-live.
- Four redacted matching-demo receipts or approved manual-demo receipt line fixtures. Collection criteria are documented in [mvp-receipt-input-collection-contract.md](./mvp-receipt-input-collection-contract.md), but no receipt input evidence has been collected.
- Five ignored local receipt images are documented as test-only surrogates in [mvp-receipt-test-surrogates.json](./mvp-receipt-test-surrogates.json). They are not counted as receipt input evidence because they are outside accepted proof scope; one remains below the collection contract gates and four are total-only without reviewed line transcription.
- Human-reviewed 52-case gold-set labels.
- Any seed/import/evaluator/API/frontend/deployment readiness.

## Handoff

The next allowed backend slice should collect receipt inputs against [mvp-receipt-input-collection-contract.md](./mvp-receipt-input-collection-contract.md). The receipt contract is collection criteria only, and [mvp-receipt-test-surrogates.json](./mvp-receipt-test-surrogates.json) is only a receipt-shaped testing fixture, not accepted receipt evidence. Seed/import/evaluator implementation remains blocked until selected-product and barcode gaps are accepted or explicitly scoped around, receipt inputs are collected, and gold labels are reviewed. The derived canonical seed fixture now contains 9 draft/non-import-ready products, 18 accepted source rows, and 9 inactive barcode aliases.

Barcode placeholder replacement remains explicit evidence, not runtime permission. The current v1.3 artifact records 6 non-live replacements and keeps 2 unresolved placeholders; later work must not use these rows for live proof until receipt and evaluator gates pass.
