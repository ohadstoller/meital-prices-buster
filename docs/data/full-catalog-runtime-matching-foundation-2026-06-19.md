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
- Controlled local runtime-flag API smoke: [`local-runtime-candidate-chain-private-fallback-api-smoke-2026-06-19.json`](./local-runtime-candidate-chain-private-fallback-api-smoke-2026-06-19.json)
- Controlled local runtime-flag browser smoke: [`local-runtime-candidate-chain-private-fallback-browser-smoke-2026-06-19.json`](./local-runtime-candidate-chain-private-fallback-browser-smoke-2026-06-19.json)
- Controlled local scan detail: [`local-runtime-candidate-chain-private-fallback-scan-detail-2026-06-19.json`](./local-runtime-candidate-chain-private-fallback-scan-detail-2026-06-19.json)
- Controlled no-code runtime-name API proof: [`local-runtime-name-candidate-manual-api-smoke-2026-06-19.json`](./local-runtime-name-candidate-manual-api-smoke-2026-06-19.json)
- Opt-in OCR name-only feed browser smoke: [`local-ocr-name-only-runtime-feed-browser-smoke-2026-06-19.json`](./local-ocr-name-only-runtime-feed-browser-smoke-2026-06-19.json)
- Opt-in OCR name-only feed scan detail: [`local-ocr-name-only-runtime-feed-scan-detail-2026-06-19.json`](./local-ocr-name-only-runtime-feed-scan-detail-2026-06-19.json)
- OCR name-only corpus filter: [`ocr-name-only-corpus-filter-2026-06-19.md`](./ocr-name-only-corpus-filter-2026-06-19.md)
- OCR name-only corpus coverage JSON: [`ocr-name-only-runtime-feed-corpus-coverage-after-filter-2026-06-19.json`](./ocr-name-only-runtime-feed-corpus-coverage-after-filter-2026-06-19.json)
- OCR name-only source coverage probe: [`ocr-name-only-source-coverage-probe-2026-06-19.md`](./ocr-name-only-source-coverage-probe-2026-06-19.md)
- OCR code-miss source coverage probe: [`ocr-code-miss-source-coverage-probe-2026-06-19.md`](./ocr-code-miss-source-coverage-probe-2026-06-19.md)
- Broader catalog search expansion policy: [`broader-catalog-search-expansion-policy-2026-06-19.md`](./broader-catalog-search-expansion-policy-2026-06-19.md)
- Selected-store catalog search import plan: [`selected-store-catalog-search-import-plan-2026-06-19.md`](./selected-store-catalog-search-import-plan-2026-06-19.md)
- Selected-store catalog search local import evidence: [`selected-store-catalog-search-import-local-2026-06-19.md`](./selected-store-catalog-search-import-local-2026-06-19.md)
- Pivot PRD: [`../../.omx/plans/prd-full-catalog-runtime-matching-mvp-pivot-20260619T113305Z.md`](../../.omx/plans/prd-full-catalog-runtime-matching-mvp-pivot-20260619T113305Z.md)
- Pivot test spec: [`../../.omx/plans/test-spec-full-catalog-runtime-matching-mvp-pivot-20260619T113305Z.md`](../../.omx/plans/test-spec-full-catalog-runtime-matching-mvp-pivot-20260619T113305Z.md)

Current static readiness from the earlier selected-store expansion evidence:

- imported selected-store canonical products: `1581`
- imported selected-store source products: `3162`
- imported selected-store store-price rows: `3162`
- official selected-store staging rows: `13041`
- staged global-code rows: `12582`
- offline OCR/catalog fuzzy report rows with review candidates: `2`
- offline ambiguous pair count: `3508`

Current local searchable-catalog import evidence:

- local imported searchable catalog aliases: `10303` inactive;
- local imported searchable source rows: `11304`;
- local imported searchable store-price rows: `11304`;
- content-bound local verify rows: `10303` aliases, `11304` source rows,
  `11304` store-price rows;
- active aliases written: `0`;
- fuzzy/runtime-name promotions: `0`;
- broad live-proof promotions: `0`;
- current old proof-scope evaluator status:
  `invalid_db_source_of_truth_evaluator`.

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
- `runtime_name_candidate_not_yet_exercised_by_current_ocr_corpus`
- `railway_runtime_candidate_flags_not_enabled_or_smoked`
- `runtime_candidate_matches_not_persisted_as_aliases`
- `broad_arbitrary_receipt_support_not_claimed`

## Next Slice

The selected-store catalog search import path now writes planner-approved rows
into a disposable local Postgres database with content-bound verification:
`10303` inactive aliases, `11304` source rows, and `11304` store-price rows.
No active aliases, fuzzy matches, runtime-name promotions, or broad live-proof
claims were enabled.

The next slice is not a browser release smoke yet. The existing MVP
source-of-truth evaluator still expects the older proof-scope catalog and
exits `invalid_db_source_of_truth_evaluator` after the broader local import,
including expected count drift and old 52-case exact-code mismatches. The next
strict implementation should add expanded-catalog evaluator/readiness semantics
that can validate searchable exact-code source truth, inactive import aliases,
single-source searchable canonicals, customer-facing strictly-cheaper evidence,
and blocked ambiguous groups. Only after that gate passes should local
OCR/API/browser smoke and Railway live smoke be rerun as release evidence.
