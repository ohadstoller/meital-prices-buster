# Runtime Live Price Comparison Plan - 2026-06-17

## Status

Implementation-ready strict mini-plan for the first runtime price-comparison slice after the price-aware DB evaluator passed in blocked-valid state.

## Scope

- Keep runtime identity matching limited to exact seeded source/product codes.
- Enable live price comparison only for exact matched source-code groups that have verified `store_prices` rows in the runtime catalog.
- Choose the cheapest priced row inside the same canonical product group.
- Treat exact identity matches without a priced row as unmatched for financial summary purposes.
- Keep matched-only summary math: receipt total includes all extracted lines, paid/fair/frayer totals include only matched priced products.
- Keep active aliases, fuzzy matching, OCR benchmark acceptance, and live proof blocked.
- Preserve existing frontend response shape while adding explicit matched/unmatched total fields.

## Exclusions

- No alias activation.
- No fuzzy, trigram, Hungarian, or normalized-name runtime matching.
- No OCR provider benchmark or parser acceptance changes.
- No DB writes, imports, migrations, seed changes, or Railway configuration changes.
- No broad product coverage beyond the verified 16-row first live subset.

## Acceptance Criteria

- Runtime matcher tests prove:
  - prices remain unused when the price-comparison gate is disabled;
  - prices are used when the gate is enabled;
  - unpriced exact source matches become unmatched;
  - matched-only summary math uses matched paid total as the percentage denominator.
- API scan route tests prove the DB-backed manual seed-demo path returns live price comparison flags only when catalog prices exist.
- Full local verification passes: targeted tests, full `pnpm --dir web test`, `pnpm --dir web exec tsc --noEmit`, `pnpm --dir web lint`, and `git diff --check`.
- `docs/STATUS.md` records that live price comparison is enabled only for the exact-source first live subset, not OCR proof, not broad alias/fuzzy matching, and not live proof.
