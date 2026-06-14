# Context: Backend Receipt Input Acceptance Scaffold

Created: 2026-06-14T16:24:43Z

## Task Statement

Plan and implement the next backend receipt-input acceptance scaffold for the existing local receipt image corpus. Keep it DB-independent and do not accept receipt evidence yet.

## Desired Outcome

Create a machine-readable scaffold that maps four local test-only receipt surrogate candidates to the four locked MVP receipt placeholders while preserving all current blockers. The scaffold must make future accepted real/manual receipt input work easier without treating local images as matching-demo, OCR benchmark, evaluator, live-proof, source-resolution, DB/import, API/frontend, or Railway evidence.

## Known Facts

- `receipts/` is ignored by git and raw receipt images must not be committed.
- Current committed surrogate artifact has 5 local image surrogates:
  - 2 Shufersal local surrogates.
  - 1 unknown/other-chain local surrogate.
  - 2 Rami Levy local surrogates.
- Official MVP placeholders remain four rows: two Shufersal and two Rami Levy.
- Existing receipt contract requires 12-20 lines, at least 8 canonical overlaps, near-miss pressure, privacy/redaction review, and human review before acceptance.
- Existing source-resolution receipt inputs remain missing-only and must stay unchanged.

## Constraints

- Do not commit raw image files, raw paths, filenames, hashes, dimensions, EXIF, OCR output, or provider output.
- Do not update source-resolution evidence/schema, DB migrations, import scripts, OCR providers, API/frontend, Railway, runtime matching, seed data, or evaluator readiness.
- Do not generate manual-demo receipt lines.
- Treat existing local images as acceptance candidates only, not accepted evidence.
- Exclude the unknown/other-chain surrogate from the four-placeholder scaffold.

## Unknowns

- Whether future accepted inputs will be real redacted receipt images or user-provided manual-demo lines.
- Whether the existing local Shufersal/Rami receipts can ever pass proof-store/privacy/line-overlap gates; current state says no.

## Likely Touchpoints

- `docs/data/mvp-receipt-input-acceptance-scaffold.json`
- `docs/data/mvp-receipt-input-acceptance-scaffold.schema.json`
- `web/src/lib/backend-readiness/receipt-input-acceptance-scaffold.ts`
- `web/scripts/backend-readiness/receipt-input-acceptance-scaffold-report.ts`
- `web/src/lib/backend-readiness/types.ts`
- `web/src/lib/backend-readiness/index.ts`
- `web/src/lib/backend-readiness/__tests__/receipt-input-acceptance-scaffold*.test.ts`
- `docs/STATUS.md`
