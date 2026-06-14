# Test Spec: Backend Gold-Set Decision Intake Artifact

## Targeted Tests

Add or update Vitest coverage under `web/src/lib/backend-readiness/__tests__/`.

### Unit Report Tests

Verify the report builder:

- emits `artifactKind = db_independent_gold_set_decision_intake_artifact`
- emits `status = blocked_gold_set_decision_intake_artifact`
- reports 52 cases
- reports queue totals 13/22/3/12/2/0
- reports 52 missing human gold-label decisions
- reports 52 missing source-review decisions
- reports 0 recorded or accepted decisions
- reports 0 promotion-allowed rows
- keeps every aggregate readiness flag false
- creates representative rows for `GC-P01`, `GC-P03`, `GC-B01`, `GC-N01`, and `GC-A01`
- copies allowed/disallowed outcomes from the review-decision contract
- keeps every row's human/source decision state `missing`
- keeps every row's approval/promotion flags false
- exits blocked-valid with no invalid reasons

### Fail-Closed Tests

Verify invalid output when:

- upstream review-decision contract status or exit policy is invalid,
- upstream recorded-decision/promotion totals are nonzero,
- a current decision record is provided,
- a row or capability flag is promoted,
- queue/case totals drift.

### CLI Tests

Verify the CLI:

- emits deterministic blocked-valid JSON with exit 0,
- supports exact artifact override flags inherited from the upstream report builder,
- is independent of `DATABASE_URL` / `TEST_DATABASE_URL`,
- emits semantic invalid JSON with exit 1 for promoted upstream readiness,
- emits stderr-only exit 1 for unknown flags, missing flag values, missing files, or malformed JSON.

### Documentation Test

Verify `docs/data/mvp-gold-set-decision-intake-artifact.md`:

- points to the CLI as the machine source of truth,
- matches current report totals,
- states all current decisions are missing,
- states no real human/source decisions are recorded,
- does not claim review completion, evaluator readiness, runtime readiness, DB/import readiness, OCR readiness, API/frontend readiness, Railway readiness, alias activation, or live proof.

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
pnpm --dir web exec vitest run src/lib/backend-readiness/__tests__/gold-set-decision-intake-artifact.test.ts src/lib/backend-readiness/__tests__/gold-set-decision-intake-artifact-cli.test.ts src/lib/backend-readiness/__tests__/gold-set-decision-intake-artifact-doc.test.ts
pnpm --dir web exec tsx scripts/backend-readiness/gold-set-decision-intake-artifact-report.ts --format=json
pnpm --dir web test
pnpm --dir web exec tsc --noEmit
pnpm --dir web lint
```

## Expected Current State

All current decision intake rows remain missing and blocked-valid. This slice must not unblock evaluator execution.
