# Canonical Identity Runtime Diagnostic Lookup

Machine-readable evidence:
[`canonical-identity-runtime-diagnostic-lookup-2026-06-21.json`](./canonical-identity-runtime-diagnostic-lookup-2026-06-21.json)

## Summary

The runtime matcher can now expose evaluator-passed canonical identity-index rows
as diagnostic-only located evidence behind two explicit server flags:

- `CANONICAL_IDENTITY_DIAGNOSTIC_LOOKUP_ENABLED=true`
- `CANONICAL_IDENTITY_DIAGNOSTIC_LOOKUP_ACCEPTED=true`

This path emits `matchDiagnostics` with
`status=found_identity_diagnostic_only` and keeps the corresponding receipt row
under `unmatchedProducts` with
`reason=matched_identity_index_diagnostic_only`.

It does not create customer-facing cheaper cards, does not write DB truth, does
not activate aliases, does not enable broad/default fuzzy matching, and does not
move the live-proof or arbitrary-receipt gates.

## Verification

- `pnpm --dir web exec vitest run src/lib/backend/__tests__/runtime-matcher.test.ts --pool=forks --maxWorkers=1`
  - passed: `42` tests
- `pnpm --dir web exec vitest run src/app/api/scan/__tests__/route.test.ts --pool=forks --maxWorkers=1`
  - passed: `13` tests

## Result

The bounded readiness decision remains
`not_ready_blocked_by_identity_alias`. This slice proves a safe diagnostic
runtime bridge for evaluator-passed identity rows, but the next release-gate
work still needs local OCR/API/browser evidence before any customer-facing
promotion.
