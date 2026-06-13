# MVP Barcode Blocker Resolution

Status: blocked-valid handoff.

This artifact records the current DB-independent barcode blocker state for the 8 `barcode_positive` cases in `docs/data/mvp-gold-set.json`, using `docs/data/mvp-source-resolution-evidence.json` v1.3 as the source of barcode replacement truth.

## Current Totals

- 8 barcode-positive cases are in scope.
- 3 cases have accepted two-store non-live source item-code replacements: `GC-B01`, `GC-B03`, `GC-B08`.
- 3 cases have partial one-chain non-live replacements: `GC-B02`, `GC-B05`, `GC-B07`.
- 2 cases remain unresolved with proof placeholders retained: `GC-B04`, `GC-B06`.
- 0 rows are ready for alias activation, runtime matching, evaluator promotion, live proof, DB seed/import, OCR, API/frontend use, or Railway/deployment use.

## Machine Check

Run:

```bash
pnpm --dir web exec tsx scripts/product-identity/barcode-blocker-resolution-report.ts
```

Expected current result:

- `status = blocked_barcode_blocker_resolution`
- `exitPolicy.exitCode = 0`
- `totals.barcodeCases = 8`
- all aggregate capability flags are `false`

The report fails closed with `invalid_barcode_blocker_resolution` if source-resolution barcode cases and gold-set barcode cases drift, if any barcode/live/evaluator flag is promoted, if replacement totals change unexpectedly, or if the static source-of-truth index becomes invalid.

## Case Handoff

| Case | Current barcode state | Required next evidence |
| --- | --- | --- |
| `GC-B01` | `7290004131074`, accepted both stores, non-live | human gold-label review, inactive alias import, receipt overlap, evaluator false-positive gate, live proof after import |
| `GC-B02` | `7290000041445`, partial one-chain non-live | second-chain accepted row or explicit scope decision, human review, receipt overlap, evaluator gate |
| `GC-B03` | `7290000060880`, accepted both stores, non-live | human gold-label review, inactive alias import, receipt overlap, evaluator false-positive gate, live proof after import |
| `GC-B04` | unresolved placeholder retained | variant decision or scope exclusion, accepted source row for selected variant, human review |
| `GC-B05` | `7290110115845`, partial one-chain non-live | second-chain accepted row or explicit scope decision, human review, receipt overlap, evaluator gate |
| `GC-B06` | unresolved placeholder retained | accepted source row or scope exclusion, quantity-field review, human review |
| `GC-B07` | `7290000176062`, partial one-chain non-live | second-chain accepted row or explicit scope decision, human review, receipt overlap, evaluator gate |
| `GC-B08` | `7290000066318`, accepted both stores, non-live | human gold-label review, inactive alias import, receipt overlap, evaluator false-positive gate, live proof after import |

## Boundary

This does not modify `docs/data/mvp-gold-set.json`, activate aliases, write seed/import data, run OCR, run matching, add API/frontend behavior, or change Railway/deployment configuration. It is a blocker-resolution handoff only.
