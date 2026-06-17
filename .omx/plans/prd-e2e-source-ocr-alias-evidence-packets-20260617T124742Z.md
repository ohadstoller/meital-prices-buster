# PRD: E2E Source/OCR/Alias Evidence Packets

## Decision

Implement one fail-closed evidence packet report that aggregates current Railway source-connection status, source-import readiness, OCR benchmark labeling readiness, alias/evaluator prep, and MVP E2E promotion queue into a concrete next-work handoff.

This is the correct next slice because the current strict gates show no safe DB import candidate and no OCR benchmark acceptance. The work should make that state explicit and executable for the next source-review/import slice without pretending the gates are clear.

## Scope

- Add a read-only CLI report under `web/scripts/backend-readiness/`.
- Add a package script.
- Add static/CLI tests.
- Generate JSON and Markdown evidence under `docs/data/`.
- Update `docs/STATUS.md`.
- Verify Railway source connection status through CLI read-back.

## Report Contract

The report must include:

- `railway_source_connection`: connected/blocked status and read-back facts.
- `source_review_packets`:
  - already-seeded two-chain source packets;
  - one-chain-only official-source packets;
  - strict import candidate packets, expected to be 0 unless current source readiness changes.
- `ocr_benchmark_labeling_packet`:
  - target receipt count;
  - current usable/labeled counts;
  - feed permission false;
  - next labels needed.
- `alias_source_review_packets`:
  - review-only candidates;
  - source/OCR/evaluator blockers;
  - no activation/runtime permission.
- `controlled_import_eligibility`:
  - false unless strict import candidates exist and OCR/source/evaluator gates are ready.
- `capability_flags`:
  all DB/import/alias/fuzzy/OCR-feed/live-proof flags false in current state.

## Acceptance Criteria

- CLI exits 0 and emits valid JSON.
- Current evidence produces blocked-valid status with 0 controlled import candidates.
- Already-seeded and one-chain official-source rows are visible as review packets.
- OCR benchmark labeling remains blocked because 0 usable labeled receipts are present.
- Alias candidate remains review-only and cannot activate.
- Tests prove no false capability flags are set.
- Status/docs link to the generated packet.

## Exclusions

- No DB writes/imports.
- No SQL/migrations.
- No source downloads beyond existing reports.
- No OCR provider execution.
- No frontend/API changes.
- No runtime matching or alias activation.
- No broad fuzzy matching.
- No package dependency changes.
- No Railway service mutation except read-back/deploy verification if code changes are shipped.

## Verification

- `node --check` for the new CLI.
- Targeted Vitest for the report.
- Relevant existing readiness CLI tests.
- `pnpm --dir web exec tsc --noEmit`.
- `pnpm --dir web test`.
- `pnpm --dir web lint`.
- Live smoke after deploy if a deploy occurs.
