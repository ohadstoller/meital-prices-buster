# MVP Receipt Input Gap Handoff

Status: derived blocked-valid handoff.

This Markdown is derived documentation only. The machine source of truth is the JSON report emitted by:

```bash
pnpm --dir web exec tsx scripts/backend-readiness/receipt-input-gap-handoff-report.ts
```

Expected current report fields:

- `artifactKind = db_independent_receipt_input_gap_handoff`
- `status = blocked_receipt_input_gap_handoff`
- `exitPolicy.exitCode = 0`
- `totals.officialReceiptPlaceholders = 4`
- `totals.missingOfficialReceiptInputs = 4`
- `totals.acceptedOfficialReceiptInputs = 0`
- `totals.shufersalReceiptGaps = 2`
- `totals.ramiLevyReceiptGaps = 2`
- `totals.localSurrogateReceipts = 5`
- `totals.localSurrogatesAcceptedAsEvidence = 0`
- `totals.lineFixtureReceipts = 5`
- `totals.ocrBenchmarkEligibleInputs = 0`
- `totals.evaluatorReadyInputs = 0`
- `totals.liveProofReadyInputs = 0`

## Current Official Gaps

All four official MVP receipt placeholders remain missing:

| receipt_ref | chain | required next evidence |
| --- | --- | --- |
| `receipt_shufersal_demo_01` | Shufersal | real redacted receipt or user-provided manual-demo lines, privacy review, 12-20 lines, at least 8 canonical overlaps, dairy percent/package-size near miss pressure, human review |
| `receipt_shufersal_demo_02` | Shufersal | real redacted receipt or user-provided manual-demo lines, privacy review, 12-20 lines, at least 8 canonical overlaps, private-label/variant/multipack near miss pressure, human review |
| `receipt_rami_levy_demo_01` | Rami Levy | real redacted receipt or user-provided manual-demo lines, privacy review, 12-20 lines, at least 8 canonical overlaps, dairy percent/package-size near miss pressure, human review |
| `receipt_rami_levy_demo_02` | Rami Levy | real redacted receipt or user-provided manual-demo lines, privacy review, 12-20 lines, at least 8 canonical overlaps, private-label/weighted/internal/multipack near miss pressure, human review |

Machine row freshness anchors:

- `receipt_ref = receipt_shufersal_demo_01`; `requiredNearMissPressure = dairy percent or package-size conflict`
- `receipt_ref = receipt_shufersal_demo_02`; `requiredNearMissPressure = private-label, variant, or multipack conflict`
- `receipt_ref = receipt_rami_levy_demo_01`; `requiredNearMissPressure = dairy percent or package-size conflict`
- `receipt_ref = receipt_rami_levy_demo_02`; `requiredNearMissPressure = private-label, weighted/internal, or multipack conflict`

## Boundary

The local receipt surrogate corpus remains quarantined as test-only. It does not satisfy official receipt input, matching-demo evidence, OCR benchmark evidence, evaluator input, live proof, source-resolution evidence, alias activation, runtime matching, DB/import readiness, API/frontend readiness, or Railway/deployment readiness.

Manual-demo lines remain unavailable in the current project state. A future data-bearing slice may use only user-provided manual-demo lines and must keep them ineligible for OCR benchmarking.

This artifact does not accept receipt evidence, generate manual-demo lines, update source-resolution evidence or schema, run OCR, parse receipts, write DB/import data, change API/frontend behavior, change Railway/Postgres configuration, or enable runtime matching.
