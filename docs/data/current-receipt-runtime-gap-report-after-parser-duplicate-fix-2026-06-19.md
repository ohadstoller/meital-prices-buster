# Current Receipt Runtime Gap Report After Parser Duplicate Fix - 2026-06-19

## Scope

This read-only report reruns the current receipt gap classifier after the parser duplicate unit-price fragment fix.

It consumes the corrected local `/api/scan` response from [`local-parser-duplicate-unit-fragment-api-smoke-2026-06-19.json`](./local-parser-duplicate-unit-fragment-api-smoke-2026-06-19.json) and the existing source-backed official evidence report. It does not write DB rows, activate aliases, enable runtime fuzzy matching, or promote broad live proof.

## Evidence

- Machine-readable report: [`current-receipt-runtime-gap-report-after-parser-duplicate-fix-2026-06-19.json`](./current-receipt-runtime-gap-report-after-parser-duplicate-fix-2026-06-19.json)
- Source-backed official evidence: [`source-backed-alias-candidates-name-cleanup-2026-06-19.json`](./source-backed-alias-candidates-name-cleanup-2026-06-19.json)
- CLI:

```bash
pnpm --silent --dir web identity:current-receipt-runtime-gaps -- \
  --scan-response ../docs/data/local-parser-duplicate-unit-fragment-api-smoke-2026-06-19.json \
  --source-backed-report ../docs/data/source-backed-alias-candidates-name-cleanup-2026-06-19.json
```

## Result

- Current scan rows: `7`
- Customer-facing cheaper rows: `3`
- Unmatched or filtered rows: `4`
- Rows with broader official exact-code source evidence: `5`
- Existing source matches filtered as not cheaper: `2`
- Rows with no strictly cheaper official source price: `2`
- Safe broader-store exact-code import candidates: `0`
- Unit-price-evidence blocked rows: `0`

The removed row was not a fourth product. It was a duplicate unit-price fragment for `8410376064353` after the real `120.00` / `20.00 X 6` quantity row had already been parsed.

## Next Tasks

1. Push and live-smoke the parser fix so Railway evidence matches the corrected local `3` / `4` behavior.
2. Continue runtime candidate scorer guardrail work for rows without usable source codes or with OCR-truncated names, still behind explicit flags and evaluator proof.
3. Keep fuzzy matching, alias promotion, and broad arbitrary-receipt support blocked until evaluator and smoke gates prove them.
