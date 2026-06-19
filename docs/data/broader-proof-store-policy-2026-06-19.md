# Broader Proof-Store Policy — 2026-06-19

Machine-readable policy: [`broader-proof-store-policy-2026-06-19.json`](./broader-proof-store-policy-2026-06-19.json)

## Decision

The current live comparison scope is the approved evidence store set, not strict two-selected-store-only proof and not an arbitrary full-market search.

The approved evidence store set currently contains:

| Store ref | Chain | Store code | Role |
| --- | --- | --- | --- |
| `store_shufersal_selected_179` | Shufersal | `179` | selected proof store |
| `store_rami_levy_selected_055` | Rami Levy | `055` | selected proof store |
| `store_rami_levy_broader_001` | Rami Levy | `001` | broader exact-code proof store |
| `store_rami_levy_broader_005` | Rami Levy | `005` | broader exact-code proof store |

## Why Broader Stores Are Allowed Here

The broader proof stores are allowed only for customer-facing exact-code cheaper evidence that is source-bound to official Rami Levy `PriceFull` rows:

| Source code | Store | Source file | Receipt unit | Official unit |
| --- | --- | --- | ---: | ---: |
| `8410376061772` | Rami Levy `005` | `PriceFull7290058140886-005-202606171800.gz` | `20.90` | `17.90` |
| `8410376064353` | Rami Levy `001` | `PriceFull7290058140886-001-202606171215.gz` | `20.00` | `18.90` |

Both rows were imported by the strict broader-store exact-code import slice and verified by live smoke. The runtime still returns only strictly cheaper cards; non-cheaper exact-code rows stay unmatched/filtered.

## Rule For Future Store Inclusion

A future store can participate in customer-facing cheaper evidence only when it has:

- official source file and row reference,
- deterministic source-code identity or a separately accepted evaluator guardrail,
- imported `source_products` and `store_prices` rows,
- a strictly cheaper comparable unit price for a customer-facing card,
- live smoke evidence when used in the deployed flow.

This policy itself writes no DB rows and activates no aliases.

## Gates Still Blocked

- Fuzzy matching remains disabled.
- Runtime candidate matching remains disabled in the live proof.
- Active alias promotion is unchanged.
- Broad arbitrary Hebrew receipt support remains blocked.
- This does not prove a complete market search.

## Evidence

- Import evidence: [`broader-store-exact-code-cheaper-import-2026-06-19.md`](./broader-store-exact-code-cheaper-import-2026-06-19.md)
- Live scope smoke: [`live-broader-evidence-scope-browser-smoke-2026-06-19.md`](./live-broader-evidence-scope-browser-smoke-2026-06-19.md)
