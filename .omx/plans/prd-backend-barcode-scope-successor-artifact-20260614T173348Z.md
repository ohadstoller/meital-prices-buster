# PRD: Backend Barcode Scope Successor Artifact

## Objective

Create a DB-independent barcode scope successor artifact that consumes the existing barcode scope finalization handoff and makes the next conservative MVP live-proof disposition explicit for unresolved and partial barcode cases.

## Problem

The current barcode scope finalization handoff correctly keeps all 8 barcode-positive cases blocked, but it still leaves the next product decision implicit:

- two-store non-live candidates can remain blocked candidates for a later evaluator-preflight path;
- partial one-chain cases require more source evidence or a future human scope decision;
- unresolved placeholders should be excluded from MVP live proof until replaced or explicitly scoped.

That decision needs a machine-readable artifact so later seed/import/evaluator work cannot accidentally treat unresolved or partial barcode cases as live-proof-ready.

## Decision

Add a new successor report named `db_independent_barcode_scope_successor_decision`.

Current dispositions:

- `GC-B01`, `GC-B03`, `GC-B08`: keep as blocked candidates for future evaluator-preflight review.
- `GC-B02`, `GC-B05`, `GC-B07`: require more source evidence or a future explicit human scope decision.
- `GC-B04`, `GC-B06`: exclude from MVP live proof until replaced or explicitly scoped.

This successor artifact does not clear the barcode gate. It records scope policy only.

## Files / Modules

Implement or update:

- `web/src/lib/backend-readiness/barcode-scope-successor-decision.ts`
- `web/scripts/backend-readiness/barcode-scope-successor-decision-report.ts`
- `web/src/lib/backend-readiness/types.ts`
- `web/src/lib/backend-readiness/index.ts`
- `web/src/lib/backend-readiness/__tests__/barcode-scope-successor-decision.test.ts`
- `web/src/lib/backend-readiness/__tests__/barcode-scope-successor-decision-cli.test.ts`
- `web/src/lib/backend-readiness/__tests__/barcode-scope-successor-decision-doc.test.ts`
- `docs/data/mvp-barcode-scope-successor-decision.md`
- `docs/STATUS.md` only for the implementation-reality/status note

## Report Contract

The report must include:

- `artifactKind = db_independent_barcode_scope_successor_decision`
- `artifactVersion = 1.0`
- `status = blocked_barcode_scope_successor_decision` when current evidence is valid and blocked
- upstream finalization handoff status, expected state, exit code, and failure count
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
  - 3 kept blocked candidates
  - 3 cases requiring more evidence
  - 2 cases excluded from MVP live proof
  - 0 gate-clearable cases
  - 0 alias/runtime/evaluator/live-proof-ready rows
- case rows with:
  - `caseId`
  - `canonicalKey`
  - `placeholderSourceItemCode`
  - `resolvedSourceItemCode`
  - `replacementStatus`
  - `scopeBucket`
  - `successorDisposition`
  - `liveProofScope`
  - `requiredNextAction`
  - `gateClearAllowed = false`
  - all downstream capability flags false
  - blockers and next required evidence

## Disposition Rules

- `two_store_non_live_candidate` maps to `keep_blocked_candidate_for_future_evaluator_preflight`.
  - These rows are not excluded, but they are still blocked by human/source review, accepted receipt input, import policy, false-positive target, inactive alias import, and live proof after import.
- `partial_one_chain_needs_scope_decision` maps to `requires_more_source_evidence_before_scope_decision`.
  - These rows stay out of MVP live proof until second-chain evidence exists or a future human scope decision explicitly excludes/handles them.
- `unresolved_placeholder_scope_blocked` maps to `excluded_from_mvp_live_proof_until_replaced_or_scoped`.
  - These rows are excluded from MVP live proof for now, but that exclusion alone does not clear the barcode readiness gate.

## Fail-Closed Rules

The successor report must become invalid if:

- upstream finalization status or exit policy is invalid;
- barcode case count is not 8;
- disposition totals drift from 3 kept blocked / 3 more evidence / 2 excluded;
- kept-blocked IDs are not exactly `GC-B01`, `GC-B03`, `GC-B08`;
- more-evidence IDs are not exactly `GC-B02`, `GC-B05`, `GC-B07`;
- excluded IDs are not exactly `GC-B04`, `GC-B06`;
- any aggregate or row capability flag is true;
- any case is marked gate-clearable, evaluator-ready, runtime-ready, alias-ready, or live-proof-ready;
- a scope bucket maps to an unexpected successor disposition;
- unresolved/excluded cases carry a resolved source item code.

## Acceptance Criteria

- CLI emits deterministic blocked-valid JSON with exit 0 for current repo artifacts.
- Current report has 8 cases, 3 kept blocked candidates, 3 require-more-evidence cases, and 2 excluded-from-live-proof cases.
- Current report names all expected case IDs in their exact disposition buckets.
- No alias/runtime/evaluator/live-proof/DB/import/OCR/API/frontend/Railway readiness is promoted.
- Docs state this is a successor scope decision only and not barcode evidence replacement, gate clearance, import readiness, evaluator readiness, or live proof.
- Tests cover current state, representative cases, invalid upstream drift, exact ID drift, promoted capability flags, CLI behavior, docs, and forbidden boundary fragments.

## Out Of Scope

- Editing barcode/source evidence artifacts.
- Resolving `GC-B04` or `GC-B06`.
- Deciding final human scope approval.
- Activating aliases.
- Running evaluator, Hungarian/string matching, or runtime matching.
- DB writes/imports/SQL/migrations.
- OCR/provider work or receipt parsing.
- API/frontend/browser changes.
- Railway/Postgres/deployment changes.
- Package/dependency changes.

## ADR

Decision: add a successor artifact over the existing finalization handoff rather than editing the handoff in place.

Drivers: preserve audit history, make live-proof exclusion explicit, avoid accidental gate clearing, and keep DB/runtime work blocked until evidence is ready.

Alternatives considered:

- Edit the finalization handoff directly: rejected because it mixes raw scope buckets with successor policy and makes later drift harder to audit.
- Treat unresolved cases as scoped and clear the barcode gate: rejected because partial/unresolved rows still lack enough evidence and review to prove safe live-proof behavior.
- Exclude all barcode-positive cases from MVP live proof: rejected because three two-store non-live candidates may be useful future evaluator-preflight candidates once other gates are satisfied.

Consequences: later readiness aggregation can consume this report explicitly, but no downstream gate moves in this slice.

Follow-ups: a later aggregation slice may add this successor report to static readiness; a later human/source review slice may record real scope decisions; import/evaluator work must still prove zero false positives before live proof.
