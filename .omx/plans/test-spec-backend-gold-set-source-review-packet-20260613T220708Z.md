# Test Spec: Backend Gold-Set Source Review Packet

## Test Matrix

### Unit: Packet Projection

- Build from current static triage and assert:
  - status `blocked_gold_set_source_review_packet`
  - 52 total cases
  - queue totals: 13 static evidence reviewable, 22 source evidence missing, 3 barcode live-proof blocked, 12 negative safety, 2 ambiguous manual review, 0 invalid contracts
  - evaluator-ready, live-proof-ready, auto-accept counts remain 0
  - invariants keep runtime evaluation, alias activation, live-proof promotion, auto-accept, mutation, and database usage disabled

### Unit: Review Instructions

- Assert every queue has manual-only allowed outcomes.
- Assert each case receives a review prompt that preserves blockers, expected canonical key, evidence summary, and safety flags.
- Assert static evidence reviewable and barcode-blocked positive cases include exact source refs and row metadata from `StaticSourceOfTruthIndex`, with representative checks for `GC-P01` and `GC-B01`.
- Assert source-evidence-missing cases explicitly report missing canonical/source evidence instead of inventing refs.
- Assert no review item can approve, activate, match, import, or evaluate by itself.

### Unit: Fail Closed

- Mutate an input triage packet to introduce an invalid status, promoted readiness, or promoted safety flag.
- Assert the source-review packet becomes invalid and returns a nonzero exit policy with specific failure reasons.

### CLI

- Run the report CLI with default artifacts and assert deterministic JSON and exit zero.
- Run with exact `--gold-set`, `--fixture`, `--mapping-contract`, and `--format json` flags.
- Assert missing/unsupported args and malformed JSON use stderr-only exit one.
- Assert semantic invalid state emits invalid JSON with exit one.

### Static Boundary

- Search source files and CLI text to assert no DB, OCR provider, API, frontend, mock, network, or matcher surfaces were added.

## Verification Commands

- `pnpm --dir web exec vitest run src/lib/product-identity/__tests__/gold-set-source-review-packet.test.ts src/lib/product-identity/__tests__/gold-set-source-review-packet-report-cli.test.ts`
- `pnpm --dir web exec tsx scripts/product-identity/gold-set-source-review-packet-report.ts`
- `pnpm --dir web test`
- `pnpm --dir web exec tsc --noEmit`
- `pnpm --dir web lint`
- `git diff --check`

## Acceptance Gate

The slice is complete only when the packet, CLI, docs artifact, and tests all agree that the current gold set is still blocked-valid and manual-review-only.
