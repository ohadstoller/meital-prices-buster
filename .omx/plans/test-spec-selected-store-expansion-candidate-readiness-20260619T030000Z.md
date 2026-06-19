# Test Spec: Selected-Store Expansion Candidate Readiness

## Targeted Verification

- `node --check web/scripts/db/report-selected-store-staging-drift.mjs`
- Fixture-mode CLI test proving two-store missing global-code candidates are counted and sampled.
- Railway/Postgres read-only run:

```bash
pnpm --silent --dir web db:report:selected-store-staging-drift -- --snapshot-id 23
```

## Regression Checks

- Unsupported private/invalid codes do not become expansion candidates.
- One-store missing rows remain review-only and do not count as two-store candidates.
- Identity disagreements are surfaced as risks, not as activation/import approval.
- All write/activation/fuzzy/live capability flags remain false.
