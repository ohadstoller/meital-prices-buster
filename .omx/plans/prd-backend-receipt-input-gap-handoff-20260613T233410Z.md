# PRD: Backend Receipt Input Gap Handoff

## Decision

Add a DB-independent receipt input gap handoff report and docs artifact that turns the current "receipt inputs are still missing" state into a stable machine-checkable handoff for future data-bearing receipt collection.

## RALPLAN-DR Summary

### Principles

- Preserve evidence boundaries: test-only surrogates are not official receipt evidence.
- Prefer false negatives over false confidence: missing receipt inputs must remain blocking.
- Make future collection requirements explicit per official placeholder.
- Keep all runtime, OCR, evaluator, DB/import, API/frontend, and Railway permissions false.
- Reuse existing readiness artifacts rather than creating a parallel receipt source of truth.

### Decision Drivers

1. The evaluator-ready gate remains blocked by missing accepted receipt inputs.
2. The user has provided local receipt images, but they are already classified as test-only/non-evidence.
3. Future data-bearing receipt collection needs a crisp handoff that says exactly what must be supplied.

### Viable Options

| Option | Pros | Cons | Decision |
| --- | --- | --- | --- |
| Add a narrow receipt-input gap handoff report | Machine-checkable, explicit per-placeholder requirements, preserves boundaries | Adds one report surface | Chosen |
| Extend `receipt-input-contract-report` only | Fewer files | Mixes collection criteria validation with downstream handoff semantics | Rejected |
| Docs-only checklist | Fast | Not fail-closed or CLI-verifiable | Rejected |
| Accept local receipt surrogates as matching-demo evidence | Would unblock sooner | Violates prior quarantine and locked-store proof scope | Rejected |
| Generate manual-demo receipt lines | Would create data quickly | Violates user-provided/manual-demo contract and risks invented evidence | Rejected |

## Scope

Implement a read-only report that consumes the existing receipt-input readiness artifacts and emits:

- current blocked status,
- source report statuses,
- literal false aggregate capability flags,
- per-placeholder gap rows for the four official receipt refs,
- local surrogate boundary summary,
- source-resolution/schema update gate summary,
- blockers and invalid reasons,
- exit policy.

Implementation constraint: `web/src/lib/backend-readiness/receipt-input-gap-handoff.ts` must compose with `buildReceiptInputContractReadinessReport` / `ReceiptInputContractReadinessReport` as the upstream readiness contract. It may read the intake manifest only to derive row-level handoff fields that the upstream report intentionally summarizes; it must not create a parallel readiness authority.

Expected current status:

- `blocked_receipt_input_gap_handoff`

Invalid status:

- `invalid_receipt_input_gap_handoff`

## Exact Files / Artifacts

Create:

- `web/src/lib/backend-readiness/receipt-input-gap-handoff.ts`
- `web/scripts/backend-readiness/receipt-input-gap-handoff-report.ts`
- `web/src/lib/backend-readiness/__tests__/receipt-input-gap-handoff.test.ts`
- `web/src/lib/backend-readiness/__tests__/receipt-input-gap-handoff-cli.test.ts`
- `web/src/lib/backend-readiness/__tests__/receipt-input-gap-handoff-doc.test.ts`
- `docs/data/mvp-receipt-input-gap-handoff.md`

Update:

- `web/src/lib/backend-readiness/types.ts`
- `web/src/lib/backend-readiness/index.ts`
- `docs/STATUS.md` only if implementation reality changes.

## Report Contract

Top-level fields:

- `artifactKind = "db_independent_receipt_input_gap_handoff"`
- `artifactVersion = "1.0"`
- `status`
- `sourceReports`
- `aggregateReadiness`
- `totals`
- `receiptGaps`
- `surrogateBoundary`
- `sourceResolutionUpdateGate`
- `blockers`
- `invalidReasons`
- `exitPolicy`

Aggregate readiness fields must be literal false:

- `mayAcceptReceiptEvidence`
- `mayUseLocalSurrogatesAsEvidence`
- `mayGenerateManualDemoLines`
- `mayUpdateSourceResolution`
- `mayRunOcr`
- `mayUseForRuntimeMatching`
- `mayUseForEvaluator`
- `mayPromoteLiveProof`
- `mayUseApiOrFrontend`
- `mayUseDatabase`
- `mayUseRailway`

