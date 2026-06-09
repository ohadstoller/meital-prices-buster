# MVP Source-Resolution Inspection Log

**Status:** Read-only partial source inspection
**Scope:** Shufersal + Rami Levy locked MVP proof scope in [mvp-proof-scope.md](./mvp-proof-scope.md)
**Updated:** 2026-06-09T18:42:33Z

This log records what was actually inspected and accepted. It does not authorize scraping/imports, seed DB writes, OCR, runtime matching, API/frontend changes, Railway/Postgres changes, or broad product matching.

## Sources Inspected

| source | result | accepted evidence |
|---|---|---|
| [OpenIsraeliSupermarkets/israeli-supermarket-scarpers](https://github.com/OpenIsraeliSupermarkets/israeli-supermarket-scarpers) | Inspected at `3f596f333829342f3fdf439ea487f448c0accca4` | `SHUFERSAL` and `RAMI_LEVY` scraper support; Shufersal chain id `7290027600007`; Rami Levy chain id `7290058140886`; Shufersal source URL `https://prices.shufersal.co.il/`; Rami Levy Cerberus username `RamiLevi`. |
| [OpenIsraeliSupermarkets/daily-publish-supermarket-data](https://github.com/OpenIsraeliSupermarkets/daily-publish-supermarket-data) | Inspected at `61598d2c92a50d47c4f160bd4ae0e3346d6ccb52` | Daily scrape/publish pattern, Kaggle publishing, and serving API reference. No current MVP source row was accepted from this repo. |
| [OpenIsraeliSupermarkets/israeli-supermarket-parsers](https://github.com/OpenIsraeliSupermarkets/israeli-supermarket-parsers) | Inspected at `e4c8511dd757be8c892abab46ed69aa46b977a87` | Parser factory contains `SHUFERSAL` and `RAMI_LEVY`; parser docs describe XML store/price/promo row conversion. Used as reference only. |
| [Shufersal official price portal](https://prices.shufersal.co.il/) | Current Stores file inspected | `Stores7290027600007-000-20260609-020.gz`, `LastUpdateDate=2026-06-09`, `LastUpdateTime=02:01:07`. |
| [Rami Levy Cerberus portal](https://url.publishedprices.co.il/login) | Reachable, source rows not accepted | Login page returned 200. Bounded curl login attempts failed CSRF checks; simple FTP listing returned no rows. |
| [Kaggle Israeli supermarkets dataset](https://www.kaggle.com/datasets/erlichsefi/israeli-supermarkets-2024) | Metadata-only | Linked by daily-publish README. Direct unauthenticated HEAD did not provide accepted row/freshness proof. |

## Accepted Store Evidence

| proof target | evidence |
|---|---|
| Shufersal locked store | Chain `7290027600007`, `SubChainID=7`, `SubChainName=שופרסל אקספרס`, `StoreID=179`, `BikoretNo=7`, `StoreName=שופרסל אקספרס הרוא"ה רמת גן`, `Address=רח' הרוא"ה 152`, `City=8600`, `ZIPCode=5234302`. |
| Shufersal fallback store | Chain `7290027600007`, `SubChainID=1`, `SubChainName=שופרסל שלי`, `StoreID=32`, `StoreName=שלי רמת גן- קסם`, `Address=הירדן 90`, `City=8600`, `ZIPCode=5224701`. This remains fallback-only and is not promoted. |
| Rami Levy locked store | Chain code `7290058140886` is reference-resolved from OpenIsraeli scraper code. External store id and source-row presence remain unconfirmed. |

## Still Not Proven

- Rami Levy external store id and current source-row presence for `דבורה הנביאה 127`.
- Selected product row coverage for the 24 canonical products in either chain.
- Real source barcode replacements for the 8 proof-only barcode placeholders.
- Four redacted matching-demo receipts or approved manual-demo receipt line fixtures.
- Human-reviewed 52-case gold-set labels.
- Any seed/import/evaluator/API/frontend/deployment readiness.

## Handoff

The next allowed backend slices are read-only source-resolution continuation and receipt-input collection. Seed/import/evaluator implementation remains blocked until both chains have usable store/source rows, selected-product row coverage, barcode placeholder replacements where available, receipt inputs, and reviewed gold labels.

Barcode placeholder replacement must be treated as a schema transition, not a quiet data edit. The current v1.1 artifact intentionally keeps every placeholder unresolved and non-live; a later approved barcode evidence slice should bump the evidence/schema version and add accepted source rows in the same change that permits resolved barcodes.
