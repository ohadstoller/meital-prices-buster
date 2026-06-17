# Backend OCR / Source Review Next Batch Strict Plan - 2026-06-17

## Goal

Move the next MVP evidence gates forward without weakening source-of-truth safety:

1. Refresh Railway auth and deployment/source status.
2. Compute OCR/parser benchmark metrics from the 10 labeled redacted benchmark candidates.
3. Decide the proof-store scope for broader source-identity code `7290000189192`.
4. Run controlled import/evaluator/live-smoke only if strict candidates exist.
5. Prepare an alias/source-review packet from OCR labels and broader source evidence.

## Guardrails

- Do not import or write DB rows unless `strict_import_candidate_count > 0`.
- Do not activate aliases or fuzzy matching.
- Do not let OCR output feed runtime matching unless metrics pass and a separate strict acceptance gate allows it.
- Keep selected proof-store price/source evidence required before live comparison.
- Keep `7290000189192` blocked if cross-chain package/unit evidence conflicts or selected proof-store evidence is incomplete.

## Acceptance

- Railway auth is refreshed or the remaining auth/source blocker is documented.
- OCR metrics report emits deterministic JSON and keeps runtime-feed flags false.
- Proof-store decision records whether to keep current proof stores, inspect selected stores further, or widen proof scope later.
- Alias/source-review packet exposes review rows without activation permissions.
- Docs/status identify what is now done and what remains blocked.
