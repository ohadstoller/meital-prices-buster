# Backend Barcode Blocker Resolution Artifact Context

## Task Statement

Create the next backend MVP static slice for barcode blocker resolution: a DB-independent artifact/report that summarizes the 8 barcode-positive gold-set cases, their source-resolution replacement evidence, and the exact blockers that prevent alias activation, evaluator promotion, or live proof.

## Desired Outcome

The repository should expose a deterministic, machine-checkable barcode blocker handoff showing:

- 8 barcode-positive proof cases are present.
- 6 proof-only placeholders have non-live source item-code replacements from accepted/partial evidence.
- 2 proof-only placeholders remain unresolved (`GC-B04`, `GC-B06`).
- All 8 cases remain blocked from live proof, runtime matching, alias activation, DB import, OCR/API/frontend/deployment changes, and evaluator promotion.

## Known Facts / Evidence

- `docs/data/mvp-source-resolution-evidence.md` records the current barcode replacement summary.
- `docs/data/mvp-source-resolution-evidence.json` contains machine-readable `barcode_replacements` and gold-set case blocker refs.
- `docs/data/mvp-gold-set.json` contains 8 `barcode_positive` cases, each still draft/review-required and not evaluator/live-proof ready.
- `docs/data/mvp-canonical-seed-fixture.json` contains inactive barcode alias candidates only; alias activation ready count is zero.
- The Task 2 evaluator-ready gate contract remains blocked and depends on barcode placeholders being resolved or scoped.

## Constraints

- Keep this DB-independent, read-only, and deterministic.
- Do not edit `mvp-gold-set.json` readiness flags or activate aliases.
- Do not implement imports, runtime matching, OCR, API/frontend, Railway/deployment changes, source downloads, or DB writes.
- Prefer false negatives over false matches; unresolved or partial barcode evidence must remain blocked.
- Leave unrelated dirty docs/DB/Railway changes untouched.

## Unknowns / Open Questions

- Whether `GC-B04` rice variant ambiguity should be scoped out or resolved by new accepted source evidence.
- Whether `GC-B06` tuna quantity/drained-weight conflict should be scoped out or resolved by new accepted source evidence.
- Whether partial one-chain resolutions are sufficient for future evaluator-only use; current slice must keep them non-live and blocked.

## Likely Codebase Touchpoints

- `docs/data/`
- `web/src/lib/product-identity/**`
- `web/scripts/product-identity/**`
- `docs/STATUS.md`
