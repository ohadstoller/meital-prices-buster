# Runtime Comparison Scope Policy Context

## Task

Make runtime comparison scope explicit after the local expanded-catalog smoke showed cheaper rows from broader proof stores.

## Desired Outcome

The app should keep matching conservatively, but API evidence and docs should make clear whether current comparisons use:

- only the originally locked selected stores, or
- the broader approved evidence store set currently imported into the DB.

## Known Facts

- Local expanded-catalog smoke passed with 3 matched / 4 unmatched.
- Two matched cheaper rows came from broader Rami Levy proof stores `001` and `005`.
- The current runtime catalog repository filters by chain, not by the original selected store refs.
- User intent favors finding at least one cheaper evidence-backed match somewhere in the available DB over forcing a two-store-only scope.
- Fuzzy/runtime candidate matching remains disabled.

## Constraints

- Do not change matching aggressiveness.
- Do not import/write DB truth.
- Do not activate aliases.
- Do not enable fuzzy matching.
- Do not claim arbitrary receipt support.
- Keep UI copy honest and neutral.

## Likely Touchpoints

- `web/src/types/api.ts`
- `web/src/lib/backend/runtime-matcher.ts`
- `web/src/lib/backend/__tests__/runtime-matcher.test.ts`
- `web/scripts/smoke/live-railway-smoke.mjs`
- `docs/STATUS.md`
- `docs/data/local-expanded-catalog-ocr-browser-smoke-2026-06-19.md`
