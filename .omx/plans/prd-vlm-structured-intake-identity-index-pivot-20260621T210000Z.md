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
3. Runtime diagnostic counters that expose each stage.
4. Only after evaluator proof: activate safe identity-index rows for runtime lookup.
5. Only after local/live smoke: consider customer-facing promotion.
