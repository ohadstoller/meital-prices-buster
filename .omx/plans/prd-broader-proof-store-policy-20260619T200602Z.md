# PRD: Broader Proof-Store Policy

## Decision

Promote the term "approved evidence store set" as the current live comparison scope. The set includes the original selected proof stores plus strictly source-backed broader proof stores whose imported rows are tied to official `PriceFull` evidence and pass cheaper-only runtime behavior.

This is a policy documentation slice, not a data-import or matching slice.

## Scope

- Create a dated machine-readable policy artifact under `docs/data/`.
- Create a short markdown evidence summary under `docs/data/`.
- Record:
  - current approved evidence stores,
  - selected-store vs broader-proof-store distinction,
  - required evidence for broader store inclusion,
  - exact imported rows that justified the current broader stores,
  - capability flags that remain blocked.
- Update `docs/STATUS.md` to reference the policy if it changes the active claim boundary.

## Out Of Scope

- DB writes/imports.
- Runtime matcher changes.
- Alias activation.
- Fuzzy/runtime candidate activation.
- Railway auth/source metadata readback.
- UI copy changes.

## Acceptance Criteria

- Artifact lists Rami Levy broader stores `001` and `005` with official row refs and source files.
- Artifact distinguishes selected stores from broader proof stores.
- Artifact states broader stores can support customer-facing exact-code cheaper evidence only when identity is official-code backed and price is strictly cheaper.
- Artifact states this does not prove arbitrary receipt support or broad fuzzy/name matching.
- `docs/STATUS.md` points to the policy.

## Verification

- JSON validates with `jq`.
- Markdown references existing evidence files.
- `git diff --check` passes.
