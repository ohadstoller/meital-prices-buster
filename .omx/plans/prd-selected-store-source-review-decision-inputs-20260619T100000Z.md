# PRD: Selected-Store Source-Review Decision Inputs

Date: 2026-06-19
Lane: Standard tooling

## Goal

Create a machine-readable pending decision-input artifact for the 14 selected-store source-review packets from snapshot `23`.

The artifact gives a future reviewer a stable place to record decisions without treating the packet itself as approval evidence.

## Scope

- Add a read-only CLI that consumes `docs/data/selected-store-source-review-packet-2026-06-19.json`.
- Emit one pending decision row per packet.
- Preserve reviewer options from the source-review packet.
- Require all rows to stay import-blocked until a future controlled import/evaluator slice consumes approved decisions.
- Add JSON and markdown evidence under `docs/data/`.
- Update `docs/STATUS.md` to mention that decision intake is scaffolded but decisions remain pending.

## Non-Goals

- Do not choose source-review decisions.
- Do not import canonical products, source products, aliases, or store prices.
- Do not activate aliases.
- Do not enable fuzzy matching.
- Do not run evaluator promotion.
- Do not promote OCR/live proof.
- Do not require Railway/Postgres access.

## Acceptance Criteria

- The CLI exits 0 against the current packet and emits 14 pending rows.
- Approved/rejected/import-eligible counts remain 0.
- Capability flags remain false.
- Tests prove pending rows are generated and import remains blocked.
