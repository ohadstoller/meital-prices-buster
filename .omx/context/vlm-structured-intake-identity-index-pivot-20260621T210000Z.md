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
- On all 27 accepted VLM rows after the global-code, top-ranked exact-code, source-code-suffix/name-token, and quantity/unit seed fail-closed guards: 22/27 candidate retrieval, 4 active-runtime safe, 2 needs review, 16 blocked, and 5 no-candidate rows.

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

The Shufersal Online accepted VLM rows now show 22/27 candidate retrieval from the official identity corpus after valid global barcode misses, risky exact-code/name-pairing conflicts, quantity/unit-only name overlaps, top-ranked exact-code requirements, source-code-suffix plus name-token ambiguity checks, beverage variant blockers, and suffix/name clear-gap promotion rules were hardened to fail closed. 5 rows are `active_runtime`, 1 is `needs_review`, 16 are `blocked_ambiguous`, and 5 are `no_candidate`. The dominant blocker is still `ambiguous_top_candidate`, with source coverage as a secondary blocker for valid global-code misses.

## Next Concrete Slice After Identity Diagnostic

Improve identity-index candidate quality and evaluator coverage:

1. Add guardrail/evaluator cases for the `active_runtime` rows, the `needs_review` rows, and representative ambiguous/quantity/variant/percent blockers.
2. Improve package/quantity/name-signal normalization only when evaluator cases prove fewer false blocks without creating false positives.
3. Keep runtime broad fuzzy disabled.
4. Do not promote customer-facing matches until evaluator and local/live smoke pass.

## Identity-Index Evaluator Checkpoint

The evaluator slice is implemented in `web/src/lib/product-identity/canonical-identity-index-evaluator.ts` and `web/scripts/product-identity/canonical-identity-index-evaluator-report.ts`. Evidence is captured in `docs/data/canonical-identity-index-evaluator-vlm-shufersal-online-2026-06-21.md` and `.json`.

The Shufersal Online accepted VLM rows now pass the diagnostic evaluator with 27 cases, 5 active-runtime candidates, 22 blocked non-promotable rows, 0 false positives, 0 active rows with blockers, and 0 missing selected active rows. Capability remains deliberately narrow: `mayPromoteIdentityIndexDiagnosticLookupRows=true`, while customer-facing promotion, alias activation, broad fuzzy matching, and DB writes remain false.

## Next Concrete Slice After Evaluator

First run an identity-only source expansion experiment before changing customer-facing runtime behavior:

1. Use the same accepted cached Shufersal Online VLM rows, and include Rami Levy canary rows only if a usable cached artifact already exists.
2. Establish a baseline from the current DB/source identity rows.
3. Build an expanded identity-only corpus from official Shufersal/Rami Levy catalog files, especially Shufersal Online/current broader `PriceFull` rows.
4. Re-run the identity-index diagnostic against the expanded identity-only corpus.
5. Emit a delta report for candidate-found rows, `active_runtime`, `needs_review`, blocked counts, blocker reasons, improved rows, rows that became worse/newly ambiguous, and identity-resolution buckets: `official_identity_row_resolved`, `app_canonical_product_resolved`, and `price_comparable`.

The experiment must not write DB truth rows, activate aliases, enable broad/default fuzzy runtime matching, promote customer-facing matches, or expand comparison-price scope. Broader official rows are identity evidence only; approved MVP comparison stores remain the only customer-facing price comparison corpus.

Success requires at least `5` previously blocked rows, or at least `20%` of previously blocked rows, whichever is lower, to improve into safe diagnostic lookup or review status, with `0` active rows with blockers, `0` synthetic identity-only rows counted as app-canonical readiness, `0` customer-facing price-comparability claims from identity-only rows, `0` worsened rows, and `0` newly ambiguous rows.

If the experiment succeeds, productionize an identity-only source expansion layer/import path as a separate slice. If it does not, document that source expansion alone is insufficient and continue with the MVP readiness decision rather than starting speculative work.

## Identity-Only Source Expansion Experiment Checkpoint

The diagnostic experiment is implemented in `web/src/lib/product-identity/identity-only-source-expansion-experiment.ts` and `web/scripts/product-identity/identity-only-source-expansion-experiment-report.ts`. Evidence is captured in `docs/data/identity-only-source-expansion-experiment-vlm-shufersal-online-2026-06-21.md` and `.json`.

The Shufersal Online accepted VLM rows were tested against the baseline DB identity corpus plus the available official identity-only staging evidence from `docs/data/official-catalog-staging-row-bearing-2026-06-18.json`. The experiment added 11 identity-only rows, but active-runtime stayed 5, needs-review stayed 1, blocked stayed 16, no-candidate stayed 5, and improved rows stayed 0. A fuller selected-store staging stress check added 13,026 synthetic identity-only rows but improved 0 rows, worsened 6 rows, and created 6 newly ambiguous rows. The experiments did not meet the safe-lift threshold and must not be productionized.

Current readiness decision: `not_ready_blocked_by_identity_alias`, recorded in `docs/data/mvp-readiness-decision-2026-06-21.json`.

## Runtime Diagnostic Lookup Checkpoint

The flagged runtime diagnostic lookup slice is implemented in `web/src/lib/backend/runtime-matcher.ts` and `/api/scan` env wiring. Evidence is captured in `docs/data/canonical-identity-runtime-diagnostic-lookup-2026-06-21.md` and `.json`.

Evaluator-passed identity-index rows can now be surfaced only when both `CANONICAL_IDENTITY_DIAGNOSTIC_LOOKUP_ENABLED=true` and `CANONICAL_IDENTITY_DIAGNOSTIC_LOOKUP_ACCEPTED=true` are set. The API emits `found_identity_diagnostic_only` diagnostics and `matched_identity_index_diagnostic_only` unmatched rows, while `products` stays empty for diagnostic-only hits.

Next concrete release-gate slice: run local OCR/API/browser smoke with the diagnostic identity lookup flag enabled, verify the diagnostic rows are visible but not customer-facing cheaper cards, and keep the readiness decision as `not_ready_blocked_by_identity_alias` unless live/local evidence proves a customer-facing gate can move.

## MVP Readiness Checkpoint / Stop Rule

This thread's current target is a bounded MVP readiness checkpoint, not an unbounded "finish every blocker" loop.

After the identity-index evaluator and identity-only source expansion experiment, produce one short readiness decision:

- `ready_for_constrained_mvp_demo`
- `not_ready_blocked_by_intake`
- `not_ready_blocked_by_identity_alias`
- `not_ready_blocked_by_source_coverage`
- `not_ready_blocked_by_price_evidence`
- `not_ready_blocked_by_live_deploy_proof`

If the identity-only source expansion experiment does not meet the defined safe-lift threshold, stop expanding scope and report the classified blocker instead of starting arbitrary additional matching/import/OCR slices.

Only continue implementation when the next slice directly moves a named readiness blocker and has a concrete verification artifact. Customer-facing claims stay fail-closed: no arbitrary receipt support, no production VLM promotion, and no DB/alias/fuzzy promotion unless local/live evidence and evaluator gates verify it.
