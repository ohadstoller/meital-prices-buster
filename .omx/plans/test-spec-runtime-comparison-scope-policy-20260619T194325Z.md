# Test Spec: Runtime Comparison Scope Policy

## Unit Tests

- Runtime matcher returns `comparisonScope.mode="approved_evidence_store_set"` when priced catalog rows are available.
- Runtime matcher reports `storeCount` and `chainCount` from distinct priced rows.
- Runtime matcher sets `includesBroaderProofStores=true` when a store name or ref indicates a broader proof store.
- Runtime matcher keeps `fuzzyMatchingEnabled=false` and `runtimeCandidateMatchingEnabled=false` unless their existing explicit flags are enabled.

## API Contract Tests

- `/api/scan` exposes `capabilityFlags.comparisonScope`.
- Existing tests using `toMatchObject` remain compatible.

## Smoke Script

- `smoke:live` summary includes `scan.capabilityFlags.comparisonScope`.
- Existing smoke pass/fail semantics remain unchanged.

## Docs

- `docs/STATUS.md` and the local smoke doc explain that current comparison evidence comes from the approved evidence store set.
- No doc should claim arbitrary Hebrew receipt or full-market support from this change.
