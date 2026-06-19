# OCR Name-Only Source Coverage Probe - 2026-06-19

## Outcome

The source-coverage probe for the remaining no-code OCR rows is blocked for
import or runtime-name photo promotion.

The corpus filter surfaced three sanitized no-code rows with the same
product-looking label:

- `שניצל דק טרי פרימיום קג`

Read-only local Postgres staging contains plausible schnitzel rows in the
selected stores, but the evidence is not strong enough to create source truth,
activate aliases, or claim a runtime-name photo match.

## Evidence

- Machine-readable probe:
  [`ocr-name-only-source-coverage-probe-2026-06-19.json`](./ocr-name-only-source-coverage-probe-2026-06-19.json)
- Corpus input:
  [`ocr-name-only-runtime-feed-corpus-coverage-after-filter-2026-06-19.json`](./ocr-name-only-runtime-feed-corpus-coverage-after-filter-2026-06-19.json)

Read-only query summary:

- no-code OCR rows inspected: `3`
- no-code runtime matches: `0`
- staged schnitzel rows in selected stores: `72`
- staged Rami Levy schnitzel rows: `56`
- staged Shufersal schnitzel rows: `16`
- strongest direct staged candidate: Rami Levy `055` /
  `7290002681137` / `שניצל דק דק פרימיום` at `59.90` per kg
- imported source rows for that direct candidate: `0`
- imported store-price rows for that direct candidate: `0`

The closest Shufersal by-weight rows have different source codes and different
names, including `שניצל עוף טרי ארוז שלי` and `שניצל פרימ טרי אר עטרה`.
They might be useful future review candidates, but they are not
barcode-compatible evidence for the no-code OCR label.

## Decision

Keep the no-code schnitzel rows blocked.

This probe does not permit:

- canonical product writes;
- source product writes;
- store-price writes;
- active alias writes;
- runtime-name photo proof;
- broad OCR proof;
- arbitrary Hebrew receipt support claims.

## Next Gate

The fastest safe path remains code-bearing OCR coverage first. Exact source
codes are much safer than no-code name-only rows. The no-code schnitzel row can
come back only if a later strict source-identity slice proves deterministic
fresh/by-weight identity from official data or labeled receipt evidence.
