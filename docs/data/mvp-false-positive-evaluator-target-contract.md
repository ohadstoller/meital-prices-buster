# MVP False-Positive Evaluator Target Contract

Status: derived blocked-valid handoff.

This Markdown is derived documentation only. The machine source of truth for this false-positive target projection is the JSON report emitted by:

```bash
pnpm --dir web exec tsx scripts/backend-readiness/false-positive-evaluator-target-contract-report.ts
```

Expected current report fields:

- `artifactKind = db_independent_false_positive_evaluator_target_contract`
- `status = blocked_false_positive_evaluator_target_contract`
- `exitPolicy.exitCode = 0`
- `targetPolicy.targetName = zero_false_positive_mvp_static_contract`
- `targetPolicy.allowedFalsePositives = 0`
- `targetPolicy.falsePositiveRateTarget = 0`
- `targetPolicy.autoAcceptWithoutReviewAllowed = false`
- `targetPolicy.matchingExecutionAllowed = false`
- `totals.cases = 52`
- `totals.positiveAliasCases = 30`
- `totals.barcodePositiveCases = 8`
- `totals.negativeSafetyCases = 12`
- `totals.ambiguousManualReviewCases = 2`
- `totals.allowedFalsePositives = 0`
- `totals.executedEvaluatorRuns = 0`
- `totals.acceptedAutoMatches = 0`
- `totals.falsePositiveGateBlocked = 1`
- `totals.falsePositiveGateSatisfied = 0`

## Target

The allowed false positives is zero. Negative near-miss cases must remain unmatched, ambiguous no-auto-match cases require manual review, and barcode-positive cases remain blocked until barcode/live-proof scope is resolved.

The target requires all 52 human gold-label review decisions, all 52 source-review decisions, accepted receipt-demo inputs, resolved/scoped barcode blockers, approved import policy, and a later evaluator execution before any runtime matching or alias promotion can use it.

## Boundary

The evaluator-ready gate remains blocked. This artifact means the static target contract exists; it does not satisfy `false_positive_evaluator_target_defined`.

This artifact does not run or prove evaluator quality, record human decisions, approve labels, accept auto matches, activate aliases, run runtime matching, seed/import a database, run OCR, call API/frontend code, change Railway/Postgres configuration, or promote live proof.

In short: zero false positives is the future target, not current evaluator proof.
