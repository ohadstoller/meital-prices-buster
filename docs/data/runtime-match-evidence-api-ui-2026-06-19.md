# Runtime Match Evidence API/UI - 2026-06-19

## Outcome

The runtime matcher now exposes match evidence metadata on each matched product,
and the chat product card renders the short evidence label when present.

This closes the API/UI observability part of the full selected-store catalog
runtime matching pivot without changing matching authority:

- exact global codes report `global_barcode` / `ברקוד רשמי`;
- private selected-store source codes report `private_source_code` / `קוד מקור רשמי`;
- approved active aliases report `active_alias` / `שם מאושר`;
- guarded runtime catalog candidates report `runtime_candidate` /
  `התאמת שם שמורה`.

## Safety Boundary

This slice is read/write-neutral for product truth:

- no canonical products were written;
- no source products were written;
- no store prices were written;
- no aliases were activated;
- runtime candidate matches remain optional, flag-gated, evaluator-guarded, and
  non-persistent;
- fuzzy matching is still disabled by default.

## Verification

- `pnpm --dir web exec vitest run src/lib/backend/__tests__/runtime-matcher.test.ts src/app/api/scan/__tests__/route.test.ts src/components/__tests__/ProductCard.test.tsx --pool=forks --maxWorkers=1`
- `pnpm --dir web exec tsc --noEmit --pretty false`

## Next

Run a mocks-off local browser smoke with runtime candidate flags enabled after
the next backend behavior change that can improve visible match count. Do not
rerun it as a release gate for this metadata-only slice.
