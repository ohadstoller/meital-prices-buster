# PRD: Backend Barcode Scope Finalization Handoff

## Objective

Create a DB-independent barcode scope finalization handoff that converts the existing barcode blocker resolution report into an explicit static scope ledger for evaluator-preflight work.

## Problem

The barcode blocker resolution report records raw replacement state, but later readiness/evaluator preflight needs an explicit question answered: are barcode-positive cases resolved enough, explicitly scoped, or still blocking? Today `GC-B04` and `GC-B06` remain unresolved, and the three partial one-chain replacements still require either second-chain evidence or an explicit scope decision. That status should be machine-readable without changing source evidence or promoting readiness.

## Scope

Implement a new static report under `web/src/lib/backend-readiness/**` that consumes `BarcodeBlockerResolutionReport`.

Expected files:

- `web/src/lib/backend-readiness/barcode-scope-finalization-handoff.ts`
- `web/scripts/backend-readiness/barcode-scope-finalization-handoff-report.ts`
- type additions in `web/src/lib/backend-readiness/types.ts`
- barrel export additions in `web/src/lib/backend-readiness/index.ts`
- tests under `web/src/lib/backend-readiness/__tests__/**`
- docs in `docs/data/mvp-barcode-scope-finalization-handoff.md`
- task/status notes in `docs/STATUS.md` only if implementation reality changes

## Contract

The report must include:

- `artifactKind = db_independent_barcode_scope_finalization_handoff`
- `artifactVersion = 1.0`
- `status = blocked_barcode_scope_finalization_handoff` when valid and still blocked
- source report status and expected state from barcode blocker resolution
- aggregate readiness flags, all literal false:
  - `mayClearBarcodeGate`
  - `mayPromoteEvaluatorReady`
  - `mayActivateAliases`
  - `mayRunRuntimeMatcher`
  - `mayUseDatabase`
  - `mayRunImport`
  - `mayRunOcr`
  - `mayUseApiOrFrontend`
  - `mayUseRailway`
  - `mayPromoteLiveProof`
- totals:
  - 8 barcode cases
  - 3 two-store non-live candidates
  - 3 partial one-chain cases
  - 2 unresolved cases
  - 0 scoped-out cases
  - 0 gate-clearable cases
  - 0 alias/runtime/evaluator/live-proof-ready rows
- case rows with:
  - `caseId`
  - `canonicalKey`
  - `placeholderSourceItemCode`
  - `resolvedSourceItemCode`
  - `replacementStatus`
  - `scopeBucket`
  - `finalScopeDecisionState`
  - `evaluatorPreflightAction`
  - `gateClearAllowed = false`
  - all downstream capability flags false
  - next required evidence copied/normalized from the blocker report

## Scope Buckets

- `two_store_non_live_candidate` for accepted two-store non-live replacements (`GC-B01`, `GC-B03`, `GC-B08`). These still require human/source decisions, inactive alias import, receipt overlap, false-positive evaluator gate, and live proof after import.
- `partial_one_chain_needs_scope_decision` for partial one-chain replacements (`GC-B02`, `GC-B05`, `GC-B07`). These require second-chain evidence or explicit scope decision before evaluator preflight can clear the barcode gate.
- `unresolved_placeholder_scope_blocked` for unresolved placeholders (`GC-B04`, `GC-B06`). These remain blocked and must stay out of live proof until selected variant/source row evidence or explicit out-of-live-proof scope exists.

## Fail-Closed Rules

The handoff must become invalid if:

- upstream barcode blocker resolution status or exit policy is invalid,
- barcode case total is not 8,
- two-store/partial/unresolved totals drift from 3/3/2,
- any live-proof, alias, runtime, evaluator, DB/import/OCR/API/frontend/Railway capability flag is true,
- any case is marked gate-clearable,
- unresolved cases are not exactly `GC-B04` and `GC-B06`,
- a resolved case is missing a resolved source item code,
- an unresolved case has a resolved source item code,
- scope bucket mapping no longer matches replacement status.

## Acceptance Criteria

- CLI emits deterministic blocked-valid JSON with exit 0 for the current state.
- Current report has 8 cases and unresolved cases exactly `GC-B04` / `GC-B06`.
- No alias/runtime/evaluator/live-proof/DB/import/OCR/API/frontend/Railway readiness is promoted.
- Docs state this is a scope handoff only, not barcode evidence replacement or approval.
- Tests cover current state, per-case buckets, invalid upstream drift, promoted flags, incorrect unresolved IDs, scope bucket mismatch, CLI behavior, docs, and boundary exclusions.

## Out Of Scope

- Editing barcode evidence artifacts.
- Resolving `GC-B04` or `GC-B06`.
- Activating aliases.
- Running evaluator or matching.
- DB/import/SQL/migrations.
- OCR or receipt parsing.
- API/frontend/browser changes.
- Railway/Postgres/deployment changes.
- Package/dependency changes.
