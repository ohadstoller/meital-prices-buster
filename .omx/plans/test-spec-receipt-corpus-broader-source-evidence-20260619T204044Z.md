# Test Spec: Receipt Corpus Broader Source Evidence

## Targeted Tests

Run:

```bash
pnpm --dir web exec vitest run src/lib/__tests__/broader-source-evidence-inspection-report-cli.test.ts --pool=forks --maxWorkers=1
```

## Artifact Checks

Run:

```bash
jq empty docs/data/receipt-corpus-broader-source-evidence-2026-06-19.json
jq '{status, strict_import_candidate_count, decision_counts, capability_flags}' docs/data/receipt-corpus-broader-source-evidence-2026-06-19.json
```

## Assertions

- Candidate receipt rows preserve unit-price fields.
- Capability flags remain false for DB writes, source-row acceptance, store-price import, alias activation, fuzzy matching, evaluator promotion, and broad live proof.
- The generated report remains blocked when there are no strict import candidates.

## Standard Checks

Run:

```bash
pnpm --dir web exec tsc --noEmit --pretty false
pnpm --dir web lint
git diff --check
```
