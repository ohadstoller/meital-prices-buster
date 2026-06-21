# PRD: VLM Structured Intake and Canonical Identity Index Pivot

## Requirements Summary

The MVP must accept readable Hebrew receipts from many supermarkets while comparing against approved Shufersal/Rami Levy price sources. The next scan path should use generic structured receipt intake with a VLM as a diagnostic, feature-flagged path, then validate rows before matching.

This is a pivot from layout-specific parser repair to a staged intake and identity pipeline:

```text
receipt image -> VLM structured row extraction -> validation/gates -> canonical identity index -> approved comparison-store prices -> fail-closed savings output
```

## RALPLAN-DR Summary

### Principles

- Intake and matching are separate stages.
- VLM output increases recall but is not trusted until validated.
- The customer-facing matcher remains fail-closed.
- Broad official product identity coverage is separate from comparison-store price coverage.
- Runtime customer claims use only safe precomputed identity/index rows.

### Decision Drivers

- Parser-only layout fixes do not scale to arbitrary supermarket receipts.
- Side experiment evidence shows VLM row extraction materially improves row survival.
- Identity and source coverage remain blockers even after VLM intake improves.
- False cheaper evidence is worse than an unmatched row.

### Viable Options

1. **Continue layout-specific parser repair.** Rejected as the main path because each receipt layout creates a new parser branch and still leaves identity/source coverage unsolved.
2. **Enable broad runtime fuzzy matching.** Rejected because it creates customer-facing false-positive risk.
3. **Add diagnostic VLM structured intake plus precomputed identity index.** Chosen because it improves row survival while preserving validation, identity-status, and price-evidence gates.

## Scope

### In Scope

- Plan and implement a diagnostic/no-DB-write VLM structured-intake path behind an explicit disabled-by-default flag.
- Support cached/saved VLM outputs so tests and canary replay do not require repeated provider calls.
- Validate VLM rows into the normalized receipt row contract.
- Emit stage counters:
  - extracted row
  - validated row
  - candidate found
  - canonical accepted
  - price comparable
  - cheaper
  - located but not cheaper
  - unmatched
- Plan the canonical identity index as a precomputed source-backed layer with statuses:
  - `active_runtime`
  - `needs_review`
  - `blocked_ambiguous`

### Out of Scope

- DB truth writes.
- Alias activation.
- Broad/default runtime fuzzy matching.
- Customer-facing VLM-based savings claims before validation and matcher gates pass.
- Claiming arbitrary Hebrew receipt support.
- Replacing the existing Google Vision/parser path without side-by-side evidence.

## Acceptance Criteria

- Feature flag is disabled by default.
- Tests can replay a cached VLM canary output without requiring provider credentials.
- The Shufersal Online canary preserves the side-experiment baseline of many accepted product rows rather than collapsing to one row.
- Stage counters separate intake success from identity/source/matching failures.
- Customer-facing output remains fail-closed.
- Docs/status make clear that VLM intake progress does not solve identity/source coverage.

## Verification Steps

- Unit tests for cached VLM row validation and normalized row contract.
- API or diagnostic smoke showing counters from extracted through matched/unmatched stages.
- Existing OCR/parser and runtime matcher tests remain green.
- Secret scan over changed files to ensure no API keys, raw provider payloads, or local receipt paths are committed.

## Follow-Up Implementation Order

1. Diagnostic VLM structured-intake replay behind flag.
2. Canonical identity index diagnostic report over accepted VLM rows.
3. Canonical identity-index evaluator over diagnostic statuses.
4. Diagnostic identity-only source expansion experiment.
5. Runtime diagnostic counters that expose each stage.
6. Runtime diagnostic lookup for evaluator-passed identity-index rows.
7. Only after local/live smoke: consider customer-facing promotion.

## Next Planned Slice: Identity-Only Source Expansion Experiment

After the canonical identity-index evaluator checkpoint, run a diagnostic-only experiment to test whether broader official product identity coverage improves matchability for the same accepted VLM receipt rows.

This is not a comparison-price expansion. Broader official Shufersal/Rami Levy product rows may be used as identity evidence only, especially Shufersal Online/current broader `PriceFull` rows. Customer-facing savings must still compare only against approved MVP comparison-store prices.

### Experiment Scope

- Use the accepted cached Shufersal Online VLM rows.
- Include Rami Levy VLM canary rows only if a usable cached artifact already exists.
- Establish a baseline from the current DB/source identity rows and canonical identity-index diagnostic.
- Build an expanded identity-only corpus from official catalog rows without DB truth writes.
- Re-run the identity-index diagnostic against the expanded identity-only corpus.
- Emit a delta report with rows tested, candidate-found count, `active_runtime`, `needs_review`, blocked count, blocker reasons, improved rows, and rows that got worse or became newly ambiguous.
- Split identity-resolution buckets into `official_identity_row_resolved`, `app_canonical_product_resolved`, and `price_comparable`. Synthetic identity-only identifiers such as `identity_only:*` must not count as app-canonical readiness or customer-facing price comparability.

