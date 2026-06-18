# Matcher Positive-Savings Fix - 2026-06-18

## Decision

The runtime live-price comparison path must return customer-facing matched products only when the selected verified store price is strictly cheaper than the receipt line price.

Exact-code rows that resolve to a seeded source product but do not produce a cheaper verified price are kept in `unmatchedProducts` with reason `matched_source_not_cheaper`.

## Evidence

- Code commit: `7691e87`
- Targeted runtime/API tests passed before this status update.
- Full `pnpm --dir web test -- --pool=forks --maxWorkers=1` passed before this status update.
- `pnpm --dir web exec tsc --noEmit` passed before this status update.
- `pnpm --dir web lint` passed before this status update with the existing generated `mockServiceWorker.js` warning only.
- Local mocks-off API/share smoke on the Rami Levy receipt fixture returned `1` cheaper finding and `7` unmatched or filtered rows after the fix.
- Local browser upload -> chat -> share smoke passed with the same `1` cheaper finding and `7` unmatched or filtered rows. Evidence is captured in [`local-api-browser-e2e-smoke-2026-06-18.json`](./local-api-browser-e2e-smoke-2026-06-18.json).

## Scope

This fixes customer-facing comparison evidence only. It does not expand the catalog, activate aliases, enable fuzzy matching, accept broad arbitrary receipt OCR, import new source rows, or promote live proof beyond the controlled exact-code MVP path.
