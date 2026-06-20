# Controlled Exact-Code Import Local/Live Refresh — 2026-06-20

## Scope

This refresh verifies the already-approved broader-store exact-code import for the two controlled receipt-overlap rows:

- `8410376061772` at official unit price `17.90`
- `8410376064353` at official unit price `18.90`

It does not add new production truth, manually enter receipt codes, activate aliases, enable broad fuzzy matching, or claim arbitrary Hebrew receipt support.

## Evidence

- Local DB access path: [`local-e2e-db-access-path-controlled-exact-import-2026-06-20.json`](./local-e2e-db-access-path-controlled-exact-import-2026-06-20.json)
- Local import verify: [`broader-store-exact-code-cheaper-import-local-e2e-verify-2026-06-20.json`](./broader-store-exact-code-cheaper-import-local-e2e-verify-2026-06-20.json)
- Local import write/no-op: [`broader-store-exact-code-cheaper-import-local-e2e-write-2026-06-20.json`](./broader-store-exact-code-cheaper-import-local-e2e-write-2026-06-20.json)
- Runtime-candidate evaluator: [`runtime-candidate-evaluator-controlled-exact-import-local-e2e-2026-06-20.json`](./runtime-candidate-evaluator-controlled-exact-import-local-e2e-2026-06-20.json)
- Full-catalog runtime readiness: [`full-catalog-runtime-readiness-controlled-exact-import-local-e2e-2026-06-20.json`](./full-catalog-runtime-readiness-controlled-exact-import-local-e2e-2026-06-20.json)
- Local raw scan response: [`local-e2e-controlled-exact-import-api-scan-2026-06-20.json`](./local-e2e-controlled-exact-import-api-scan-2026-06-20.json)
- Local OCR/browser smoke: [`local-e2e-controlled-exact-import-browser-smoke-2026-06-20.json`](./local-e2e-controlled-exact-import-browser-smoke-2026-06-20.json)
- Current receipt gap report: [`current-receipt-runtime-gap-report-controlled-exact-import-local-e2e-2026-06-20.json`](./current-receipt-runtime-gap-report-controlled-exact-import-local-e2e-2026-06-20.json)
- Live Railway OCR/browser smoke: [`live-controlled-exact-import-browser-smoke-2026-06-20.json`](./live-controlled-exact-import-browser-smoke-2026-06-20.json)
- Legacy DB evaluator mismatch artifact: [`db-source-of-truth-evaluator-controlled-exact-import-local-e2e-2026-06-20.json`](./db-source-of-truth-evaluator-controlled-exact-import-local-e2e-2026-06-20.json)

## Result

The local full-catalog DB path is ready with `2` chains, `4` stores, `10,908` canonical products, `12,511` source products, and `12,510` store prices.

The controlled broader-store import verifies `2` accepted candidates, `2` source products, `2` inactive barcode aliases, `2` broader proof stores, and `2` store-price rows. Write mode returns `write_verified_existing_noop`, so no duplicate rows were created.

The runtime-candidate evaluator remains clean with `197` guardrail cases, `100` positive match cases, `97` negative no-match cases, `0` false positives, and `0` wrong-canonical matches.

The local and public Railway OCR/browser smokes both pass at `3` matched cheaper products and `4` unmatched or filtered rows, with Google Vision OCR execution, real DB reads, share PNG generation, and browser final path `/share`.

## Remaining Gates

The refreshed current-receipt gap report has `0` additional safe broader-store exact-code import candidates. The remaining receipt rows are either not strictly cheaper, already filtered as not customer-facing, or require future source/name coverage work.

The legacy DB source-of-truth evaluator is not a valid pass gate for the local full-catalog DB path: it still expects the smaller proof DB count envelope and older active-alias manifest shape, so it reports count drift and alias-proof mismatches. The current guardrail for this expanded path is the runtime-candidate evaluator plus local/live OCR browser smoke.

Railway public HTTP readback is healthy through `/api/version`, `/api/health`, and the live smoke. Authenticated Railway CLI/OAuth readback remains blocked by `invalid_grant`, so CLI source/deploy metadata checks stay an infra cleanup item.

## Next Source Gap

The next useful source-coverage task is not another exact-code import for this receipt. It is improving source context for currently filtered/no-match rows, especially cases where official source rows exist but do not create a strictly cheaper claim, and separately improving guarded name/private-code coverage without enabling broad fuzzy matching by default.
