# PRD: Local OCR/Source E2E Debug Batch - 2026-06-17

## Objective

Improve the local proof path while Railway is unavailable: reduce OCR parser false positives, make receipt-total benchmark blockers explicit, re-run selected/broader source candidate checks, and only run controlled import/evaluator/live smoke if new strict candidates appear.

## Scope

- Keep Railway auth/deploy/source cleanup blocked until login/API token access is restored.
- Harden the Hebrew receipt parser against non-product service rows that contain source-like codes and prices.
- Update OCR benchmark metrics so receipt-total labels versus detection failures are distinguishable.
- Add only conservative expected-total labels where visible receipt evidence already exists in the sanitized benchmark worklist.
- Re-run source-import readiness and broader-source evidence reports locally as read-only candidate searches.
- Skip controlled import/evaluator if strict new candidates remain zero.
- Run local OCR/API/browser smoke only when parser/source gates improve enough to make the smoke meaningful.

## Exclusions

- No Railway deploy or source connection changes.
- No DB writes, imports, resets, alias activation, fuzzy matching, source downloads, broad scraping, or frontend behavior changes.
- No OCR acceptance or claim that arbitrary Hebrew receipts are production-ready.
- No manual product invention; source candidates must come from existing official/source evidence artifacts.

## Acceptance

- Parser unit tests prove service/shipping rows are excluded while product rows still parse.
- OCR metrics remain fail-closed and preserve all runtime-feed/import/alias/live-proof capability flags as false.
- Benchmark total blocker semantics distinguish missing labels from failed detection when labels exist.
- Source candidate reports are regenerated or verified locally and show whether strict import candidates exist.
- `docs/STATUS.md` records Railway blocked locally and the current parser/source/import/e2e gate status.
