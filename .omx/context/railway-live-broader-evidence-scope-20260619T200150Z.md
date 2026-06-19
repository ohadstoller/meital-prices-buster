# Railway Live Broader Evidence Scope Context

## Task

Decide and verify whether the Railway live app should expose the expanded local comparison scope as an approved evidence-store-set diagnostic, or remain strict selected-store-only until broader proof-store policy is accepted.

## Desired Outcome

The live app should never imply two-selected-store proof when the runtime catalog can return cheaper rows from broader proof stores. If the broader evidence-store scope is live, `/api/scan` and smoke evidence must expose `capabilityFlags.comparisonScope` with the actual chain/store counts and `releaseStatus`.

## Known Facts

- The local expanded-catalog OCR/browser smoke passes with `3` matched cheaper rows and `4` unmatched/filtered rows.
- The local runtime DB used `4` store rows; two cheaper rows came from broader Rami Levy proof stores, not only the originally locked selected store.
- The API now exposes `capabilityFlags.comparisonScope.mode=approved_evidence_store_set`, `chainCount`, `storeCount`, `includesBroaderProofStores`, and `releaseStatus=diagnostic_until_live_smoke`.
- Commit `43fbf0e` was pushed to both `codex/frontend-copy-ux` and `main`.
- Railway source/deploy auth readback has historically been flaky, but public health and smoke checks can run without Railway CLI auth.

## Constraints

- Do not write DB truth rows.
- Do not enable fuzzy matching or runtime candidates for this release check.
- Do not activate aliases.
- Do not claim arbitrary Hebrew receipt support.
- Do not clear broad live-proof gates from metadata alone.
- Preserve unrelated dirty files.

## Unknowns

- Whether Railway has deployed commit `43fbf0e` yet.
- Whether live DB/runtime data exposes the same broader evidence-store scope as local.
- Whether live smoke returns the expected `comparisonScope` shape.

## Likely Touchpoints

- `web/scripts/smoke/live-railway-smoke.mjs`
- `docs/data/`
- `docs/STATUS.md`
- Public URL: `https://web-production-f564a.up.railway.app`
