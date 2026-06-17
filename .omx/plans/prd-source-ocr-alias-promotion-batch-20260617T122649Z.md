# PRD: Source/OCR/Alias Promotion Queue Batch

## Decision

Use one Strict batch plan for broader source coverage, OCR benchmark readiness, alias/evaluator prep, and controlled promotion decisions. Keep Railway GitHub auto-deploy as a separate Standard/Infra lane because it depends on Railway/GitHub auth rather than application logic.

## Drivers

- The current controlled E2E proof works for a narrow receipt fixture, but arbitrary Hebrew receipt proof remains blocked.
- Source evidence is the gate before DB imports; OCR and aliases cannot compensate for missing official source rows.
- False-positive risk is more damaging than missed matches, so every promotion must fail closed.
- The user wants faster OMX process: one batch plan for connected tasks, not one ralplan per tiny report.

## Scope

1. Verify/document Railway GitHub source connection status.
2. Add a read-only promotion queue report that consumes current source-import readiness, OCR benchmark readiness, alias prep, and live-smoke evidence.
3. Make capability flags and blockers explicit for:
   - broader source inspection,
   - DB/source/store-price import,
   - OCR benchmark feed eligibility,
   - alias review/evaluator readiness,
   - runtime alias/fuzzy matching,
   - live proof expansion.
4. Add focused tests proving the queue stays blocked with current evidence.
5. Update `docs/STATUS.md` and related evidence docs.

## Out Of Scope

- DB writes, migrations, seed imports, store-price imports, or destructive reset tests.
- OCR provider benchmark acceptance or provider selection.
- Activating aliases or enabling runtime fuzzy matching.
- Frontend/API runtime changes.
- Manually entering products/codes into DB fixtures.
- Claiming arbitrary Hebrew receipt proof.

## Acceptance Criteria

- Railway status is checked and docs say whether `source.repo` is connected.
- A generated JSON artifact summarizes the current promotion queue and all unsafe capability flags are false.
- The report exits successfully in blocked-valid mode with current artifacts.
- Tests fail if current blocked gates are accidentally marked promotable.
- Existing controlled live smoke still passes.
- Docs/status point to the new artifact and next lane.

## ADR

- **Chosen:** Read-only promotion queue over existing evidence artifacts.
- **Rejected:** Importing broader rows now, because the selected-store import-readiness artifact has 0 new safe candidates.
- **Rejected:** Activating the one alias candidate now, because OCR benchmark and source/evaluator gates remain blocked.
- **Consequence:** Progress is evidence quality and automation, not catalog size expansion in this slice.

## Verification

- Targeted Vitest coverage for the new report.
- JSON generation + `jq empty`.
- `tsc --noEmit`, full `pnpm --dir web test`, `pnpm --dir web lint`.
- Live Railway smoke with exact controlled counts.
