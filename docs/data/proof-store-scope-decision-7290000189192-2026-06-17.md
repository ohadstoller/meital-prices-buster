# Proof-Store Scope Decision - 7290000189192 - 2026-06-17

## Decision

Status: `blocked_keep_current_proof_store_scope`

Keep the current Shufersal + Rami Levy selected proof-store scope. Do not import
`7290000189192`, do not widen proof stores only for this item, and do not
activate aliases from this evidence.

## Evidence

- Receipt row: `ignored_local_receipt_023` / `parsed_row_04`
- Receipt text: `סופר מטלית מטליות`
- Receipt line total: `15.90`
- Code shape: global EAN-13

Selected proof-store evidence is incomplete:

- Shufersal selected proof store found `ניקול מגבת רב שימושית` at `24.90`.
- Rami Levy selected proof store did not contain the source row.

Broader official source samples found the code in both chains, but the observed
identity is not clean enough for import:

- Shufersal broader rows: `ניקול מגבת רב שימושית`, quantity `18`, unit `מטרים`.
- Rami Levy broader rows: `סופר מטלית מטליות ני`, quantity `63`, unit `יחידות`.

## Why It Stays Blocked

The MVP proof requires selected proof-store source rows before live comparison.
This candidate is useful evidence, but selected proof-store coverage is still
one-chain-only and the broader chain rows disagree on package/unit identity.

## Capability Flags

- DB writes: blocked
- Source-row acceptance: blocked
- Store-price import: blocked
- Alias activation: blocked
- Fuzzy matching: blocked
- Proof-store scope widening: blocked
- Evaluator promotion: blocked
- Live comparison: blocked

## Handoff

Keep this row as a source-review candidate. If the MVP needs it, run a strict
proof-store-scope change or find selected proof-store evidence for both chains
before importing or matching it at runtime.
