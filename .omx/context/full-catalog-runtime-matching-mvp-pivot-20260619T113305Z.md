# Context Snapshot - Full Catalog Runtime Matching MVP Pivot

## Task Statement

Pivot the remaining Meital MVP plan from narrow per-product alias/source-review gates toward a full selected-store catalog runtime matching path.

## Desired Outcome

Create a short design/spec update and a ralplan-style implementation rewrite for the remaining MVP tasks so the team can move faster toward:

receipt image -> OCR -> parser -> exact-code or high-confidence name/package match -> official selected-store prices -> frontend cheaper-evidence display.

## Known Facts

- `docs/STATUS.md` is the active project status source.
- The app is live on Railway, but authenticated Railway CLI/API readback has been unreliable.
- Selected-store Shufersal/Rami Levy catalog expansion is already documented as complete.
- Status reports about 1,593 canonical products, 3,185 source products, 1,593 inactive barcode aliases, 4 approved active alias rows, and 3,200 store prices.
- Current local/live OCR proof still reports 1 cheaper finding and 7 unmatched or filtered rows after the unit-price normalization fix.
- Runtime fuzzy matching remains disabled.
- The user does not want human per-product review.

## Constraints

- Prefer missing matches over false cheaper claims.
- Do not manually enter receipt codes as production truth.
- Do not persist fuzzy matches as aliases automatically.
- Do not claim arbitrary Hebrew receipt support.
- Do not clear broad live-proof gates unless evaluator and browser smoke prove it.
- Keep unrelated dirty files untouched.

## Unknowns

- Exact current Railway auth state.
- Whether the deployed DB can be read directly from this local shell without fresh credentials.
- How many current receipt OCR rows will clear high-confidence runtime matching once the scorer is implemented.

## Likely Codebase Touchpoints

- `docs/STATUS.md`
- `docs/superpowers/specs/`
- `.omx/plans/`
- `web/src/lib/backend/`
- `web/src/lib/product-identity/`
- `web/src/lib/server/ocr/`
- `web/e2e/`
- `web/scripts/db/`
