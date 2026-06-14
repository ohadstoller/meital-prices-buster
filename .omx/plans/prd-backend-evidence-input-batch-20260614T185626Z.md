# PRD: Backend Evidence Input Batch

## Decision

Use one Standard Lane batch plan for receipt input acceptance and selected-product evidence gaps. Execute small read-only slices under this plan, then run one code review after implementation.

## Drivers

- The work follows existing static readiness/report patterns.
- The user can provide human gold-label decisions in another thread while this thread advances non-human-gated evidence plumbing.
- Receipt images must remain local test candidates and must not become accepted evidence by accident.
- Selected-product and barcode blockers need a concise machine-readable report before evaluator/import work.

## Scope

### Slice 1: Receipt Input Acceptance Path

Create or extend a DB-independent report that:

- treats the uploaded/local receipt corpus as test-only candidates;
- records local aggregate corpus counts without raw image paths;
- defines exact acceptance gates for the four official matching-demo receipt placeholders;
- keeps accepted receipt inputs at 0;
- keeps OCR/evaluator/runtime/API/DB/Railway/live-proof capability flags false;
- fails closed if local surrogate evidence is treated as official evidence.

Acceptance gates for a future matching-demo receipt input:

- receipt belongs to the locked proof chain/store or is explicitly labeled user-provided manual-demo lines;
- privacy redaction reviewed;
- metadata/EXIF stripped for real images;
- 12-20 product lines;
- at least 8 canonical seed overlaps;
- required near-miss pressure present for the placeholder row;
- Hebrew names preserved verbatim;
- human review passed;
- source-resolution update explicitly allowed in a later data-bearing slice.

### Slice 2: Selected-Product Evidence Gap Report

Create a concise blocked report that:

- reads `docs/data/mvp-source-resolution-evidence.json`;
- summarizes 24 canonical products by `resolved`, `partial`, `conflict`, and `missing`;
- reports per-product chain statuses for Shufersal and Rami Levy;
- reports accepted row counts per chain;
- highlights products blocking evaluator readiness;
- highlights the 3 partial one-chain barcode cases and unresolved/excluded barcode cases;
- keeps all evaluator/runtime/import/alias/live-proof flags false.

## Out Of Scope

- OCR execution or provider integration.
- Source downloads, scraping, imports, DB writes, SQL/migrations.
- Runtime matching or Hungarian assignment.
- Alias activation, gold-label promotion, evaluator execution, live proof.
- API/frontend changes.
- Railway/Postgres/deployment changes.
- Recording human gold-label decisions.

## Files / Artifacts

Expected implementation touchpoints:

- `docs/data/mvp-receipt-input-acceptance-scaffold.json`
- `docs/data/mvp-selected-product-evidence-gap-report.md`
- `web/src/lib/backend-readiness/receipt-input-acceptance-scaffold.ts`
- `web/src/lib/backend-readiness/selected-product-evidence-gap-report.ts`
- `web/scripts/backend-readiness/selected-product-evidence-gap-report.ts`
- `web/src/lib/backend-readiness/types.ts`
- focused tests under `web/src/lib/backend-readiness/__tests__/`
- `docs/STATUS.md`

## Acceptance Criteria

- Receipt acceptance report remains blocked-valid with 0 accepted inputs.
- Local receipt corpus counts can reflect the expanded ignored receipt folder without emitting paths, filenames, hashes, raw dimensions, OCR output, or provider output.
- Selected-product gap report exits 0 in the current blocked-valid state and reports 24 products, 9 resolved, 5 partial, 5 conflict, 5 missing/insufficient.
- Report identifies partial barcode cases `GC-B02`, `GC-B05`, `GC-B07` and unresolved/excluded `GC-B04`, `GC-B06`.
- Static readiness remains blocked; no promotion flags change to true.
- Targeted tests and CLI smoke checks pass.

## Handoff

After this batch, the next human-gated lanes are:

- ingest Ohad's 52-case human review artifact from the separate thread;
- accept real redacted receipt inputs or user-provided manual-demo lines in a future data-bearing slice;
- continue source evidence only where gap report says evidence is missing or insufficient.
