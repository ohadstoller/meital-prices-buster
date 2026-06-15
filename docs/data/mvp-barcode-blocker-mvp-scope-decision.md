# MVP Barcode Blocker Scope Decision

Status: blocked-valid barcode MVP scope decision.

Run the machine-readable report with:

```bash
pnpm --dir web exec tsx scripts/backend-readiness/barcode-blocker-mvp-scope-decision-report.ts --format=json
```

## Scope Summary

This artifact consumes the barcode scope successor decision and records the current MVP live-proof scope without promoting barcode readiness.

| Bucket | Cases | Decision |
| --- | --- | --- |
| Blocked candidates | `GC-B01`, `GC-B03`, `GC-B08` | Keep as blocked future evaluator-preflight candidates only. |
| Partial one-chain excluded | `GC-B02`, `GC-B05`, `GC-B07` | Exclude from current MVP live proof until second-chain evidence or a future human scope decision exists. |
| Unresolved excluded | `GC-B04`, `GC-B06` | Exclude from current MVP live proof until replacement evidence or a future scope decision exists. |

## Guardrails

- 0 barcode cases clear the barcode gate.
- 0 barcode aliases may be activated.
- 0 barcode cases are runtime-match-ready.
- 0 barcode cases are evaluator-ready.
- 0 barcode cases are live-proof-ready.

This does not run scraping, DB import, OCR, API/frontend migration, runtime matching, alias activation, or Railway deployment.
