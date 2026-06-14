# Test Spec: Backend Barcode Scope Finalization Handoff

## Targeted Tests

Add Vitest coverage under `web/src/lib/backend-readiness/__tests__/`.

### Unit Report Tests

Verify the report builder:

- emits `artifactKind = db_independent_barcode_scope_finalization_handoff`
- emits `status = blocked_barcode_scope_finalization_handoff`
- reports source barcode blocker status `blocked_barcode_blocker_resolution`
- reports expected source state `blocked_valid_barcode_blocker_resolution`
- reports 8 barcode cases
- reports 3 two-store non-live candidates
- reports 3 partial one-chain cases
- reports 2 unresolved placeholders
- reports unresolved case IDs exactly `GC-B04`, `GC-B06`
- reports 0 scoped-out, 0 gate-clearable, 0 alias/runtime/evaluator/live-proof-ready rows
- keeps every aggregate readiness flag false
- maps representative cases into expected buckets:
  - `GC-B01`: `two_store_non_live_candidate`
  - `GC-B02`: `partial_one_chain_needs_scope_decision`
  - `GC-B04`: `unresolved_placeholder_scope_blocked`
  - `GC-B06`: `unresolved_placeholder_scope_blocked`
- keeps every case `gateClearAllowed = false`

### Fail-Closed Tests

Verify invalid output when:

- upstream barcode blocker resolution status or exit policy is invalid,
- totals drift,
- unresolved IDs are not exactly `GC-B04`, `GC-B06`,
- a resolved replacement loses its resolved source item code,
- an unresolved replacement gains a resolved source item code,
- a case is manually marked gate-clearable or a capability flag is true.

### CLI Tests

Verify the CLI:

- emits deterministic blocked-valid JSON with exit 0,
- supports source-resolution evidence, gold-set, fixture, and mapping-contract override flags,
- is independent of `DATABASE_URL` / `TEST_DATABASE_URL`,
- emits semantic invalid JSON with exit 1 for promoted barcode evidence,
- emits stderr-only exit 1 for unknown flags, missing values, missing files, or malformed JSON.

### Documentation Test

Verify `docs/data/mvp-barcode-scope-finalization-handoff.md`:

- points to the CLI as machine source of truth,
- matches current report totals,
- names `GC-B04` and `GC-B06` as unresolved,
- states this does not clear barcode gate, activate aliases, run evaluator/matching, seed/import DB, run OCR, call API/frontend, change Railway, or promote live proof.

### Boundary Test

Read the new report builder and CLI source as text and reject forbidden fragments:

- DB/Postgres env or client usage,
- OCR/provider imports,
- API/frontend imports,
- mocks/MSW,
- network fetch/axios,
- scraping/download language,
- matching solver/algorithm implementation,
- Railway commands/config usage.

## Verification Commands

Run after implementation:

```bash
pnpm --dir web exec vitest run src/lib/backend-readiness/__tests__/barcode-scope-finalization-handoff.test.ts src/lib/backend-readiness/__tests__/barcode-scope-finalization-handoff-cli.test.ts src/lib/backend-readiness/__tests__/barcode-scope-finalization-handoff-doc.test.ts
pnpm --dir web exec tsx scripts/backend-readiness/barcode-scope-finalization-handoff-report.ts --format=json
pnpm --dir web test
pnpm --dir web exec tsc --noEmit
pnpm --dir web lint
git diff --check
```

## Expected Current State

The barcode scope handoff remains blocked-valid. It is evidence for evaluator preflight blockers only and does not clear the barcode gate.
