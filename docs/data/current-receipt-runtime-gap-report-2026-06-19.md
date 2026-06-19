# Current Receipt Runtime Gap Report — 2026-06-19

## Scope

This read-only slice explains why the current controlled Rami Levy OCR fixture still returns `1` customer-facing cheaper finding and `7` unmatched or filtered rows after selected-store catalog expansion and selected-store auto-decision import.

The report consumes the saved local `/api/scan` response and the existing source-backed official evidence report. It does not connect to Postgres, write canonical/source/store-price truth, activate aliases, enable runtime fuzzy matching, or promote live proof.

## Evidence

- Machine-readable report: [`current-receipt-runtime-gap-report-2026-06-19.json`](./current-receipt-runtime-gap-report-2026-06-19.json)
- Scan input: `.omx/tmp/local-api-scan-current.json`
- Source-backed official evidence: [`source-backed-alias-candidates-name-cleanup-2026-06-19.json`](./source-backed-alias-candidates-name-cleanup-2026-06-19.json)
- CLI:

```bash
pnpm --dir web identity:current-receipt-runtime-gaps -- \
  --scan-response ../.omx/tmp/local-api-scan-current.json \
  --source-backed-report ../docs/data/source-backed-alias-candidates-name-cleanup-2026-06-19.json
```

## Result

- Current scan rows: `8`
- Customer-facing cheaper rows: `1`
- Unmatched or filtered rows: `7`
- Rows with broader official exact-code source evidence: `6`
- Existing source matches filtered as not cheaper: `2`
- Rows with no strictly cheaper official source price: `2`
- Safe broader-store exact-code import candidates: `0`
- Unit-price-evidence blocked rows: `3`

The three blocked rows have official broader-store source rows that are lower than the displayed line total, but the current API output for unmatched rows does not expose receipt unit price and quantity:

- `8410376061772` / `גולון ללא גלוטן ש`: displayed line total `41.80`, cheapest broader official unit price `17.90`.
- `8410376064353` / `ביסקוויט עם מילוי`: displayed line total `120.00`, cheapest broader official unit price `18.90`.
- `8410376064353` / `ביסקוויט עם מילוי`: displayed line total `20.00`, cheapest broader official unit price `18.90`.

Because line totals can include multipliers such as `12.40 X 3`, these rows are blocked until unmatched OCR rows carry explicit `receiptUnitPrice` and `receiptQuantity` evidence. This prevents repeating the line-total/unit-price mistake fixed for the cookies row.

## Gates

- DB writes: disabled by this report.
- Alias activation: disabled by this report.
- Runtime fuzzy promotion: disabled by this report.
- Live proof promotion: disabled by this report.
- Next strict task: expose/preserve unmatched OCR unit price and quantity through `/api/scan`, then rerun this report. Only rows with official price strictly lower than receipt unit price may enter a controlled broader-store exact-code import/evaluator slice.
