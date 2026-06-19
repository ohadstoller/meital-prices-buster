# Parser Duplicate Unit Fragment Fix - 2026-06-19

## Scope

This bugfix prevents OCR unit-price fragments from becoming separate matched products.

The controlled Rami Levy receipt has a quantity row:

```text
120.00 ... 8410376064353
20.00 X 6
```

Google Vision can also surface a later repeated `20.00 ... 8410376064353` fragment. Before this fix, that fragment could become a fourth matched product. That inflated savings because Meital compared the official `18.90` unit price against an OCR fragment `20.00` as if it were a separate line.

## Fix

`parseHebrewReceiptTextToLines` now drops duplicate same-code rows when:

- a recent previous row has the same item code,
- the previous row has reliable `quantity > 1` and `unitPrice` evidence,
- the current row has no quantity, unit price, or price-comparison basis, and
- the current line total equals the previous row unit price within the existing money tolerance.

The parser keeps the real quantity row and removes only the duplicate unit-price fragment. It does not write DB rows, activate aliases, enable runtime fuzzy matching, or change canonical/source truth.

## Evidence

- Local API response: [`local-parser-duplicate-unit-fragment-api-smoke-2026-06-19.json`](./local-parser-duplicate-unit-fragment-api-smoke-2026-06-19.json)
- Local browser smoke: [`local-parser-duplicate-unit-fragment-browser-smoke-2026-06-19.json`](./local-parser-duplicate-unit-fragment-browser-smoke-2026-06-19.json)
- Public Railway browser smoke: [`live-parser-duplicate-unit-fragment-browser-smoke-2026-06-19.json`](./live-parser-duplicate-unit-fragment-browser-smoke-2026-06-19.json)
- Corrected gap report: [`current-receipt-runtime-gap-report-after-parser-duplicate-fix-2026-06-19.json`](./current-receipt-runtime-gap-report-after-parser-duplicate-fix-2026-06-19.json)
- Corrected gap summary: [`current-receipt-runtime-gap-report-after-parser-duplicate-fix-2026-06-19.md`](./current-receipt-runtime-gap-report-after-parser-duplicate-fix-2026-06-19.md)

## Corrected Local Result

With `NEXT_PUBLIC_ENABLE_MOCKS=false`, local `/api/scan` now returns:

- matched cheaper rows: `3`
- unmatched or filtered rows: `4`
- receipt rows: `7`
- matched paid total: `199.00`
- matched fair total: `184.90`
- matched savings: `14.10`

Matched cheaper rows:

| Source code | Receipt unit | Quantity | Official unit | Line saving |
| --- | ---: | ---: | ---: | ---: |
| `8410376037883` | `12.40` | `3` | `11.90` | `1.50` |
| `8410376061772` | `20.90` | `2` | `17.90` | `6.00` |
| `8410376064353` | `20.00` | `6` | `18.90` | `6.60` |

## Public Railway Result

After pushing commit `418c354b74970732d666fc131b12619f8c1122dc` to `main`, the public Railway browser smoke against `https://web-production-f564a.up.railway.app` passes with the same corrected result:

- health: `200`
- Google Vision OCR upload: `200`
- matched cheaper rows: `3`
- unmatched or filtered rows: `4`
- share PNG: `200`
- browser path: upload -> chat -> reveal -> share, final path `/share`

The earlier broader-store import evidence that reported `4` matched rows is now historical only for this receipt. The corrected parser state is `3` matched / `4` unmatched locally and live.

## Remaining Gates

- Broad OCR/live-proof remains blocked.
- Runtime fuzzy matching remains disabled.
- No additional exact-code import candidates are created by this fix.
- Authenticated Railway deployment metadata readback remains blocked, so this is public behavior proof rather than authenticated deployment-identity proof.
