# Receipt Intake Normalization Pivot Context

## Task Statement

Pivot the MVP from controlled receipt matching toward a first-class receipt intake normalization layer. The two approved stores remain the comparison/source-price stores only; uploaded receipts may come from other supermarkets and layouts.

## Desired Outcome

Before matching, OCR output must become normalized receipt row candidates with stable counters and warnings. Matching should consume those rows and stay fail-closed for exact code, private/source-code context, guarded name/package candidates, and customer-facing cheaper cards.

## Known Evidence

- Live Railway commit `f9f5b3d` accepted only one row from the clean Shufersal Online canary receipt even though Google Vision extracted many visible product codes/names.
- Current WIP proves row survival can improve on that canary, but the implementation is Shufersal-specific and must not ship as the architectural solution.
- Runtime matcher WIP adds `blocked_columnar_price`, which remains aligned with fail-closed truthfulness for uncertain reconstructed column prices.
- Existing selected-store catalog/runtime work remains useful as the comparison/search substrate after intake produces rows.

## Constraints

- Do not deploy or claim MVP completion until the pivot is incorporated and verified.
- Preserve unrelated dirty/untracked files.
- Keep diffs scoped and reversible.
- Do not manually enter receipt codes as production truth.
- Do not enable broad fuzzy matching to compensate for intake failures.
- Do not weaken customer-facing cheaper-card evidence.
- Use sanitized fixture identifiers in committed docs/artifacts; no raw local image paths.

## Unknowns / Open Questions

- How much Google Vision geometry is already exposed by the current OCR adapter.
- Whether the first implementation slice should fully wire provider geometry or start with a generic text-block normalizer that can accept geometry once exposed.
- Which additional local layouts have enough sanitized OCR text to be used as regression fixtures in this slice.

## Likely Touchpoints

- `web/src/lib/server/ocr/parse-hebrew-receipt.ts`
- `web/src/lib/server/ocr/__tests__/parse-hebrew-receipt.test.ts`
- New receipt-intake normalization module under `web/src/lib/server/ocr/`
- `web/src/lib/backend/runtime-matcher.ts`
- `docs/STATUS.md`
- `docs/data/*receipt-intake*`
