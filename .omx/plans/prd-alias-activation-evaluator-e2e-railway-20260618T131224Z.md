# PRD: Alias Activation, Evaluator, E2E, and Railway Smoke

## Decision

Run one strict sequential batch for the approved Cocoa Pebbles alias activation path. Restore Railway/Postgres access first, activate only aliases already approved by `docs/data/alias-promotion-gate-cocoa-pebbles-2026-06-18.json`, then require evaluator, local E2E, deploy/live smoke, and status cleanup evidence before claiming completion.

## Scope

1. Restore a usable DB execution context through Railway CLI, Railway dashboard, or an already-configured local env. Prefer `railway run` so secrets are not written to docs or committed env files.
2. Run the existing approved alias activation script in write mode against the client-owned Railway Postgres.
3. Rerun the DB source-of-truth evaluator after activation and prove no false positives or wrong canonical matches.
4. Run local OCR/API/browser E2E with mocks disabled and a DB-backed runtime that can observe the active alias state.
5. Push/deploy and run live Railway smoke only after local evaluator and local E2E pass.
6. Update evidence docs and `docs/STATUS.md` with the actual result, including blockers if auth, DB write, evaluator, local E2E, or live deploy cannot complete.

## Explicit Exclusions

- No fuzzy matching enablement.
- No broad alias promotion.
- No canonical product, source product, seed fixture, store price, OCR model, parser, or frontend feature expansion unless directly required to verify this activation path.
- No destructive DB reset.
- No committing DB URLs, API keys, OAuth tokens, raw OCR payloads, or receipt images.
- No changes to unrelated dirty architecture/archive/tmp files.

## Required Safety Rules

- The activation input must be the approved Cocoa Pebbles gate artifact.
- The activation script must dedupe the approved source-backed candidates into the single safe normalized alias group already dry-run.
- If the DB lacks the required source products, record a blocked evidence artifact instead of inventing products or manually inserting truth rows.
- If evaluator reports non-zero false positives, wrong canonical matches, ambiguity, or unexpected blockers, stop before E2E/deploy and document the failure.
- If local E2E cannot run against the activated DB context, document the blocker and do not overclaim active-alias-backed UI behavior.

## Acceptance Criteria

- Railway/Postgres access state is documented with secret-safe evidence.
- Alias activation artifact records either successful active alias insert/update counts or a fail-closed blocker.
- Evaluator artifact after activation records zero false positives and zero wrong canonical matches, or a clear blocker.
- Local E2E artifact records the receipt upload/OCR/API/browser/share path with active-alias state visible or a clear blocker.
- Live smoke/deploy artifact records the Railway deployment and smoke result, but only if previous strict gates pass.
- `docs/STATUS.md` names the exact current state: active alias rows count, evaluator result, local E2E result, live deploy result, and remaining blockers.

## Handoff

Use Ralph-style sequential execution. Commit and push only files owned by this slice plus generated evidence. Leave pre-existing unrelated dirty files unstaged.

## Completion Evidence

- Railway CLI auth and project context were restored for the client-owned `Meital` project.
- The approved Cocoa Pebbles activation wrote/updated only the approved source-backed receipt-name aliases.
- The live DB evaluator rerun exits 0 in blocked-valid mode with `activeAliasProof.status=verified_approved_active_aliases`, `activeAliasMatchingReady=true`, `falsePositives=0`, and `wrongCanonicalMatches=0`.
- Local mocks-off OCR/browser smoke passes against Railway Postgres with `activeAliasMatchingEnabled=true`, one cheaper product, seven unmatched/filtered rows, chat-step, share PNG, and browser upload -> share.
- A direct local API smoke proves a code-less receipt line can match through `matchType=active_alias`.
- Railway deployment `41ed47ad-c2ce-409c-b233-f9802976b5b0` for commit `3dd568b` is `SUCCESS`/`RUNNING`, and the live OCR/browser smoke passes with `activeAliasMatchingEnabled=true`, one cheaper product, seven unmatched/filtered rows, chat-step, share PNG, and browser upload -> share.
- Fuzzy matching, broad alias promotion, broad source import, and arbitrary receipt live proof remain blocked.

Evidence:

- `docs/data/approved-active-alias-activation-e2e-2026-06-18.md`
- `docs/data/approved-alias-activation-cocoa-pebbles-railway-2026-06-18.json`
- `docs/data/db-source-of-truth-evaluator-after-alias-activation-2026-06-18.json`
- `docs/data/local-ocr-active-alias-browser-e2e-2026-06-18.json`
- `docs/data/local-active-alias-api-smoke-2026-06-18.json`
- `docs/data/live-active-alias-browser-e2e-2026-06-18.json`
