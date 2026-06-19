# PRD: Runtime Comparison Scope Policy

## Decision

Keep the current MVP runtime behavior as "approved evidence store set" comparison, not "locked two physical stores only." This matches the product goal of showing a cheaper official price when one exists in the current approved DB evidence. Make that scope explicit in the API contract and smoke evidence so future release gates cannot confuse broader proof-store matches with strict selected-store-only proof.

## Scope

- Add an optional `comparisonScope` object to `ScanResponse.capabilityFlags`.
- Populate it from runtime catalog rows:
  - `mode: "approved_evidence_store_set"`
  - `storeCount`
  - `chainCount`
  - `includesBroaderProofStores`
  - `releaseStatus: "diagnostic_until_live_smoke"`
- Preserve existing matching output and prices.
- Update smoke artifact summary to include comparison scope.
- Add/adjust tests proving scope metadata is present while fuzzy/runtime matching remains disabled.
- Update docs/status with the policy.

## Out Of Scope

- Filtering runtime to only selected stores.
- Adding/importing source rows.
- Activating aliases.
- Enabling fuzzy/runtime candidate matching.
- Railway deploy or live release smoke.
- UI redesign.

## Acceptance Criteria

- Existing exact-code matching behavior is unchanged.
- `/api/scan` returns `capabilityFlags.comparisonScope`.
- Runtime tests cover the broader evidence-store mode.
- The local smoke evidence includes comparison scope.
- Docs state that current MVP proof uses approved evidence stores and that broad arbitrary receipt support remains blocked.

## Risks

- Store counts can drift as DB imports change. The field should be descriptive evidence, not a release gate by itself.
- Frontend copy should avoid implying a complete market search.

## Verification

- Targeted runtime matcher/API/smoke tests.
- Typecheck.
- Lint if TypeScript/React files change.
- Local smoke rerun if the smoke script changes.
