# MVP Source-Resolution Inspection Log

**Status:** Read-only partial source inspection; locked primary stores source-resolved
**Scope:** Shufersal + Rami Levy locked MVP proof scope in [mvp-proof-scope.md](./mvp-proof-scope.md)
**Updated:** 2026-06-09T21:00:30Z

This log records what was actually inspected and accepted. It does not authorize scraping/imports, seed DB writes, OCR, runtime matching, API/frontend changes, Railway/Postgres changes, or broad product matching.

## Sources Inspected

| source | result | accepted evidence |
|---|---|---|
| [OpenIsraeliSupermarkets/israeli-supermarket-scarpers](https://github.com/OpenIsraeliSupermarkets/israeli-supermarket-scarpers) | Inspected at `3f596f333829342f3fdf439ea487f448c0accca4` | `SHUFERSAL` and `RAMI_LEVY` scraper support; Shufersal chain id `7290027600007`; Rami Levy chain id `7290058140886`; Shufersal source URL `https://prices.shufersal.co.il/`; Rami Levy Cerberus username `RamiLevi`. |
| [OpenIsraeliSupermarkets/daily-publish-supermarket-data](https://github.com/OpenIsraeliSupermarkets/daily-publish-supermarket-data) | Inspected at `61598d2c92a50d47c4f160bd4ae0e3346d6ccb52` | Daily scrape/publish pattern, Kaggle publishing, and serving API reference. No current MVP source row was accepted from this repo. |
| [OpenIsraeliSupermarkets/israeli-supermarket-parsers](https://github.com/OpenIsraeliSupermarkets/israeli-supermarket-parsers) | Inspected at `e4c8511dd757be8c892abab46ed69aa46b977a87` | Parser factory contains `SHUFERSAL` and `RAMI_LEVY`; parser docs describe XML store/price/promo row conversion. Used as reference only. |
| [Shufersal official price portal](https://prices.shufersal.co.il/) | Current Stores and PriceFull files inspected | `Stores7290027600007-000-20260609-020.gz`, `LastUpdateDate=2026-06-09`, `LastUpdateTime=02:01:07`; `PriceFull7290027600007-007-179-20260609-030000.gz`, blob `Last-Modified=2026-06-09T10:11:34Z`. |
| [Rami Levy Cerberus portal](https://url.publishedprices.co.il/login) | Verified-TLS login accepted with published `RamiLevi` username and no password | Root `/file/json/dir` returned 2453 rows. Accepted files: `Stores7290058140886-000-20260609-050500.xml`, `LastUpdateDate=2026-06-09`, `LastUpdateTime=05:05:00.373`; `PriceFull7290058140886-055-202606091800.gz`, `Last-Modified=2026-06-09T14:59:44Z`, 9943 item rows. Prior anonymous FTP and hostname-mismatched FTPS attempts are superseded historical context only. |
| [Kaggle Israeli supermarkets dataset](https://www.kaggle.com/datasets/erlichsefi/israeli-supermarkets-2024) | Metadata-only | Public page exposed dataset version `577`, `dateModified=2026-06-09T02:36:50.593Z`, and a 2.3GB archive path. No row proof accepted because broad dataset download/import is out of scope. |

## Accepted Store Evidence

| proof target | evidence |
|---|---|
| Shufersal locked store | Chain `7290027600007`, `SubChainID=7`, `SubChainName=שופרסל אקספרס`, `StoreID=179`, `BikoretNo=7`, `StoreName=שופרסל אקספרס הרוא"ה רמת גן`, `Address=רח' הרוא"ה 152`, `City=8600`, `ZIPCode=5234302`. |
| Shufersal fallback store | Chain `7290027600007`, `SubChainID=1`, `SubChainName=שופרסל שלי`, `StoreID=32`, `StoreName=שלי רמת גן- קסם`, `Address=הירדן 90`, `City=8600`, `ZIPCode=5224701`. This remains fallback-only and is not promoted. |
| Rami Levy locked store | Chain `7290058140886`, `SubChainID=001`, `StoreID=055`, `BikoretNo=7`, `StoreName=רמת החייל`, `Address=דבורה הנביאה 127`, `City=5000`. |

## Product Candidate Probe

The Shufersal PriceFull probe was intentionally candidate-only. It used the current public StoreID `179` PriceFull file and found automated token-search candidates for 20 of 24 MVP canonical products. The probe is not accepted product coverage because it is single-chain only and produced false/near-miss examples:

| canonical_key | probe result | reason not accepted |
|---|---:|---|
| `cp_tnuva_milk_3pct_1l` | 5 candidate hits | Included 2L milk plus cottage/cheese rows because token search overmatched `תנובה` + `3`. |
| `cp_coca_cola_1_5l` | 3 candidate hits | First candidate was `6*1.5` multipack, not the single-bottle canonical target. |
| `cp_prigat_orange_1l` | 1 candidate hit | Candidate was 1.5L, not 1L. |
| `cp_osem_bamba_80g` | 2 candidate hits | Candidate rows look plausible but remain Shufersal-only and unreviewed. |
| `cp_angel_sliced_bread_750g`, `cp_ein_gedi_water_1_5l`, `cp_starkist_tuna_oil_160g`, `cp_sano_dish_soap_1l` | 0 candidate hits | No accepted absence claim because this was a bounded token probe, not a reviewed importer. |

This probe is useful evidence that the source file is reachable and that naive product-name matching will create false positives. It does not replace the later source-product import, accepted barcode replacement, or evaluator gold-set review.

Rami Levy selected-store `PriceFull7290058140886-055-202606091800.gz` was also confirmed reachable and current, with 9943 item rows for StoreID `055`. This is source-file availability evidence only. No row was reviewed as accepted identity coverage for the 24 canonical MVP products.

## Still Not Proven

- Accepted selected product row coverage for the 24 canonical products in either chain.
- Real source barcode replacements for the 8 proof-only barcode placeholders.
- Four redacted matching-demo receipts or approved manual-demo receipt line fixtures. Collection criteria are documented in [mvp-receipt-input-collection-contract.md](./mvp-receipt-input-collection-contract.md), but no receipt input evidence has been collected.
- Human-reviewed 52-case gold-set labels.
- Any seed/import/evaluator/API/frontend/deployment readiness.

## Handoff

The next allowed backend slice can collect receipt inputs against [mvp-receipt-input-collection-contract.md](./mvp-receipt-input-collection-contract.md) for the now-stable Shufersal + Rami Levy proof stores or continue selected-product row evidence. The receipt contract is collection criteria only, not accepted receipt evidence. Seed/import/evaluator implementation remains blocked until both chains have accepted selected-product row coverage, barcode placeholder replacements where available, receipt inputs, and reviewed gold labels.

Barcode placeholder replacement must be treated as a schema transition, not a quiet data edit. The current v1.1 artifact intentionally keeps every placeholder unresolved and non-live; a later approved barcode evidence slice should bump the evidence/schema version and add accepted source rows in the same change that permits resolved barcodes.
