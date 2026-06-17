# Source/OCR/Alias Promotion Batch Context - 2026-06-17T12:26:49Z

## Task Statement

Handle the next MVP backend/OCR/matching batch using the agreed OMX lanes: Railway GitHub source connection as Standard/Infra, then a Strict batch for broader official source evidence, OCR benchmark readiness, alias review/evaluator prep, and any controlled import/evaluator/live-smoke promotion that is proven safe.

## Desired Outcome

- Verify whether the client-owned Railway `web` service can be connected to GitHub auto-deploy from this environment.
- Preserve a machine-readable, fail-closed promotion queue across source evidence, OCR benchmark readiness, alias review, DB import permission, evaluator readiness, and live proof promotion.
- Update status/docs and tests so the next implementation lane is obvious.

## Known Facts / Evidence

- `railway status --json` reports project `Meital`, service `web`, deployment `c1886673-299e-4fa1-8345-31a3a2b45940`, public URL `https://web-production-f564a.up.railway.app`, and `source.repo = null`.
- Railway CLI is logged in as `manager@studiohess.org`; current CLI help exposes `environment edit` config updates but no dedicated service source-connect command.
- Official Railway docs describe GitHub source connection through Service settings or the Public API `serviceConnect` operation.
- `docs/data/receipt-source-import-readiness-2026-06-17.json` reports `new_import_candidate_count = 0` and all DB/import/live-proof flags false.
- `docs/data/ocr-benchmark-ground-truth-report-2026-06-17.json` reports 0 usable redacted benchmark receipts and all OCR/runtime-feed flags false.
- `docs/data/alias-evaluator-prep-2026-06-17.json` reports 1 review-only alias candidate and all runtime/DB/live-proof flags false.
- Reusable live smoke already proves the controlled deployed flow with 2 matched products and 7 unmatched rows for the ignored local Rami Levy fixture.

## Constraints

- Do not manually type products or receipt codes into production tables.
- Do not import source rows or store prices unless official source evidence is sufficient.
- Do not activate aliases, fuzzy matching, OCR benchmark acceptance, or broad live proof in this batch.
- Do not stage unrelated pre-existing dirty docs/archive files.
- Commit messages must follow the Lore protocol and include the OmX co-author trailer.

## Unknowns / Open Questions

- Whether Railway dashboard/GitHub authorization is available through this Codex App surface.
- Whether a Railway API token can be safely made available for `serviceConnect`; current helper reports no token.
- Whether broader official sources outside the selected proof stores can yield safe two-chain candidates without adding false-positive risk.

## Likely Codebase Touchpoints

- `docs/STATUS.md`
- `docs/data/railway-github-autodeploy-check-2026-06-17.md`
- `docs/data/*source*`, `docs/data/*ocr*`, `docs/data/*alias*`
- `web/package.json`
- `web/scripts/ocr/**`
- `web/scripts/product-identity/**`
- `web/src/lib/**/__tests__/**`