### Experiment Constraints

- No DB truth writes.
- No alias activation.
- No broad/default fuzzy runtime enablement.
- No customer-facing promotion.
- No production VLM promotion.
- Keep comparison-price scope limited to approved MVP comparison stores.
- Treat broader official product rows as identity evidence only, not automatic price-comparison rows.
- Keep fail-closed statuses: `active_runtime`, `needs_review`, and `blocked_ambiguous`.

### Decision Rule

If the expanded identity-only corpus moves at least `5` previously blocked rows into safe `active_runtime` diagnostic lookup or `needs_review`, or at least `20%` of previously blocked rows improve, whichever is lower, and it has `0` active rows with blockers, `0` synthetic `identity_only:*` rows counted as app-canonical readiness, `0` customer-facing price-comparability claims from identity-only rows, `0` worsened rows, and `0` newly ambiguous rows, productionize an identity-only source expansion layer/import path in a separate slice.

If it does not, do not productionize; document that source expansion alone is insufficient and continue with identity ambiguity resolution or VLM/intake price-evidence diagnostics.

### Experiment Result

The experiment ran against the Shufersal Online accepted VLM rows and the available official identity-only staging evidence. Evidence is recorded in `docs/data/identity-only-source-expansion-experiment-vlm-shufersal-online-2026-06-21.md` and `.json`.

Result: the available expanded identity-only evidence added 11 synthetic identity-only rows, but produced 0 improved rows, 0 worsened rows, and 0 newly ambiguous rows. Active-runtime remained 5, needs-review remained 1, blocked remained 16, and no-candidate remained 5 after valid global barcode misses, risky exact-code/name-pairing conflicts, quantity/unit-only name overlaps, top-ranked exact-code requirements, beverage variant blockers, and source-code-suffix plus name-token clear-gap checks were hardened to fail closed. A fuller selected-store staging stress check added 13,026 synthetic identity-only rows, improved 0 rows, worsened 6 rows, and created 6 newly ambiguous rows. The safe-lift threshold was not met.

Do not productionize the identity-only source expansion layer from this result. The current bounded readiness decision is `not_ready_blocked_by_identity_alias`, recorded in `docs/data/mvp-readiness-decision-2026-06-21.json`.

## Runtime Diagnostic Lookup Result

The runtime diagnostic lookup slice is implemented in `web/src/lib/backend/runtime-matcher.ts` and `/api/scan` flag wiring. Evidence is recorded in `docs/data/canonical-identity-runtime-diagnostic-lookup-2026-06-21.md` and `.json`.

Result: evaluator-passed identity-index rows can be exposed behind `CANONICAL_IDENTITY_DIAGNOSTIC_LOOKUP_ENABLED=true` and `CANONICAL_IDENTITY_DIAGNOSTIC_LOOKUP_ACCEPTED=true` as `found_identity_diagnostic_only` / `matched_identity_index_diagnostic_only`. These rows remain in `unmatchedProducts`, `products` stays empty for diagnostic-only hits, and customer-facing savings remain fail-closed.

This does not write DB truth, activate aliases, enable broad/default fuzzy matching, expand comparison prices, claim arbitrary receipt support, or move live-proof gates. The next release-gate slice is local OCR/API/browser smoke with the diagnostic identity flag enabled to verify end-to-end visibility before any customer-facing promotion is considered.

## Bounded MVP Readiness Checkpoint

The current target is a bounded MVP readiness checkpoint, not an infinite loop to finish every possible blocker.

After the identity-index evaluator and identity-only source expansion experiment, produce a short readiness decision:

- `ready_for_constrained_mvp_demo`
- `not_ready_blocked_by_intake`
- `not_ready_blocked_by_identity_alias`
- `not_ready_blocked_by_source_coverage`
- `not_ready_blocked_by_price_evidence`
- `not_ready_blocked_by_live_deploy_proof`

If the experiment does not meet the safe-lift threshold above, stop expanding scope and report the blocker instead of continuing with arbitrary additional matching/import/OCR slices.

Only continue implementation when the next slice directly moves a named readiness blocker and has a concrete verification artifact.

The MVP goal is considered handled for this loop when the repo contains a verified readiness decision: either a constrained MVP demo is ready with evidence, or the remaining blocker is explicitly classified with the next recommended product/engineering decision. The loop should not continue indefinitely by adding new speculative matching/import/OCR slices.
