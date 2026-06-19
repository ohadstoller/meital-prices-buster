# Local Expanded-Catalog OCR Browser Smoke Context

## Task

Run the next strict local mocks-off OCR/API/browser E2E diagnostic against the expanded selected-store catalog-search local database.

## Desired Outcome

Prove, or fail closed, whether the expanded local imported catalog improves the current receipt upload flow:

receipt image upload -> Google Vision OCR -> Hebrew receipt parser -> exact-code lookup against expanded local DB -> cheaper-only evidence -> UI matched/unmatched display -> share PNG.

## Known Evidence

- Expanded-catalog readiness is valid but blocked for release use in `docs/data/expanded-catalog-readiness-2026-06-19.json`.
- The local expanded database target is `postgresql:///meital_runtime_candidate_e2e_20260619_2008`.
- The readiness report pins staging snapshot `11` / `2026-06-19`.
- Runtime exact-code diagnostic is allowed only locally; broad runtime exact-code release use remains blocked.
- Active aliases and fuzzy/runtime candidate matching are not part of this smoke.
- Railway CLI auth is currently usable through `.secrets/railway.env`; do not print secrets.

## Constraints

- Do not write canonical/source/alias/store-price DB truth.
- Do not activate aliases.
- Do not enable fuzzy/runtime candidate matching.
- Do not claim arbitrary Hebrew receipt support.
- Do not clear `releaseGateCleared=false` from the readiness artifact.
- Use the ignored local receipt fixture only as a smoke input.
- Keep unrelated dirty files untouched.

## Likely Touchpoints

- `web/scripts/smoke/live-railway-smoke.mjs`
- `web/src/app/api/scan/route.ts`
- `web/src/lib/server/mvp-catalog-repository.ts`
- `docs/STATUS.md`
- `docs/data/expanded-catalog-readiness-2026-06-19.json`
- New smoke evidence under `docs/data/`

## Unknowns

- Whether local Google Vision credentials can be injected from Railway without exposing secrets.
- Whether the local expanded DB still exists and is reachable.
- Whether the current OCR/parser output overlaps enough exact codes to increase cheaper findings beyond the current public proof.
