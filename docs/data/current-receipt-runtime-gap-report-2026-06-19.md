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
- Safe broader-store exact-code import candidates: `2`
- Unit-price-evidence blocked rows: `1`

The runtime/API path now preserves receipt unit price and quantity for unmatched multiplier rows. Two rows were ready for the controlled broader-store exact-code import/evaluator slice:

- `8410376061772` / `גולון ללא גלוטן ש`: receipt unit price `20.90`, quantity `2`, cheapest broader official unit price `17.90`, estimated line savings `6.00`.
- `8410376064353` / `ביסקוויט עם מילוי`: receipt unit price `20.00`, quantity `6`, cheapest broader official unit price `18.90`, estimated line savings `6.60`.

The second `8410376064353` row remains blocked because it has only line-total evidence (`20.00`) and no multiplier/unit-price evidence. This prevents repeating the line-total/unit-price mistake fixed for the cookies row.

## Gates

- Follow-up import: completed in [`broader-store-exact-code-cheaper-import-2026-06-19.md`](./broader-store-exact-code-cheaper-import-2026-06-19.md).
- DB writes: disabled by this report; performed only by the later strict import slice.
- Alias activation: disabled by this report.
- Runtime fuzzy promotion: disabled by this report.
- Live proof promotion: disabled by this report.
- Next strict task: generate the next gap report after the 4-match local proof, then decide whether to improve parser unit evidence or runtime candidate guardrails before any further import. Do not activate aliases, fuzzy matching, or broad live proof from this report.
