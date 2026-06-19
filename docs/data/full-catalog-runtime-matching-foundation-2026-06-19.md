# Full Catalog Runtime Matching Foundation - 2026-06-19

## Outcome

The DB-independent foundation for the full selected-store catalog runtime matching pivot is implemented.

This slice adds:

- shared Hebrew/catalog product-name signal extraction;
- package, quantity, percent, and pack-count compatibility checks;
- a runtime-only high-confidence catalog candidate scorer;
- a DB-independent guardrail evaluator that reports false positives, wrong-canonical matches, false negatives, and true positives separately;
- a static full-catalog runtime readiness report CLI.

## Evidence

- Readiness JSON: [`full-catalog-runtime-readiness-2026-06-19.json`](./full-catalog-runtime-readiness-2026-06-19.json)
- Pivot PRD: [`../../.omx/plans/prd-full-catalog-runtime-matching-mvp-pivot-20260619T113305Z.md`](../../.omx/plans/prd-full-catalog-runtime-matching-mvp-pivot-20260619T113305Z.md)
- Pivot test spec: [`../../.omx/plans/test-spec-full-catalog-runtime-matching-mvp-pivot-20260619T113305Z.md`](../../.omx/plans/test-spec-full-catalog-runtime-matching-mvp-pivot-20260619T113305Z.md)

Current static readiness from the existing selected-store expansion evidence:

- imported selected-store canonical products: `1581`
- imported selected-store source products: `3162`
- imported selected-store store-price rows: `3162`
- official selected-store staging rows: `13041`
- staged global-code rows: `12582`
- offline OCR/catalog fuzzy report rows with review candidates: `2`
- offline ambiguous pair count: `3508`

## Safety Boundary

The runtime scorer is not wired into `/api/scan` yet. It does not write canonical products, source products, store prices, or aliases.

Runtime name/package candidates may match only when:

- normalized Hebrew token evidence is strong enough;
- package size/unit/pack/percent evidence does not conflict;
- brand/manufacturer evidence does not conflict when present;
- the top candidate is separated from other canonicals by the ambiguity margin;
- the OCR row does not already include a normalized source code that the exact-code ladder should handle.

The scorer always keeps `mayPersistAlias=false` and `mayWriteDb=false`.

## Remaining Blockers

- `api_runtime_candidate_matching_not_wired`
- `local_browser_release_gate_not_rerun_for_runtime_candidates`
- `runtime_candidate_matches_not_persisted_as_aliases`
- `broad_arbitrary_receipt_support_not_claimed`

## Next Slice

Wire the scorer into the runtime matcher/API behind explicit capability flags, then rerun the local OCR/API/browser E2E with mocks off. Keep exact source-code matching first and active exact aliases second. Runtime candidate matches should remain non-persistent and fail closed on ambiguity.
