# Selected-Store Price Refresh Materialization

Date: 2026-06-19

## Result

The selected-store staging drift report now emits full read-only review queues when rerun:

- `reviewQueues.sourceExpansionCandidates`
- `reviewQueues.storePriceRefreshRows`
- `reviewQueues.staleCurrentPriceRows`

The selected-store review-queue report now prefers these full queues and only falls back to sampled drift rows for older artifacts.

## Current DB Artifact State

The checked-in DB-derived drift artifact remains the prior snapshot output because this shell does not have `DATABASE_URL` or `TEST_DATABASE_URL`.

That means the current checked-in review queue still correctly marks store-price refresh row details as blocked until DB-mode materialization is run.

## Safety

This slice adds reporting support only. It does not import rows, refresh prices, write canonical/source truth, activate aliases, enable fuzzy matching, run the evaluator, or promote live proof.

## Next Task

When Railway DB env is available, rerun:

```bash
pnpm --silent --dir web db:report:selected-store-staging-drift -- --snapshot-id 23 > ../docs/data/selected-store-staging-drift-report-2026-06-19.json
pnpm --silent --dir web db:report:selected-store-review-queues > ../docs/data/selected-store-review-queues-2026-06-19.json
```

Then review the materialized `storePriceRefreshRows` before any controlled price refresh write.