Current expected totals:

- `officialReceiptPlaceholders = 4`
- `missingOfficialReceiptInputs = 4`
- `acceptedOfficialReceiptInputs = 0`
- `shufersalReceiptGaps = 2`
- `ramiLevyReceiptGaps = 2`
- `localSurrogateReceipts = 5`
- `localSurrogatesAcceptedAsEvidence = 0`
- `lineFixtureReceipts = 5`
- `userProvidedManualDemoInputs = 0`
- `ocrBenchmarkEligibleInputs = 0`
- `evaluatorReadyInputs = 0`
- `liveProofReadyInputs = 0`

Each `receiptGaps[]` row must include:

- `receiptRef`
- `chainKey`
- `storeRef`
- `currentInputKind = "missing"`
- `currentCollectionStatus = "not_collected"`
- `acceptedFutureInputKinds = ["real_redacted_receipt", "manual_demo_lines"]`
- `requiredLinesMin = 12`
- `requiredLinesMax = 20`
- `canonicalOverlapMin = 8`
- `requiredNearMissPressure`
- `redactionRequired = true`
- `manualDemoMustBeUserProvided = true`
- `ocrBenchmarkEligible = false`
- `matchingDemoEligible = false`
- `readyForEvaluator = false`
- `readyForLiveProof = false`
- `nextRequiredEvidence[]`
- `blockers[]`

## Fail-Closed Semantics

The report is invalid if:

- the upstream receipt-input contract report is invalid,
- there are not exactly four official receipt refs,
- any official receipt input is present/accepted/eligible,
- any local surrogate or derived fixture becomes matching-demo/evaluator/OCR/live-proof evidence,
- source-resolution receipt rows are no longer all missing,
- source-resolution receipt row metadata (`chain_key`, `store_ref`, thresholds, or near-miss pressure) drifts from the official receipt-input manifest,
- source-resolution schema allows accepted receipt rows in this slice,
- manual-demo input appears without user-provided provenance,
- any aggregate readiness flag becomes true,
- expected totals drift unexpectedly.

## Out Of Scope

- Accepting receipt images or manual-demo lines.
- Redacting, storing, parsing, or OCR-processing receipts.
- Provider integration, OCR benchmarking, source-resolution schema updates, source-resolution evidence updates, gold-set promotion, alias activation, runtime matching, DB writes/imports, API/frontend changes, Railway/Postgres changes, or package/dependency changes.

## Acceptance Criteria

- CLI emits deterministic blocked-valid JSON with exit code 0 for current artifacts.
- The report has exactly four receipt gap rows and all are missing.
- Local surrogates are explicitly summarized as quarantined/non-evidence.
- Manual-demo lines remain blocked unless user-provided in a future data-bearing slice.
- All aggregate readiness and per-row readiness flags are false.
- Semantic drift emits invalid JSON with exit code 1.
- Source-resolution schema promotion, including allowing accepted `input_kind` values or `receipt_line_refs.maxItems > 0`, emits invalid JSON with exit code 1.
- The exported split-input builder fails closed if the manifest contains promotion/readiness drift even when the supplied contract report is still blocked-valid.
- Source-resolution receipt-row metadata drift against the manifest emits invalid JSON with exit code 1.
- `docs/data/mvp-receipt-input-gap-handoff.md` is explicitly derived/non-authoritative, names the CLI/report as the machine source of truth, and its status/totals are checked against the report or generated from the same report builder.
- Markdown row freshness anchors for receipt refs and near-miss requirements are checked against the JSON report.
- A docs consistency/static test proves the Markdown does not introduce accepted receipt evidence, manual-demo line data, OCR readiness, source-resolution updates, DB/import/API/frontend/Railway/runtime readiness, or local surrogate promotion beyond the JSON report.
- Tests prove no DB/OCR/API/frontend/network/import/Railway/runtime-matching surfaces are introduced.

## Handoff

Use Ralph for implementation. Verify with targeted receipt-gap tests, CLI smoke, full `pnpm --dir web test`, typecheck, lint, and diff checks. Then run code review, GitHub review-comment check, fix actionable findings, commit, and push.
