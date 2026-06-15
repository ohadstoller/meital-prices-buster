# MVP Selected-Product Evidence Scope Decision

Status: blocked-valid selected-product scope decision.

Run the machine-readable report with:

```bash
pnpm --dir web exec tsx scripts/backend-readiness/selected-product-evidence-scope-decision-report.ts --format=json
```

## Scope Summary

This artifact consumes the selected-product evidence gap report and records the current MVP scope without promoting any downstream readiness.

| Bucket | Count | Decision |
| --- | ---: | --- |
| Static candidate only | 9 | Keep as static source candidates only until receipt inputs, import policy, false-positive evaluator, and evaluator preflight pass. |
| One-chain gap blocked | 5 | Collect a second-chain accepted source row or make a future explicit scope decision. |
| Conflict blocked | 5 | Resolve source identity conflict or explicitly scope out before evaluator/import use. |
| Missing/insufficient blocked | 5 | Collect source rows or explicitly scope out before evaluator/import use. |

## Guardrails

- 0 selected products are evaluator-ready.
- 0 selected products are import-ready.
- 0 selected products are runtime-match-ready.
- 0 selected products are live-proof-ready.
- Accepted source rows remain evidence only and cannot activate aliases or clear barcode/receipt/import gates.

This does not run scraping, DB import, OCR, API/frontend migration, runtime matching, alias activation, or Railway deployment.
