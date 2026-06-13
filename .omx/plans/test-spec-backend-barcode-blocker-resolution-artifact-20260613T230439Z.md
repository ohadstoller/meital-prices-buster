# Test Spec: Backend Barcode Blocker Resolution Artifact

## Unit Tests

### Current Blocked Contract

- Build the report from current artifacts.
- Assert:
  - status `blocked_barcode_blocker_resolution`
  - 8 total barcode cases
  - 3 fully resolved non-live cases
  - 3 partial non-live cases
  - 2 unresolved cases
  - 0 live-proof, alias-activation, runtime-match, evaluator-promotion, DB/import/OCR/API/frontend/Railway permissions
  - exit policy code 0 with no failure reasons

### Per-Case Evidence

- Assert:
  - `GC-B01`, `GC-B03`, and `GC-B08` are `resolved_from_accepted_source_evidence_non_live`
  - `GC-B02`, `GC-B05`, and `GC-B07` are `partially_resolved_one_chain_non_live`
  - `GC-B04` is `unresolved_variant_ambiguity_keep_placeholder`
  - `GC-B06` is `unresolved_no_accepted_row_keep_placeholder`
  - every case keeps activation/evaluator/live-proof permissions false

### Cross-Artifact Coherence

- Assert source-resolution barcode replacements and gold-set barcode-positive cases contain the same 8 case IDs.
- Assert duplicate or missing barcode case IDs invalidate the report.
- Assert mismatched canonical key or placeholder source item code invalidates the report.
- Assert source-resolution `live_proof_allowed=true` or gold-set `ready_for_evaluator=true` invalidates the report.

### CLI

- Default CLI emits deterministic blocked-valid JSON with exit zero.
- Override flags support source-resolution, gold-set, fixture, and mapping-contract paths.
- Bad flags, missing files, and malformed JSON fail with stderr-only exit one.
- Semantic invalid input emits invalid JSON with exit one.

### Static Boundary

- Assert new source/CLI text does not import or call DB, OCR providers, API/frontend modules, network clients, matcher execution, Railway/deployment config, or package/dependency surfaces.

## Verification Commands

- `pnpm --dir web exec vitest run src/lib/product-identity/__tests__/barcode-blocker-resolution.test.ts src/lib/product-identity/__tests__/barcode-blocker-resolution-cli.test.ts`
- `pnpm --dir web exec tsx scripts/product-identity/barcode-blocker-resolution-report.ts`
- `pnpm --dir web test`
- `pnpm --dir web exec tsc --noEmit`
- `pnpm --dir web lint`
- `git diff --check`

## Acceptance Gate

The slice is complete only when the current report is blocked-valid, the unresolved barcode placeholders remain explicit, no runtime/evaluator/live-proof/alias permission can be inferred, and fail-closed drift tests pass.
