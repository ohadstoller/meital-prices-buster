# Test Spec: Official Catalog Staging + Source-Backed Alias Promotion

## Verification Strategy

This batch is strict because it can affect product identity and client-facing price claims. Verification escalates by slice.

## Task 1: Design

Checks:

- Plan documents staging-only default behavior.
- Plan names exact files/scripts/tables.
- Plan explicitly blocks canonical/source/alias/store-price writes until gates pass.
- `docs/STATUS.md` links the plan as the active next backend lane.

## Task 2: Catalog Staging Report / Import

Unit/static tests:

- parse Shufersal/Rami Levy sample `PriceFull` rows into staging-shaped records,
- normalize Hebrew names without destructive word reordering,
- classify EAN-13, UPC-A, private, weighted/internal, invalid, unknown codes,
- reject malformed price/date rows with warnings, not silent success,
- dedupe by chain/store/item/source-file snapshot policy.

CLI/report tests:

- read-only default produces JSON with counts, source files, freshness, warnings, duplicate counts, code-kind counts, and capability flags all false for canonical/alias promotion,
- write mode requires explicit flag and database URL,
- staging write mode only writes `import_snapshots` and `staging_price_rows`,
- verification mode confirms row counts and source file metadata.

Acceptance:

- no canonical/source/alias/store-price table writes in default mode,
- generated report is deterministic for committed fixtures,
- live network fetches are optional and can be bypassed with fixture input.

## Task 3: Source-Backed Alias Candidate Generation

Unit/report tests:

- candidate requires official source row evidence,
- OCR-only row produces review hint, not promotable candidate,
- candidate records normalized alias, target canonical, source refs, score components, hard gate pass/fail reasons,
- size/unit/percent/brand conflicts block candidates,
- duplicate candidates remain pending.

Acceptance:

- no active aliases,
- no fuzzy runtime enablement,
- no DB writes unless a later explicit pending-candidate write mode is approved,
- output states `mayActivateAliases=false`.

## Task 4: Evaluator + Promotion Gate

Evaluator tests:

- positive alias cases pass only for approved source-backed aliases,
- near-miss negatives remain unmatched,
- ambiguous cases remain unmatched/review-required,
- duplicate active normalized aliases across canonical products return blocked/unmatched,
- false positives must be `0`,
- wrong canonical matches must be `0`.

Promotion tests:

- promotion is skipped when evaluator fails,
- promotion writes only reviewed aliases and records provenance,
- rollback/deactivation path is documented,
- `store_prices.canonical_product_id` cache is recomputed or left untouched per plan.

Acceptance:

- `mayActivateAliases=true` only when evaluator exits green with zero false positives and no ambiguity failures.

## Task 5: Runtime Active-Alias Exact Matching

Runtime/API tests:

- exact source-code matching remains first,
- active exact normalized alias can match one canonical product,
- duplicate active aliases across canonical products return unmatched,
- inactive aliases are ignored,
- fuzzy stays disabled,
- non-cheaper matched alias rows are excluded from product cards and counted as unmatched,
- `/api/scan`, `/api/chat-step`, `/api/share` still preserve matched/unmatched totals.

Browser/local E2E:

- upload the Rami Levy `327` receipt fixture,
- OCR exact-code path still works,
- alias matches increase only if promotion exists,
- UI clearly reports matched/unmatched rows,
- share PNG succeeds.

## Release / Deployment Checks

Before Railway:

- targeted tests for staging/candidate/evaluator/runtime,
- full `pnpm --dir web test -- --pool=forks --maxWorkers=1`,
- `pnpm --dir web exec tsc --noEmit`,
- `pnpm --dir web lint`,
- local smoke with `NEXT_PUBLIC_ENABLE_MOCKS=false`,
- DB evaluator proof for any activated aliases.

After Railway:

- `/api/health`,
- OCR `/api/scan` with receipt fixture,
- `/api/chat-step`,
- `/api/share`,
- browser upload -> chat -> share.

## Stop Conditions

Stop before Task 5 if:

- no source-backed candidates appear,
- candidate evidence is OCR-only,
- evaluator false positives > 0,
- active alias ambiguity cannot fail closed,
- DB write target or Railway auth is not available for a write slice.
