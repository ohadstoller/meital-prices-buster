# PRD: Selected-Store Stale-Price Policy

## Objective

Record a conservative stale-price retention policy for imported selected-store prices missing from the latest official staging snapshot.

## Scope

- Consume `docs/data/selected-store-review-queues-2026-06-19.json`.
- Produce a policy artifact for stale current-price rows.
- Retain stale DB rows for audit/history.
- Exclude stale rows from runtime/current cheaper evidence through the existing latest-snapshot guard.

## Acceptance Criteria

- All stale-current-price rows receive the same conservative policy decision.
- DB write/delete/retirement permissions remain false.
- Runtime eligibility is false for every stale row.
- Tests cover the policy report and fail-closed flags.

## Exclusions

- No DB deletion/update.
- No schema change for retired prices.
- No store-price refresh import.
- No source/alias/fuzzy/evaluator/live proof promotion.
