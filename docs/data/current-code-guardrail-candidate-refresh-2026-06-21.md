# Current-Code Guardrail Candidate Refresh — 2026-06-21

## Scope

This refresh reran the read-only imported-catalog name/package candidate path
after the current scorer guardrails were already in code. It is evidence-only:
no database rows were written, no aliases were activated, no broad fuzzy matching
was enabled, and no live-proof gate moved.

## Evidence

- Offline imported-catalog fuzzy refresh:
  [`offline-fuzzy-imported-catalog-current-code-refresh-2026-06-21.json`](./offline-fuzzy-imported-catalog-current-code-refresh-2026-06-21.json)
- Unsupported/private/no-code candidate packet:
  [`unsupported-code-name-candidates-current-code-refresh-2026-06-21.json`](./unsupported-code-name-candidates-current-code-refresh-2026-06-21.json)
- Candidate evaluator:
  [`unsupported-code-name-candidate-evaluator-current-code-refresh-2026-06-21.json`](./unsupported-code-name-candidate-evaluator-current-code-refresh-2026-06-21.json)
- Read-only runtime-candidate smoke:
  [`guardrail-ready-runtime-candidate-smoke-current-code-refresh-2026-06-21.json`](./guardrail-ready-runtime-candidate-smoke-current-code-refresh-2026-06-21.json)
- MVP coverage action aggregation:
  [`receipt-corpus-mvp-coverage-actions-current-code-refresh-2026-06-21.json`](./receipt-corpus-mvp-coverage-actions-current-code-refresh-2026-06-21.json)

## Results

- Accepted parsed receipt rows: `31`
- Current rows counted as matched: `11`
- Current customer-facing cheaper rows: `4`
- Current matched-but-not-cheaper rows: `7`
- Current true unmatched rows: `20`
- Majority target: `19` rows / `60%`
- Rows still needed for majority: `8`

The refreshed offline fuzzy report now has:

- `3` review-candidate unsupported/private/no-code rows
- `0` strong review candidates
- `0` weak candidate pairs
- `9,570` blocked name-candidate pairs

The previous flour/fiber weak candidate is no longer a weak candidate under the
current code path. It is blocked by `variant_token_conflict`, which keeps
one-sided product descriptors such as fiber/variant wording from drifting into
runtime matching.

The read-only runtime-candidate smoke matched the same `3` guardrail-ready rows
as diagnostics, but those matches do not count toward majority coverage because
they are not customer-facing cheaper evidence and do not enable live comparison.

## Current Decision

The MVP remains blocked below the receipt-corpus majority target. The next
coverage move should not be another weak-candidate cleanup pass. It should be
one of:

1. A strict runtime-candidate release gate for the `3` guardrail-ready
   unsupported/private/no-code rows, if we decide diagnostic matches are allowed
   to become non-cheaper matched rows in the UI.
2. A strict source/import lane that finds new official exact-code coverage.
3. Parser/source-context work that creates new evaluator-ready rows without
   allowing broad fuzzy matching.

## Verification

- `pnpm --dir web exec vitest run src/lib/product-identity/__tests__/offline-match-scorer.test.ts src/lib/product-identity/__tests__/runtime-candidate-scorer.test.ts --pool=forks --maxWorkers=1`
- `pnpm --silent --dir web identity:offline-fuzzy-imported-catalog -- --coverage ../docs/data/receipt-overlap-coverage-after-source-backed-located-import-2026-06-21.json --catalog-fixture ../tmp/offline-fuzzy-imported-catalog-fixture-2026-06-20.json --receipt-source-context ../docs/data/receipt-source-context-overlay-fallback-filter-2026-06-21.json --format=json`
- `pnpm --silent --dir web identity:unsupported-code-name-candidates -- --offline-fuzzy-report ../docs/data/offline-fuzzy-imported-catalog-current-code-refresh-2026-06-21.json --format=json`
- `pnpm --silent --dir web identity:unsupported-code-name-candidate-evaluator -- --offline-fuzzy-report ../docs/data/offline-fuzzy-imported-catalog-current-code-refresh-2026-06-21.json --format=json`
- `pnpm --silent --dir web identity:guardrail-ready-runtime-smoke -- --unsupported-name-candidate-evaluator-report ../docs/data/unsupported-code-name-candidate-evaluator-current-code-refresh-2026-06-21.json --format=json`
- `pnpm --silent --dir web identity:receipt-corpus-mvp-coverage-actions -- --match-rate-report ../docs/data/receipt-corpus-match-rate-gate-after-source-backed-located-import-2026-06-21.json --source-coverage-report ../docs/data/receipt-corpus-source-coverage-after-source-backed-located-import-2026-06-21.json --offline-fuzzy-report ../docs/data/offline-fuzzy-imported-catalog-current-code-refresh-2026-06-21.json --unsupported-name-candidate-report ../docs/data/unsupported-code-name-candidates-current-code-refresh-2026-06-21.json --unsupported-name-candidate-evaluator-report ../docs/data/unsupported-code-name-candidate-evaluator-current-code-refresh-2026-06-21.json --guardrail-runtime-smoke-report ../docs/data/guardrail-ready-runtime-candidate-smoke-current-code-refresh-2026-06-21.json --format=json`
