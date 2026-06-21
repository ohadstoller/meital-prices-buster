# Full Selected-Store Runtime Source/Search Pivot - Test Spec

## Purpose

Define the verification shape for the next strict execution slice that promotes
expanded catalog source/search from diagnostic evidence toward runtime exact-code
eligibility.

This test spec is planning-only. It does not authorize DB writes, live imports,
alias activation, fuzzy matching, or OCR/browser release-gate reruns.

## Existing Baseline Evidence

The next executor must start from these facts:

- selected-store catalog-search planner exists;
- controlled local catalog-search import exists;
- expanded-catalog readiness exists and is `blocked_valid_expanded_catalog_readiness`;
- local/live exact-code smoke evidence exists for the approved evidence store
  set;
- runtime candidate/name matching remains disabled by default;
- fuzzy matching remains disabled;
- active imported aliases are not allowed.

## Required Report Checks

Run or preserve equivalent evidence for:

```bash
pnpm --dir web db:report:selected-store-catalog-search-import-plan
pnpm --dir web db:report:expanded-catalog-readiness
pnpm --dir web identity:full-catalog-runtime-readiness
```

Expected planning-state result:

- reports are parseable;
- capability flags remain fail-closed unless the execution slice explicitly
  promotes them with passing tests and smoke evidence;
- selected-store source/search and approved evidence-store-set comparison scope
  are separate in output.

## Required Targeted Tests For Execution

Next implementation should include or update tests covering:

```bash
pnpm --dir web exec vitest run \
  src/lib/__tests__/db-selected-store-catalog-search-import-cli.test.ts \
  src/lib/__tests__/db-expanded-catalog-readiness-cli.test.ts \
  src/lib/backend/__tests__/runtime-matcher.test.ts \
  src/app/api/scan/__tests__/route.test.ts \
  src/lib/product-identity/__tests__/runtime-candidate-scorer.test.ts \
  --pool=forks --maxWorkers=1
```

Add tests if absent for:

- exact global/source code resolves through promoted source/search rows;
- exact source hit with equal price is filtered from cheaper findings;
- exact source hit with more expensive price is filtered from cheaper findings;
- exact source hit with stale price is filtered or marked non-current;
- ambiguous global-code groups fail closed;
- invalid barcode-shaped codes do not fall back to runtime name matching;
- conflicting global barcode rows do not fall back to runtime name matching;
- no-code or accepted chain-private rows can reach runtime candidate scoring
  only when explicit runtime flags and evaluator acceptance are present;
- broader proof-store findings expose `approved_evidence_store_set` scope and
  do not claim strict selected-store-only proof.
- Rami Levy coverage uplift regression keeps the ignored local Rami Levy-2
  fixture-driven but not manual-product-truth-driven:
  - exact-code refresh decision rows are grouped by official source refresh
    keys, with repeated receipt rows recorded as `receipt_line_refs` instead
    of duplicate import/write candidates;
  - source/price gap rows expose the lookup codes and selected-staging lookup
    status used for `no_seed_source_match` diagnosis;
  - `matched_source_price_missing` exact-code rows are either resolved with
    official comparison-store price evidence or remain explicitly blocked;
  - `no_seed_source_match` exact codes are classified against official
    Shufersal/Rami Levy rows without production truth writes from receipt text;
  - duplicate, promotion, discount, and customer-summary rows are normalized
    before matching;
  - missing-code rows can reach guarded name/package candidate evaluation only
    after exact-code lookup is exhausted and evaluator evidence remains clean.

## Integration Gate

Local mocks-off OCR/API/browser smoke may run only after:

- expanded-catalog readiness/promotion checks pass;
- runtime/API tests pass;
- exact-code cheaper filtering tests pass;
- comparison scope is visible in API output.

Live Railway smoke may run only after:

- local gate passes;
- deployment readback is available through public `/api/version` and
  `/api/health`;
- smoke output records comparison scope, matched count, unmatched count,
  fuzzy/runtime-candidate flags, and matched evidence refs.

## Non-Goals

This spec does not test or approve:

- arbitrary Hebrew receipt support;
- broad fuzzy/name matching;
- active alias activation;
- manual product-by-product review;
- a separate runtime search table;
- customer-facing equal-price or more-expensive cards;
- broad market/full-chain search beyond documented evidence stores.
- manually entering Rami Levy receipt codes as production truth.

## Acceptance

The next execution is acceptable only if:

- all targeted tests pass;
- report JSON remains parseable and fail-closed;
- local smoke, if run, shows only strictly cheaper official evidence cards;
- docs/status state exactly which gates moved and which remain blocked;
- unrelated dirty files are preserved.
