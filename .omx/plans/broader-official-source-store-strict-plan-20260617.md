# Broader Official Source/Store Strict Plan - 2026-06-17

## Goal

Turn broader Shufersal + Rami Levy official/public price files into read-only source evidence for receipt-overlap products, without manually inventing products or promoting runtime matching.

## Scope

- Inspect receipt-visible global source codes from the existing OCR overlap coverage artifact.
- Cross-reference those codes against a bounded sample of official/public `PriceFull` files for Shufersal and Rami Levy beyond the two locked proof stores.
- Classify candidates as already seeded, one-chain-only, broader source-identity-only, non-product/private-code blocked, or strict import-review candidates.
- Preserve the selected proof-store live comparison boundary.
- Run controlled import/evaluator/live-smoke only if the broader report produces strict import candidates with selected proof-store price evidence.

## Safety Rules

- No manual product/code entry into DB fixtures.
- No DB writes from broader-source evidence alone.
- No store-price import unless selected proof-store price proof exists.
- No alias activation, fuzzy matching, OCR benchmark acceptance, or live-proof promotion.
- Official broader rows may inform review packets only; selected proof-store prices remain required for live comparison.

## Verification

- New/updated CLI reports must emit parseable JSON with fail-closed capability flags.
- Tests must cover source-identity-only candidates, non-product/private-code blockers, and optional strict-candidate classification.
- Generated docs/status must state whether controlled import/evaluator/live smoke ran or was skipped.
- If no strict candidates appear, DB import/evaluator/live-smoke promotion is intentionally not run.
