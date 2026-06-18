# Selected-Store Gap Policy Decision - 2026-06-19

Source evidence: [`receipt-overlap-gap-source-review-2026-06-18.json`](./receipt-overlap-gap-source-review-2026-06-18.json)

## Decision

For the current selected-store MVP proof, keep one-selected-store-only receipt-overlap gaps blocked.

Do not widen proof stores inside the current live-proof lane. A wider proof-store strategy is a separate strict planning and implementation lane.

## Current Gap Rows

| Receipt code | Evidence present | Missing selected store | Decision |
| --- | --- | --- | --- |
| `8410376037883` | Rami Levy `055` | Shufersal `179` | keep blocked |
| `7290000189192` | Shufersal `179` | Rami Levy `055` | keep blocked |
| `7290016272796` | Rami Levy `055` | Shufersal `179` | keep blocked |

## Why

The selected-store MVP compares products between the locked Shufersal and Rami Levy stores. A row that exists in only one selected store can be useful source evidence, but it cannot prove a two-store comparison, cannot create a safe canonical/source expansion for this proof lane, and cannot justify active alias promotion.

## Future Widening Strategy

A later strict lane may widen proof stores, but it must explicitly define:

- the new store set,
- official source files and freshness requirements,
- how comparison stores are selected,
- whether one-chain rows can become catalog-only evidence,
- evaluator assertions for false positives and wrong canonical matches,
- local/live OCR browser smoke before live-proof claims.

## Capability Flags

All remain false for the current selected-store proof lane:

- canonical writes
- source-product writes
- store-price writes
- alias activation
- fuzzy matching
- OCR E2E promotion rerun
- broad live-proof promotion

