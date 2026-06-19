# PRD: Local Expanded-Catalog OCR Browser Smoke

## Decision

Run a strict local E2E diagnostic against the expanded selected-store catalog-search DB before any Railway/live release claim. The smoke may demonstrate improved exact-code coverage, but it must not promote broad live proof, aliases, fuzzy matching, or arbitrary receipt support.

## Scope

- Verify the expanded-catalog readiness artifact still passes against the local DB.
- Start a local Next server with:
  - `DATABASE_URL=postgresql:///meital_runtime_candidate_e2e_20260619_2008`
  - `NEXT_PUBLIC_ENABLE_MOCKS=false`
  - Google Vision OCR env injected from Railway web service variables, if available.
  - runtime candidate/fuzzy flags disabled.
- Run the existing smoke command against `http://127.0.0.1:3000` using `receipts/receipt-sample-20260610-05-rami-levy-long-327.jpg`.
- Capture machine-readable smoke output under `docs/data/`.
- Update `docs/STATUS.md` and evidence docs only with what the smoke proves.

## Out Of Scope

- DB writes or imports.
- Canonical/source/store-price truth changes.
- Active alias activation.
- Runtime fuzzy/name candidate matching.
- OCR parser changes unless the smoke exposes a deterministic bug that must be fixed before evidence can be trusted.
- Railway deploy or live smoke.

## Acceptance Criteria

- Readiness preflight returns `blocked_valid_expanded_catalog_readiness`.
- Health check reports DB configured, reachable, and schema ready.
- `/api/scan` attempts Google Vision OCR and returns a session id.
- Browser upload reaches `/share`.
- Share endpoint returns PNG.
- Matched products contain only strictly cheaper evidence.
- Unmatched rows remain visible and excluded from savings.
- Capability flags and blockers still communicate that this is local diagnostic proof, not broad live proof.

## Failure Semantics

- Missing OCR credentials: document as blocked, do not fake OCR.
- Missing local DB: document as blocked, do not fall back to Railway DB for this diagnostic.
- No improved match count: document honestly, keep next task focused on parser/source overlap.
- Any non-cheaper matched product: treat as a blocker and fix before accepting the smoke.

## Verification

- `pnpm --silent --dir web db:report:expanded-catalog-readiness`
- local `GET /api/health`
- local `pnpm --silent --dir web smoke:live -- --base-url http://127.0.0.1:3000 --receipt ../receipts/receipt-sample-20260610-05-rami-levy-long-327.jpg --expect-ocr --expect-live-price-comparison --browser`
- `jq empty` on generated JSON evidence
- targeted tests if code changes are needed
