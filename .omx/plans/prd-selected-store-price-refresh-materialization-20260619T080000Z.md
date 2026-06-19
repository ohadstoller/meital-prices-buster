# PRD: Selected-Store Price Refresh Materialization

## Objective

Make selected-store price-refresh review rows materializable from the staging drift report, instead of leaving only aggregate reason counts.

## Scope

- Add full read-only review queues to `report-selected-store-staging-drift.mjs`.
- Include full source-expansion candidates, store-price refresh rows, and stale current-price rows in the drift report.
- Update `report-selected-store-review-queues.mjs` to prefer full review queues when available, falling back to legacy samples.

## Acceptance Criteria

- Store-price refresh rows appear in `reviewQueues.storePriceRefreshRows`.
- Stale current-price rows appear in `reviewQueues.staleCurrentPriceRows`.
- Review queue status distinguishes full-report materialization from sample fallback.
- Capability flags remain false and no DB writes are added.

## Exclusions

- No DB import/write/refresh execution.
- No source-review decisions.
- No alias activation.
- No evaluator or OCR/browser smoke promotion.
