# PRD: Selected-Store Review Queue Readiness

## Objective

Convert the selected-store staging drift report into explicit read-only review queues for the next controlled expansion decisions.

## Scope

- Consume `docs/data/selected-store-staging-drift-report-2026-06-19.json`.
- Emit source-expansion, store-price refresh, and stale-current-price review queues.
- Keep all DB write/import/alias/fuzzy/live-proof capability flags false.
- Preserve blockers where the drift report only contains aggregate counts or sampled details.

## Acceptance Criteria

- The source-expansion queue lists the 14 two-store missing global-code candidates and their identity risks.
- The stale-current-price queue lists the 4 imported selected-store current prices missing from latest staging when all details are present.
- Store-price refresh signals are exposed from reason counts, and missing row detail is marked blocked rather than inferred.
- Tests cover complete and count-only queue inputs.

## Exclusions

- No DB reads or writes.
- No canonical/source imports.
- No store-price refresh writes.
- No alias activation or runtime matching changes.
- No fuzzy matching.
- No OCR/browser/live-proof promotion.
