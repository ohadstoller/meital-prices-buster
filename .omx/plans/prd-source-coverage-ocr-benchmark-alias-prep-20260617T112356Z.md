# PRD: Source Coverage, OCR Benchmark, Alias Evaluator Prep

## Scope

Implement the next fail-closed backend/OCR/matching preparation batch after the controlled deployed E2E proof.

This batch covers:

1. Broader official source coverage implementation as read-only planning/reporting evidence.
2. OCR benchmark runner support for the committed ground-truth template/schema.
3. Alias candidate review and evaluator preparation that cannot activate aliases or runtime fuzzy matching.

## Current Evidence

- Live deployed UI proof exists for one ignored Rami Levy receipt fixture: upload -> Google Vision OCR -> parser -> 2 exact DB matches / 7 unmatched -> share.
- Current selected-store source readiness reports 0 new safe import candidates for the locked proof stores.
- OCR output remains test-only and benchmark-blocked.
- Active aliases and fuzzy matching remain disabled.

## Requirements

- Keep all new source coverage work read-only unless official source evidence and later strict import plans approve writes.
- Do not manually type receipt codes into DB fixtures or production tables.
- Add a reusable benchmark validation/reporting path for `docs/data/ocr-benchmark-ground-truth-template.json`.
- Benchmark runner must preserve privacy boundaries: no raw images, raw OCR payloads, local paths, or secrets committed.
- Add or update reports so future consumers can see:
  - whether broader source coverage can proceed,
  - whether OCR ground truth is label-ready,
  - whether aliases remain review-only and evaluator-blocked.
- Keep capability flags false for OCR acceptance, alias activation, fuzzy matching, DB writes/imports, and broad live proof.

## Exclusions

- No DB writes.
- No store-price import.
- No runtime fuzzy matching.
- No alias activation.
- No OCR provider benchmark acceptance.
- No production claim for arbitrary Hebrew receipts.
- No frontend feature changes beyond the reusable smoke command already handled in the adjacent Standard lane.
- No Railway destructive changes.

## Acceptance Criteria

- New/updated CLI commands exit 0 and emit parseable JSON.
- Reports are deterministic enough for docs/status evidence.
- Capability flags remain fail-closed.
- Tests cover:
  - empty template validation,
  - no-label benchmark blocked status,
  - source coverage strategy/report semantics,
  - alias/evaluator prep remains non-promotional.
- `docs/STATUS.md` documents what is complete and what remains blocked.

## Implementation Notes

- Prefer extending existing report patterns under `web/scripts/ocr/**` and `web/scripts/product-identity/**`.
- Reuse current artifacts:
  - `docs/data/broader-source-coverage-strategy-2026-06-17.md`
  - `docs/data/ocr-benchmark-ground-truth-template.json`
  - `docs/data/ocr-benchmark-ground-truth-template.schema.json`
  - `docs/data/receipt-source-import-readiness-2026-06-17.json`
  - `docs/data/offline-alias-candidates-2026-06-17.json`
- Any source expansion outcome must remain evidence-only until a later strict import plan.
