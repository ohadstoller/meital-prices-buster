# Live Located-Not-Cheaper Guard Deploy - 2026-06-21

Status: `code_deployed_db_import_blocked`

## Summary

The source-backed located-not-cheaper runtime guard was deployed to Railway web deployment `5280d47c-4b73-4eaf-b9cc-9980fffb6565`.

This deploy ships the code path that prevents rows marked `customer_facing_cheaper_eligible=false` from producing customer-facing cheaper cards. It does not yet apply the new located-only source row to Railway Postgres.

## Evidence

- Live smoke artifact: [`live-located-not-cheaper-guard-deploy-smoke-2026-06-21.json`](./live-located-not-cheaper-guard-deploy-smoke-2026-06-21.json)
- `/api/version` returned Railway deployment id `5280d47c-4b73-4eaf-b9cc-9980fffb6565`.
- Live OCR/API/browser smoke succeeded:
  - OCR attempted: `true`
  - scan products: `3`
  - scan unmatched: `4`
  - unmatched reasons: `2` `no_seed_source_match`, `2` `matched_source_not_cheaper`
  - share status: `200`
  - browser final path: `/share`

## Production DB Import Blocker

The controlled source-backed located-not-cheaper import could not be verified or written against Railway Postgres from the local machine because Railway `DATABASE_URL` resolves to the private host `postgres.railway.internal`, which is only reachable inside Railway private networking.

`railway ssh` is also blocked for now because the current Railway account has no registered SSH keys. Creating a public database TCP proxy was intentionally not done because it would expose the database network surface.

The production app is therefore code-deployed and live-smoke verified, but the one-row located coverage increase remains local-only until a safe Railway DB execution path is restored.

## Boundaries

This deploy does not:

- apply the located-only source row to Railway Postgres,
- activate aliases,
- enable broad fuzzy/default runtime matching,
- claim arbitrary Hebrew receipt support,
- promote the majority-match gate, or
- change the Railway GitHub source branch.

