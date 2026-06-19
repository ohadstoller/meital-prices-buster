# PRD: Selected-Store Source-Review Human Worksheet

Date: 2026-06-19
Lane: Standard tooling

## Goal

Render the 14 pending selected-store source-review decision rows into a human-readable worksheet with simple A/B/C choices.

The worksheet should let Ohad or another reviewer work outside JSON while preserving the machine-readable decision-input artifact as the future source for recorded choices.

## Scope

- Add a read-only CLI that consumes `docs/data/selected-store-source-review-decision-inputs-2026-06-19.json`.
- Emit markdown with one section per candidate.
- Show source rows, identity risks, and three concise choices:
  - A: approve same product after metadata normalization
  - B: reject as different product/package
  - C: keep pending / need external evidence
- Add generated markdown evidence under `docs/data/`.
- Update `docs/STATUS.md` to record that the worksheet exists, while decisions remain pending.

## Non-Goals

- Do not select review choices.
- Do not write back JSON decisions.
- Do not approve imports.
- Do not write DB rows.
- Do not activate aliases or fuzzy matching.
- Do not run evaluator/live proof.

## Acceptance Criteria

- The CLI exits 0 for the current decision-input artifact.
- The generated worksheet includes all 14 candidates.
- Tests prove the A/B/C choices are rendered and capability is still decision-only.
