# MVP Receipt Demo Input Acceptance Decision

**Status:** blocked-valid, DB-independent decision
**Generated from:** `pnpm --dir web exec tsx scripts/backend-readiness/receipt-demo-input-acceptance-decision-report.ts`
**Inputs:** [mvp-receipt-input-acceptance-scaffold.json](./mvp-receipt-input-acceptance-scaffold.json), [mvp-receipt-line-surrogate-fixtures.json](./mvp-receipt-line-surrogate-fixtures.json)

This artifact records the current receipt-demo input decision for the locked Shufersal + Rami Levy proof scope. It does not accept receipt evidence, OCR benchmark evidence, matching-demo evidence, evaluator input, source-resolution updates, DB import data, API/frontend runtime data, or live proof.

## Decision

| input class | count | decision |
|---|---:|---|
| Official receipt placeholders | 4 | Blocked; no accepted input exists yet |
| Accepted real receipt inputs | 0 | Blocked until redaction, metadata stripping, store scope, line count, canonical overlap, and near-miss gates pass |
| Accepted manual-demo inputs | 0 | Blocked until user-provided manual-demo line sets are explicitly collected and reviewed |
| Local fixture receipts | 5 | Allowed only for local parser/fixture diagnostics |
| Local fixture lines | 16 | Not matching-demo evidence and not source-resolution evidence |
| OCR benchmark inputs | 0 | Blocked until a real redacted image passes OCR eligibility gates |

## Current Local Fixture Outcome

The local ignored receipt corpus is useful for developer smoke tests only:

- 3 fixture receipts contain line-level diagnostics.
- 2 fixture receipts are total-only diagnostics.
- 3 fixture receipts pass arithmetic checks against their observed paid totals.
- 0 fixture receipts are accepted for matching, OCR benchmarking, evaluator use, source-resolution updates, API/frontend runtime matching, or live proof.

## Gates

Future work must keep all of these blocked until a later data-bearing slice explicitly changes the evidence artifact:

- `mayAcceptReceiptEvidence=false`
- `mayUseLocalSurrogatesAsEvidence=false`
- `mayUseManualDemoForMatching=false`
- `mayRunOcr=false`
- `mayUseForMatchingDemo=false`
- `mayUseForOcrBenchmark=false`
- `mayUseForEvaluator=false`
- `mayUseForRuntimeMatching=false`
- `mayUseApiOrFrontend=false`
- `mayUseDatabase=false`
- `mayUseRailway=false`
- `mayPromoteLiveProof=false`

## Handoff

The next receipt-bearing step can only proceed when either:

- four real redacted receipts pass the collection contract, or
- four explicitly user-provided manual-demo line sets are collected and reviewed for matching proof only.

Until then, import policy, evaluator preflight, runtime matching, API/frontend integration, OCR provider integration, and live proof must treat receipt-demo input acceptance as blocked.
