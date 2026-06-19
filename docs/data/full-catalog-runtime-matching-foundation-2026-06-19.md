# Full Catalog Runtime Matching Foundation - 2026-06-19

## Outcome

The DB-independent foundation for the full selected-store catalog runtime matching pivot is implemented.

This slice adds:

- shared Hebrew/catalog product-name signal extraction;
- package, quantity, percent, and pack-count compatibility checks;
- a runtime-only high-confidence catalog candidate scorer;
- a DB-independent guardrail evaluator that reports false positives, wrong-canonical matches, false negatives, and true positives separately;
- API/UI match evidence metadata for official barcode/source-code, approved
  alias, and guarded runtime candidate matches;
- a static full-catalog runtime readiness report CLI.

The successor runtime/API slice now wires this scorer into `/api/scan` behind
explicit server flags:

- `RUNTIME_CANDIDATE_MATCHING_ENABLED=true`
- `RUNTIME_CANDIDATE_GUARDRAIL_ACCEPTED=true`

## Evidence

- Readiness JSON: [`full-catalog-runtime-readiness-2026-06-19.json`](./full-catalog-runtime-readiness-2026-06-19.json)
- Runtime candidate evaluator JSON: [`runtime-candidate-evaluator-2026-06-19.json`](./runtime-candidate-evaluator-2026-06-19.json)
- Expanded source-name guardrail: [`runtime-candidate-expanded-source-name-guardrail-2026-06-19.md`](./runtime-candidate-expanded-source-name-guardrail-2026-06-19.md)
- API/evaluator slice evidence: [`runtime-candidate-api-evaluator-slice-2026-06-19.md`](./runtime-candidate-api-evaluator-slice-2026-06-19.md)
- API/UI match evidence slice: [`runtime-match-evidence-api-ui-2026-06-19.md`](./runtime-match-evidence-api-ui-2026-06-19.md)
- Pushed-main live API/UI smoke: [`live-runtime-match-evidence-browser-smoke-2026-06-19.json`](./live-runtime-match-evidence-browser-smoke-2026-06-19.json)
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

The runtime scorer is wired into `/api/scan`, but it is disabled by default.
It does not write canonical products, source products, store prices, or aliases.

Runtime name/package candidates may match only when:

- normalized Hebrew token evidence is strong enough;
- package size/unit/pack/percent evidence does not conflict;
- one-sided percent evidence is absent;
- brand/manufacturer evidence does not conflict when present;
- the top candidate is separated from other canonicals by the ambiguity margin;
- exact source-code lookup has already missed, and any present receipt code is
  chain-private. Invalid barcode-shaped codes and conflicting global barcodes
  block runtime candidate fallback.

The scorer always keeps `mayPersistAlias=false` and `mayWriteDb=false`.

## Remaining Blockers

- `runtime_candidate_matching_disabled_by_default`
- `runtime_candidate_guardrail_env_flag_required`
- `local_browser_release_gate_not_rerun_for_runtime_candidates`
- `runtime_candidate_matches_not_persisted_as_aliases`
- `broad_arbitrary_receipt_support_not_claimed`

## Next Slice

Refresh/materialize current selected-store price rows or run the local app with a
DB/OCR environment whose store-price snapshot matches the latest official portal
staging snapshot. Then rerun the local OCR/API/browser E2E with runtime
candidate flags enabled and mocks off. Keep exact source-code matching first and
active exact aliases second. Runtime candidate matches should remain
non-persistent and fail closed on ambiguity.
