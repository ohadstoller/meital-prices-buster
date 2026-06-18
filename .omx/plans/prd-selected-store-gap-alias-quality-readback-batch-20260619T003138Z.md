# PRD: Selected-Store Gap, Alias Quality, And Deploy Readback Batch

Date: 2026-06-19

## Goal

Complete the next conservative selected-store MVP batch without widening runtime matching or polluting canonical truth:

1. record Railway deploy/readback reality after the `main` source switch,
2. decide the selected-store gap policy for one-store-only receipt-overlap rows,
3. improve alias candidate quality evidence around package, quantity, brand, and name disagreements,
4. rerun the source-reviewed alias approval cycle only for candidates with actual selected-store evidence,
5. rerun OCR E2E only if new safe coverage activates.

## Lane

Use one strict batch lane. Railway readback is Standard/Infra inside the batch, but source/canonical/alias decisions are strict because they can affect truth expansion and false-positive risk.

## Scope

- Add evidence artifacts under `docs/data/`.
- Add one additive source-backed alias candidate report improvement so review packets expose disagreement classes.
- Regenerate candidate/gate evidence from the existing selected-store staging report.
- Update `docs/STATUS.md` to reflect the current deploy/readback and remaining blockers.

## Non-Goals

- No canonical product writes.
- No source product writes.
- No store price writes.
- No new active aliases unless the existing gate proves them safe.
- No runtime fuzzy matching.
- No broad arbitrary Hebrew receipt claim.
- No destructive DB reset.
- No unrelated architecture doc cleanup.

## Acceptance

- Railway CLI auth status is checked and recorded honestly.
- Public deployed health/smoke evidence is recorded for the current `main` source state when CLI metadata readback is unavailable.
- One-store-only receipt-overlap gaps stay blocked for the selected-store MVP unless a later strict plan widens proof stores.
- Alias candidate reports include structured disagreement-risk evidence and counts.
- Alias promotion gate either approves only already-reviewed aliases or remains blocked; no ambiguous or unreviewed aliases are activated.
- OCR E2E release-gate smoke is skipped as a promotion when no new safe coverage activates, with that decision documented.

