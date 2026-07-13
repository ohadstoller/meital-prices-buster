# Plan Index

The OMX plan files live under `.omx/plans/`, but `.omx/` is locally excluded in
this checkout. Treat that directory as an archive plus a small current-plan set,
not as a flat source of active tasks.

## Current Plans

Open these first for current backend/OCR direction:

| Area | Current artifact |
| --- | --- |
| Inside Category semantic-v2 high-signal rollout (29 terms, 9 end-to-end batches, mandatory local human gate before Railway) | [`docs/plans/inside-category-semantic-v2-high-signal-batches-2026-07-13.md`](./plans/inside-category-semantic-v2-high-signal-batches-2026-07-13.md) and `.omx/plans/prd-inside-category-semantic-v2-high-signal-batches-20260713.md` |
| Inside Category semantic-v2 live progress, blockers, candidates, and estimates | [`docs/plans/inside-category-semantic-v2-progress-2026-07-14.md`](./plans/inside-category-semantic-v2-progress-2026-07-14.md) |
| Inside Category semantic matcher remediation (`frozen_fish` pilot) | `.omx/plans/prd-insight-pointer-semantic-v2-remediation-20260712.md`, `.omx/plans/test-spec-insight-pointer-semantic-v2-remediation-20260712.md`, and [`docs/data/insight-pointer-semantic-v2-2026-07-12/README.md`](./data/insight-pointer-semantic-v2-2026-07-12/README.md) |
| Combined Shufersal plus Rami Levy local catalog DB | [`docs/data/combined-catalog-local-materialization-2026-06-25.md`](./data/combined-catalog-local-materialization-2026-06-25.md) |
| Rami Levy full local catalog import | [`docs/plans/rami-levy-full-catalog-local-import-2026-06-25.md`](./plans/rami-levy-full-catalog-local-import-2026-06-25.md) |
| Osher Ad full operational catalog import | [`docs/plans/osher-ad-full-catalog-operational-import-2026-06-27.md`](./plans/osher-ad-full-catalog-operational-import-2026-06-27.md) |
| Tiv Taam full operational catalog import | [`docs/plans/tiv-taam-full-catalog-operational-import-2026-06-28.md`](./plans/tiv-taam-full-catalog-operational-import-2026-06-28.md) |
| Kaggle top-10 local operational import | [`docs/data/kaggle-top10-local-operational-import-2026-06-30.md`](./data/kaggle-top10-local-operational-import-2026-06-30.md) |
| Insight bank expansion | [`docs/plans/insight-bank-expansion-2026-07-06.md`](./plans/insight-bank-expansion-2026-07-06.md) |
| VLM structured intake and identity-index pivot | `.omx/plans/prd-vlm-structured-intake-identity-index-pivot-20260621T210000Z.md`, `.omx/plans/test-spec-vlm-structured-intake-identity-index-pivot-20260621T210000Z.md` |
| Generic receipt intake normalization | `.omx/plans/prd-receipt-intake-normalization-pivot-20260621T135357Z.md`, `.omx/plans/adr-receipt-intake-normalization-pivot-20260621T135357Z.md`, `.omx/plans/test-spec-receipt-intake-normalization-pivot-20260621T135357Z.md` |
| Full selected-store runtime source/search catalog | `.omx/plans/prd-full-selected-store-runtime-source-search-pivot-20260620T022554Z.md`, `.omx/plans/test-spec-full-selected-store-runtime-source-search-pivot-20260620T022554Z.md` |

## Conditional Plans

Use these only if the new task explicitly resumes their lane:

- `.omx/plans/prd-ocr-store-context-private-code-batch-20260620T124125Z.md`
- `.omx/plans/test-spec-ocr-store-context-private-code-batch-20260620T124125Z.md`
- `.omx/plans/prd-private-code-source-context-scorer-batch-20260620T050500Z.md`
- `.omx/plans/test-spec-private-code-source-context-scorer-batch-20260620T050500Z.md`

## Historical Plans

Most `20260619` and older backend/static-readiness/selected-store plan files
are completed or superseded evidence. Use them to explain why a gate was added,
not as active instructions. For current state, prefer:

- [`STATUS.md`](./STATUS.md)
- [`data/INDEX.md`](./data/INDEX.md)

## Rules

- Do not create a fresh plan for every small report or docs cleanup.
- If a plan changes current execution direction, update this index.
- If an old plan is referenced in a status answer, say whether it is active,
  conditional, or historical.
