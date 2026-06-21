# Full Selected-Store Runtime Source/Search Pivot - Context Snapshot

## Task Statement

Plan the small execution pivot from proof-candidate-only imports toward full selected-store runtime source/search coverage for the locked Shufersal + Rami Levy MVP stores.

## Desired Outcome

Create a consensus-style plan that makes the next implementation path explicit:

- import the full official selected-store catalog into runtime source/search rows;
- keep canonical truth, active aliases, and fuzzy/name matching guarded;
- distinguish exact source lookup from customer-facing cheaper evidence;
- update docs/status so future work continues from the right lane.

## Known Facts / Evidence

- `docs/STATUS.md` currently says the next active backend lane is sanitized receipt source-context capture or broader exact/global-code coverage.
- `docs/data/broader-catalog-search-expansion-policy-2026-06-19.md` already records the strategic pivot: make the full selected-store official catalog searchable by exact code first.
- `docs/data/selected-store-catalog-search-import-plan-2026-06-19.md` records a dry-run planner over selected-store staging rows.
- `docs/data/selected-store-catalog-search-import-local-2026-06-19.md` records a disposable local import with `11,304` source rows, `11,304` store-price rows, `10,303` inactive aliases, and zero active aliases.
- Current live Railway health/version evidence is newer than the old proof-only path, but the runtime DB still behaves as a controlled subset for user-facing claims.
- User direction: do not make manual product-by-product review the operational loop; use automated/evaluator guardrails and prefer missing matches over false cheaper claims.
- 2026-06-22 Rami Levy coverage uplift audit over the ignored local Rami Levy-2 fixture
  shows OCR/intake is producing rows, but runtime coverage is blocked by exact
  source rows with missing price evidence (`10`), exact code source misses
  (`9`), missing-code rows (`5`), and promo/summary cleanup (`1`). The next
  strict slice should improve the general Rami Levy source/price/intake path,
  not manually add receipt products as truth.

## Constraints

- Planning-only in this slice.
- Do not run DB writes, imports, alias activation, fuzzy matching, OCR/browser release gates, or Railway deployment.
- Preserve unrelated dirty files in architecture docs and `tmp/`.
- Keep frontend and Railway plans intact unless this pivot directly requires wording updates.
- Update `docs/STATUS.md` only to clarify current planning/status reality.

## Unknowns / Open Questions

- Whether the next implementation should target local DB only first or Railway DB after local evaluator passes.
- Whether an explicit runtime search/source table is needed, or whether existing `source_products` + `store_prices` remain sufficient.
- How much API response detail should be exposed for `exact_source_found_but_not_cheaper` versus silently filtering non-cheaper matches.

## Likely Codebase Touchpoints

- `docs/STATUS.md`
- `docs/data/broader-catalog-search-expansion-policy-2026-06-19.md`
- `.omx/plans/prd-*`
- `.omx/plans/test-spec-*`
- `web/scripts/db/import-selected-store-catalog-search.mjs`
- `web/scripts/db/report-expanded-catalog-readiness.mjs`
- `web/scripts/product-identity/full-catalog-runtime-readiness-report.ts`
- `web/src/lib/backend/runtime-matcher.ts`
- `web/src/app/api/scan/route.ts`

## Next Concrete Slice

Rami Levy coverage uplift checkpoint:

- implemented report/parser hardening for repeated exact-code refresh
  candidates, exact source lookup diagnostics, and Rami Levy promo/customer
  summary noise filtering;
- regenerated evidence in
  `docs/data/rami-levy-2-source-price-gap-row-bearing-2026-06-22.json` and
  `docs/data/rami-levy-2-store-price-refresh-decisions-row-bearing-2026-06-22.json`;
- result remains blocked for actual refresh/import because the committed
  row-bearing staging artifact only includes `100` rows and produced `0`
  selected staging rows for the receipt codes;
- next unblocker is either a regenerated full row-bearing selected-store
  official staging artifact or authenticated DB/Railway access to materialized
  official staging rows.

Remaining Rami Levy coverage work:

1. Refresh or prove selected-store comparison-price evidence for exact-code rows
   currently blocked as `matched_source_price_missing`.
2. Classify `no_seed_source_match` exact codes against official Shufersal/Rami
   Levy source rows, without manual production-truth writes from receipt text.
3. Normalize repeated product rows, promotion/discount rows, customer-summary
   text, and nonsensical line totals before matching.
4. Evaluate guarded name/package candidates only for missing-code rows after
   exact-code lookup is exhausted and evaluator checks remain clean.
