# Broader-Store Exact-Code Cheaper Import — 2026-06-19

## Scope

This strict slice imported only the two receipt-overlap rows that had:

- exact global source-code evidence from official broader Rami Levy `PriceFull` rows,
- receipt unit-price and quantity evidence from the controlled OCR fixture,
- an official comparison-store unit price strictly lower than the receipt unit price.

It did not manually enter receipt codes as production truth, activate aliases, enable runtime fuzzy matching, or claim arbitrary Hebrew receipt support.

## Evidence

- Plan: [`../.omx/plans/prd-broader-store-exact-code-import-20260619T150257Z.md`](../../.omx/plans/prd-broader-store-exact-code-import-20260619T150257Z.md)
- Test spec: [`../.omx/plans/test-spec-broader-store-exact-code-import-20260619T150257Z.md`](../../.omx/plans/test-spec-broader-store-exact-code-import-20260619T150257Z.md)
- Dry-run report: [`broader-store-exact-code-cheaper-import-dry-run-2026-06-19.json`](./broader-store-exact-code-cheaper-import-dry-run-2026-06-19.json)
- DB write report: [`broader-store-exact-code-cheaper-import-write-2026-06-19.json`](./broader-store-exact-code-cheaper-import-write-2026-06-19.json)
- DB verify report: [`broader-store-exact-code-cheaper-import-verify-2026-06-19.json`](./broader-store-exact-code-cheaper-import-verify-2026-06-19.json)
- Evaluator report: [`db-source-of-truth-evaluator-after-broader-store-exact-code-import-2026-06-19.json`](./db-source-of-truth-evaluator-after-broader-store-exact-code-import-2026-06-19.json)
- Local OCR/API smoke: [`local-broader-store-exact-code-import-ocr-api-smoke-2026-06-19.json`](./local-broader-store-exact-code-import-ocr-api-smoke-2026-06-19.json)
- Local OCR/browser smoke: [`local-broader-store-exact-code-import-browser-smoke-2026-06-19.json`](./local-broader-store-exact-code-import-browser-smoke-2026-06-19.json)
- Public Railway smoke: [`live-broader-store-exact-code-import-browser-smoke-2026-06-19.json`](./live-broader-store-exact-code-import-browser-smoke-2026-06-19.json)

## Imported Rows

| Source code | Receipt unit | Quantity | Official price | Proof store |
| --- | ---: | ---: | ---: | --- |
| `8410376061772` | `20.90` | `2` | `17.90` | Rami Levy broader proof store `005` |
| `8410376064353` | `20.00` | `6` | `18.90` | Rami Levy broader proof store `001` |

The import wrote `2` content-bound canonical products, `2` source products, `2` inactive barcode aliases, `2` broader proof stores, and `2` store-price rows. Direct DB readback confirms both rows use snapshot date `2026-06-19`.

## Evaluator

The DB source-of-truth evaluator exits `0` in blocked-valid mode after the import:

- chains: `2`
- stores: `4`
- canonical products: `1599`
- source products: `3195`
- inactive aliases: `1599`
- store prices: `3216`
- false positives: `0`
- wrong canonical matches: `0`

The evaluator still blocks broad live proof, runtime fuzzy matching, and broad arbitrary-receipt support.

## Local E2E Result

With `NEXT_PUBLIC_ENABLE_MOCKS=false`, the local browser smoke passes:

- health: `200`
- Google Vision OCR upload: `200`
- matched cheaper rows: `4`
- unmatched or filtered rows: `4`
- share PNG: `200`
- browser path: upload -> chat -> reveal -> share, final path `/share`

This is a controlled exact-code proof for the local Rami Levy receipt fixture. It does not prove arbitrary Hebrew receipt support. The later parser duplicate-fragment fix in [`parser-duplicate-unit-fragment-fix-2026-06-19.md`](./parser-duplicate-unit-fragment-fix-2026-06-19.md) supersedes this local count for the same receipt: the corrected local state is `3` matched cheaper rows and `4` unmatched or filtered rows.

## Public E2E Result

After pushing commit `caf25a44fd3220dbec5d91ebd9286af412e2202c` to `main`, the public Railway browser smoke also passes against `https://web-production-f564a.up.railway.app`:

- health: `200`
- Google Vision OCR upload: `200`
- matched cheaper rows: `4`
- unmatched or filtered rows: `4`
- share PNG: `200`
- browser path: upload -> chat -> reveal -> share, final path `/share`

Authenticated Railway deployment metadata readback remains blocked, so this is public behavior proof rather than authenticated deployment-identity proof. This public `4` / `4` evidence is historical. The parser duplicate-fragment follow-up in [`parser-duplicate-unit-fragment-fix-2026-06-19.md`](./parser-duplicate-unit-fragment-fix-2026-06-19.md) is now pushed and re-smoked live at `3` matched cheaper rows / `4` unmatched or filtered rows.

## Next Tasks

1. Continue runtime candidate scorer guardrail work for rows without source codes or with OCR-truncated names, still without broad fuzzy activation.
