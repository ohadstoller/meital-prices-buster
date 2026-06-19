# Test Spec: Expanded Catalog Readiness Evaluator

## Unit / Fixture Tests

1. Fixture success:
   - Input import report has fail-closed policy and verified content-bound counts.
   - Snapshot has matching inactive alias/source/store-price counts.
   - Output status is blocked-valid/read-only.
   - Capability flags keep alias activation, fuzzy matching, live proof, and arbitrary receipt support false.

2. Active alias invalid:
   - Snapshot/report shows imported barcode aliases active.
   - Output status is invalid.
   - Invalid reason includes active imported aliases.

3. Content drift invalid:
   - Source or store-price content-bound count is lower than reported source/store-price count.
   - Output status is invalid.

4. Policy validation invalid:
   - Import report capability flags or policy claims fuzzy/live support.
   - CLI exits non-zero or emits invalid report with explicit policy reason.

## DB Smoke

Run the report against the disposable local database used by the controlled catalog-search import. Expected:

- imported inactive aliases/source rows/store prices are non-zero,
- active imported barcode aliases are `0`,
- live proof remains blocked,
- skipped conflicts remain blockers,
- exit code `0` only for blocked-valid readiness, not release readiness.

## Regression Checks

- Full TypeScript typecheck.
- ESLint.
- Targeted catalog-search import/readiness tests.
- Existing full Vitest suite if time allows before commit.
