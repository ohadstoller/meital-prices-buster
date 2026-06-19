# Current Receipt Runtime Gap Report After Broader Import — 2026-06-19

## Scope

This read-only report reruns the current receipt gap classifier after the broader-store exact-code import and local/live 4-match proof.

It consumes the saved local `/api/scan` response from [`local-broader-store-exact-code-import-ocr-api-smoke-2026-06-19.json`](./local-broader-store-exact-code-import-ocr-api-smoke-2026-06-19.json) and the existing source-backed official evidence report. It does not write DB rows, activate aliases, enable runtime fuzzy matching, or promote broad live proof.

## Evidence

- Machine-readable report: [`current-receipt-runtime-gap-report-after-broader-import-2026-06-19.json`](./current-receipt-runtime-gap-report-after-broader-import-2026-06-19.json)
- Source-backed official evidence: [`source-backed-alias-candidates-name-cleanup-2026-06-19.json`](./source-backed-alias-candidates-name-cleanup-2026-06-19.json)
- CLI:

```bash
pnpm --silent --dir web identity:current-receipt-runtime-gaps -- \
  --scan-response ../docs/data/local-broader-store-exact-code-import-ocr-api-smoke-2026-06-19.json \
  --source-backed-report ../docs/data/source-backed-alias-candidates-name-cleanup-2026-06-19.json
```

## Result

- Current scan rows: `8`
- Customer-facing cheaper rows: `4`
- Unmatched or filtered rows: `4`
- Rows with broader official exact-code source evidence: `6`
- Existing source matches filtered as not cheaper: `2`
- Rows with no strictly cheaper official source price: `2`
- Safe broader-store exact-code import candidates: `0`
- Unit-price-evidence blocked rows: `0`

The report confirms there are no remaining import-ready exact-code candidates for this receipt under the current source evidence. Further improvement should come from parser/runtime correctness and later source/name candidate work, not another exact-code import from this same report.

## Next Tasks

1. Harden parser/runtime handling for duplicate or line-total-only rows, especially the second `8410376064353` row that has no reliable unit multiplier.
2. Continue runtime candidate scorer guardrail work for rows without usable source codes or with OCR-truncated names, still behind explicit flags and evaluator proof.
3. Keep fuzzy matching, alias promotion, and broad arbitrary-receipt support blocked until the evaluator and smoke gates prove them.
