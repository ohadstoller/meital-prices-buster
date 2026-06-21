# VLM Structured Intake + Identity Index Pivot Context

## Task Statement

Update the MVP path after the side-review VLM experiment. The scan path should pivot from layout-specific parser repair toward generic structured receipt intake using a VLM, with strict validation before matching.

## Desired Outcome

The next implementation slice should add diagnostic VLM structured intake behind an explicit feature flag and cached-output replay. It should not blindly replace the current Google Vision/parser path. It should produce normalized row candidates, validate them, then pass only accepted rows to the existing fail-closed matching stages.

## Current Evidence

- VLM side experiment path: `web/experiments/vlm-receipt-intake/`.
- VLM canary report: `web/experiments/vlm-receipt-intake/output/shufersal-online-85900705011-page1.json`.
- The side checkpoint reports 35 candidate rows, 27 accepted product rows, and 8 rejected rows.
- The local artifact summary reports 27 accepted rows and 27 rows with comparable unit-price evidence.
- Current matcher output from those accepted rows: 0 cheaper findings, 7 located-but-not-cheaper, 20 no-safe-match.
- Canonical identity experiment path: `web/experiments/canonical-identity-index/`.
- On the 20 no-safe-match rows: 20/20 candidate retrieval, 0 active-runtime safe, 1 needs review, 19 blocked.
- On all 27 accepted VLM rows: 27/27 candidate retrieval, 2 active-runtime safe, 3 needs review, 22 blocked.

## Updated Interpretation

There are now three separate blockers:

1. Receipt intake: VLM structured intake can improve row survival, but is not integrated yet.
2. Identity/alias: candidate retrieval is strong, but most candidates are not safe to activate.
3. Source coverage: the current DB/source files do not yet represent a broad official identity corpus.

## Constraints

- Do not print, document, or commit the local OpenAI API key.
- Keep VLM calls bounded; prefer cached/saved outputs for tests.
- Do not write DB truth rows.
- Do not activate aliases.
- Do not enable broad/default fuzzy customer matching.
- Do not claim arbitrary Hebrew receipt support.
- Preserve unrelated dirty/untracked files.

## Likely Touchpoints

- `web/experiments/vlm-receipt-intake/` as diagnostic reference only.
- `web/src/lib/server/ocr/*` for a future feature-flagged intake adapter/replay path.
- `web/src/lib/backend/runtime-matcher.ts` and scan diagnostics for stage counters.
- `docs/data/vlm-structured-intake-canonical-identity-pivot-2026-06-21.*`.
- `docs/STATUS.md`.

## Next Concrete Slice

Implement diagnostic VLM structured-intake replay:

1. Add a disabled-by-default feature flag.
2. Replay a cached VLM canary output without provider calls in tests.
3. Validate rows into the normalized receipt-row contract.
4. Emit counters for extracted, validated, candidate-found, canonical-accepted, price-comparable, cheaper/not-cheaper, and unmatched stages.
5. Keep customer output fail-closed and existing Google Vision/parser fallback intact.

## Implementation Checkpoint

The diagnostic replay slice is implemented in `web/src/lib/server/ocr/vlm-structured-intake.ts` and `web/scripts/ocr/vlm-structured-intake-replay.ts`. Evidence is captured in `docs/data/vlm-structured-intake-replay-shufersal-online-2026-06-21.md` and `.json`.

The cached Shufersal Online replay now reports 27 validated rows, 7 located-but-not-cheaper rows, 20 true unmatched rows, and 0 customer-facing cheaper rows. The replay remains disabled by default and diagnostic-only.

## Next Concrete Slice After Replay

Build the canonical identity-index diagnostic over accepted VLM rows:

1. Read accepted VLM rows from cached replay artifacts.
2. Query/precompute official source-backed identity candidates.
3. Assign fail-closed statuses: `active_runtime`, `needs_review`, `blocked_ambiguous`.
4. Emit per-row blockers for ambiguity, quantity/variant/percent conflicts, and missing source coverage.
5. Do not write DB truth rows, activate aliases, or enable broad runtime fuzzy matching.

## Identity-Index Diagnostic Checkpoint

The first tracked identity-index diagnostic is implemented in `web/src/lib/product-identity/canonical-identity-index.ts` and `web/scripts/product-identity/canonical-identity-index-diagnostic-report.ts`. Evidence is captured in `docs/data/canonical-identity-index-vlm-shufersal-online-2026-06-21.md` and `.json`.

The Shufersal Online accepted VLM rows now show 27/27 candidate retrieval from the official identity corpus, but only 2 rows are `active_runtime`, 3 are `needs_review`, and 22 are `blocked_ambiguous`. The dominant blocker is `ambiguous_top_candidate`.

## Next Concrete Slice After Identity Diagnostic

Improve identity-index candidate quality and evaluator coverage:

1. Add guardrail/evaluator cases for the 2 `active_runtime` rows, the 3 `needs_review` rows, and representative ambiguous/quantity/variant/percent blockers.
2. Improve package/quantity/name-signal normalization only when evaluator cases prove fewer false blocks without creating false positives.
3. Keep runtime broad fuzzy disabled.
4. Do not promote customer-facing matches until evaluator and local/live smoke pass.
