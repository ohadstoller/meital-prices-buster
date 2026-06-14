# Test Spec: Backend Barcode Scope Successor Artifact

## Targeted Tests

Add Vitest coverage under `web/src/lib/backend-readiness/__tests__/`.

### Unit Report Tests

Verify the report builder:

- emits `artifactKind = db_independent_barcode_scope_successor_decision`
- emits `status = blocked_barcode_scope_successor_decision`
- reports upstream handoff status `blocked_barcode_scope_finalization_handoff`
- reports upstream expected state `blocked_valid_barcode_scope_finalization_handoff`
- reports 8 barcode cases
- reports 3 kept blocked candidates
- reports 3 require-more-evidence cases
- reports 2 excluded-from-MVP-live-proof cases
- reports exact IDs:
  - kept blocked candidates: `GC-B01`, `GC-B03`, `GC-B08`
  - require more evidence: `GC-B02`, `GC-B05`, `GC-B07`
  - excluded from MVP live proof: `GC-B04`, `GC-B06`
- reports 0 gate-clearable, 0 alias/runtime/evaluator/live-proof-ready rows
- keeps every aggregate readiness flag false
- maps representative cases:
  - `GC-B01`: `keep_blocked_candidate_for_future_evaluator_preflight`
  - `GC-B02`: `requires_more_source_evidence_before_scope_decision`
  - `GC-B04`: `excluded_from_mvp_live_proof_until_replaced_or_scoped`
- keeps every case `gateClearAllowed = false`

### Fail-Closed Tests

Verify invalid output when:

- upstream finalization status or exit policy is invalid;
- totals drift;
- disposition bucket IDs drift;
- a capability flag is true;
- a case is marked gate-clearable;
- a scope bucket maps to an unexpected successor disposition;
- an excluded unresolved row gains a resolved source item code.

### CLI Tests

Verify the CLI:

- emits deterministic blocked-valid JSON with exit 0;
- supports source-resolution evidence, gold-set, fixture, and mapping-contract override flags;
- is independent of `DATABASE_URL` / `TEST_DATABASE_URL`;
- emits semantic invalid JSON with exit 1 for promoted barcode evidence;
- emits stderr-only exit 1 for unknown flags, missing values, missing files, or malformed JSON.

### Documentation Test

Verify `docs/data/mvp-barcode-scope-successor-decision.md`:

- points to the CLI as machine source of truth;
- matches current report totals;
- names all exact case IDs by successor disposition;
- states this does not clear barcode gate, activate aliases, run evaluator/matching, seed/import DB, run OCR, call API/frontend, change Railway, or promote live proof.

### Boundary Test

Read the new report builder and CLI source as text and reject forbidden fragments:

- DB/Postgres env or client usage;
- OCR/provider imports;
- API/frontend imports;
- mocks/MSW;
- network fetch/axios;
- scraping/download language;
- matching solver/algorithm implementation;
- Railway commands/config usage.

## Verification Commands

Run after implementation:

```bash
pnpm --dir web exec vitest run src/lib/backend-readiness/__tests__/barcode-scope-successor-decision.test.ts src/lib/backend-readiness/__tests__/barcode-scope-successor-decision-cli.test.ts src/lib/backend-readiness/__tests__/barcode-scope-successor-decision-doc.test.ts
pnpm --dir web exec tsx scripts/backend-readiness/barcode-scope-successor-decision-report.ts --format=json
pnpm --dir web test
pnpm --dir web exec tsc --noEmit --pretty false
pnpm --dir web lint
git diff --check
```

## Expected Current State

The successor artifact remains blocked-valid. It gives later work a conservative policy:

- keep two-store non-live candidates blocked for future evaluator-preflight;
- require more evidence for partial one-chain cases;
- exclude unresolved placeholders from MVP live proof until replacement or explicit scope;
- clear no gate and enable no runtime/live behavior.
