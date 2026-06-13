# PRD: Backend Barcode Blocker Resolution Artifact

## Decision

Add a DB-independent barcode blocker resolution report and docs artifact that turns existing barcode replacement evidence into an explicit blocked-valid handoff. The report explains which barcode-positive cases have non-live replacements, which remain unresolved, and why none may be activated or promoted.

## Principles

- Treat barcode replacement evidence as review input, not runtime alias proof.
- Reuse existing source-resolution and gold-set artifacts as facts.
- Fail closed on missing, duplicate, promoted, or inconsistent barcode evidence.
- Keep the output deterministic without DB, import, OCR, API/frontend, Railway, downloads, or runtime matching.
- Preserve `ready_for_evaluator=false`, `ready_for_live_proof=false`, `auto_accept_allowed=false`, and inactive alias semantics.

## Decision Drivers

1. The evaluator-ready gate is blocked partly on barcode placeholders being resolved or scoped.
2. Six barcode cases have useful non-live evidence, but two remain unresolved and partial cases need explicit safe handling.
3. Future alias/import/evaluator work needs a narrow machine-checkable handoff instead of reading narrative evidence.

## Scope

- Add a pure report builder under `web/src/lib/product-identity/**`.
- Load and validate:
  - `docs/data/mvp-source-resolution-evidence.json`
  - `docs/data/mvp-gold-set.json`
  - current static source-of-truth fixture/index
- Emit a report with:
  - current status
  - 8 case rows
  - replacement status buckets
  - per-case source evidence refs and blockers
  - literal false capability flags
  - fail-closed invalid reasons and exit policy
- Add a CLI under `web/scripts/product-identity/`.
- Add focused unit and CLI tests.
- Add `docs/data/mvp-barcode-blocker-resolution.md`.
- Update `docs/STATUS.md` only for this implementation reality.

## Out Of Scope

- Replacing the unresolved `GC-B04`/`GC-B06` placeholders with new evidence.
- Promoting partial one-chain evidence to runtime proof.
- Activating product aliases, changing seed/import payloads, editing DB migrations, scraping/downloading source files, DB writes, OCR, API/frontend changes, Railway/deployment work, or frontend mock changes.
- Editing `docs/data/mvp-gold-set.json` readiness fields.

## Alternatives / Rejected Options

- Edit the gold set directly: rejected because no human review/evaluator/live-proof gate has cleared.
- Activate inactive barcode aliases from the seed fixture: rejected because the fixture explicitly marks aliases inactive and not runtime proof.
- Treat partial one-chain barcode evidence as resolved: rejected because the MVP preference is false negatives over false matches and partial cases still need review.
- Keep this as docs-only: rejected because future gates need a typed, CLI-smokable, fail-closed contract.

## Report Contract

Status values:

- `blocked_barcode_blocker_resolution`
- `invalid_barcode_blocker_resolution`

Current expected status: `blocked_barcode_blocker_resolution`.

Aggregate permission fields must be literal false:

- `mayActivateAliases`
- `mayMatchRuntime`
- `mayPromoteGoldSet`
- `mayPromoteLiveProof`
- `maySeedDb`
- `mayRunImport`
- `mayRunOcr`
- `mayUseApiOrFrontend`
- `mayUseRailway`

Current expected totals:

- 8 barcode cases
- 3 resolved from accepted two-store source evidence: `GC-B01`, `GC-B03`, `GC-B08`
- 3 partially resolved from one-chain non-live evidence: `GC-B02`, `GC-B05`, `GC-B07`
- 2 unresolved and placeholder-retained: `GC-B04`, `GC-B06`
- 0 live-proof-allowed rows
- 0 alias-activation-ready rows
- 0 evaluator-ready rows

## Acceptance Criteria

- CLI emits deterministic blocked-valid JSON with exit code 0 for current artifacts.
- Every report row maps to exactly one `barcode_positive` gold-set case.
- The same 8 case IDs appear in the source-resolution `barcode_replacements` and gold-set artifact.
- Placeholder and resolved source item codes are not conflated.
- Every row has `liveProofAllowed=false`, `aliasActivationAllowed=false`, `runtimeMatchAllowed=false`, and `evaluatorPromotionAllowed=false`.
- `GC-B04` and `GC-B06` are explicitly unresolved.
- Promoted flags, missing barcode cases, duplicate barcode cases, status/totals drift, and inconsistent source/gold-set IDs produce invalid JSON with exit code 1.
- Tests prove no DB/OCR/API/frontend/network/matcher/Railway/import surfaces are introduced.

## Handoff

Use Ralph for a single-owner implementation. Verify with targeted barcode blocker tests, CLI smoke, full `pnpm --dir web test`, typecheck, lint, and diff checks. Then run code review, GitHub review-comment check, fix actionable findings, commit, and push.
