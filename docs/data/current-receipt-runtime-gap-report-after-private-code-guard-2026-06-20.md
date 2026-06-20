# Current Receipt Runtime Gap Report After Private-Code Guard

Date: 2026-06-20

This evidence refresh uses the current local full-catalog DB path and the Rami
Levy long receipt fixture after the private-code source-context guard was
implemented.

## Inputs

- Raw scan response: `.omx/tmp/local-api-scan-current.json`
- Sanitized scan summary:
  [`local-api-scan-after-private-code-guard-2026-06-20.json`](./local-api-scan-after-private-code-guard-2026-06-20.json)
- Gap report:
  [`current-receipt-runtime-gap-report-after-private-code-guard-2026-06-20.json`](./current-receipt-runtime-gap-report-after-private-code-guard-2026-06-20.json)
- Source-backed evidence input:
  [`source-backed-alias-candidates-name-cleanup-2026-06-19.json`](./source-backed-alias-candidates-name-cleanup-2026-06-19.json)

## Result

- Status: `blocked_no_additional_broader_source_candidates`
- Total parsed scan rows: `7`
- Customer-facing cheaper rows: `3`
- Unmatched or filtered rows: `4`
- Safe broader-store exact-code import candidates: `0`
- Unit-price-evidence blocked rows: `0`
- Name/private-code context blocked rows: `0`

The remaining 4 rows are not missing product matches in this fixture. They are
filtered as `matched_source_not_cheaper`, so Meital should not show them as
cheaper findings.

## Gate Decision

No gate moved.

- No DB writes are allowed by this report.
- No aliases are activated.
- Broad fuzzy matching remains disabled.
- Live-proof promotion remains unchanged.

The next work should not be another controlled import for this receipt unless
new official evidence or a new receipt fixture introduces a strictly cheaper
candidate. The useful next lane is broader OCR/corpus coverage and guarded
runtime-name candidate quality for rows that truly have no exact-code match.
