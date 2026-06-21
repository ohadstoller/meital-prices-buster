# PRD: Receipt Intake Normalization Pivot

## Requirements Summary

The MVP must accept receipts from arbitrary supermarkets and layouts, normalize visible OCR product rows before matching, and compare safely against the approved Shufersal/Rami Levy source-price stores. The current parser drops many visible rows when receipts separate product/code/name columns from price/quantity/discount columns. This is now an MVP blocker.

The next implementation slice creates a first-class receipt-intake normalization layer that produces row candidates before matching. The Shufersal Online receipt is a canary regression, not a store-specific target.

## RALPLAN-DR Summary

### Principles

- Intake first: matching consumes normalized rows and must not rescue rows the parser dropped.
- Store-agnostic by default: adapters may provide layout hints only, not product identity logic.
- Preserve uncertainty: reconstructed columnar prices, discounts, and quantities carry warnings and fail closed for customer-facing cheaper evidence when uncertain.
- Observable gates: report row-extraction recall separately from matching and cheaper findings.
- Conservative matching: exact/global code first, private/source code only with context, guarded name/package only with evaluator evidence.

### Decision Drivers

- Clean printed receipts can be readable to OCR but still fail row intake.
- The MVP promise depends on locating products from receipts outside the approved comparison stores.
- False cheaper evidence is worse than missing a match.

### Viable Options

1. **Patch the existing parser with store-specific branches**
   - Pros: fastest for the Shufersal Online canary.
   - Cons: overfits one layout, hides the architecture problem, repeats work for every supermarket.
   - Verdict: rejected as the main path; a canary-specific test is allowed.

2. **Add a generic intake normalizer inside the OCR parser boundary**
   - Pros: fast enough for this slice, preserves existing API contract, creates a migration path to geometry-aware intake.
   - Cons: initial implementation may use line/block heuristics before full Vision geometry is wired.
   - Verdict: chosen for the immediate slice.

3. **Replace OCR ingestion with full Google Vision layout graph first**
   - Pros: strongest long-term foundation.
   - Cons: larger provider/API blast radius and slower to verify; unnecessary to prove the immediate canary regression.
   - Verdict: follow-up after the normalized contract and tests exist.

## ADR

### Decision

Create a receipt-intake normalization layer before matching. The normalizer emits row candidates with extraction strategy, confidence, and warnings. Existing `parseHebrewReceiptTextToLines` may adapt normalized rows into the current runtime matcher input, but row reconstruction should move out of store-specific parser branches.

### Drivers

- Row extraction recall is currently the bottleneck, not only DB matching coverage.
- Matching policy should remain fail-closed and source-backed.
- The app must handle receipts from supermarkets other than the approved comparison stores.

### Alternatives Considered

- Keep optimizing token variants and runtime fuzzy thresholds: rejected because dropped rows never reach matching.
- Add Shufersal Online parser branch: rejected as the primary architecture because it creates controlled-layout debt.
- Enable broad fuzzy matching to increase hits: rejected because it would produce unsafe customer-facing claims.

### Why Chosen

The generic intake layer turns receipt OCR into an auditable intermediate representation. It lets us test row survival independently from matching, reuse existing conservative matcher gates, and later plug in Google Vision geometry without changing the matching contract again.

### Consequences

- Some reconstructed rows will be matchable by code/name while price comparison remains blocked until unit/line-total confidence is adequate.
- Status/evidence must report intake counts separately from located rows and cheaper findings.
- Existing matching/source coverage work remains valid, but should resume only after intake produces a reasonable row set.

### Follow-ups

- Expose Google Vision word/block geometry from the OCR adapter as optional input to the normalizer.
- Add fixture coverage for additional receipt layouts.
- Add UI/debug copy for parsed rows, located-not-cheaper, and unmatched rows.

## Pre-Mortem

1. **Overfit canary:** The code passes the Shufersal Online fixture but fails another clean receipt. Mitigation: require at least one additional local layout in tests and keep strategy names generic.
2. **Unsafe price pairing:** Columnar price/quantity reconstruction pairs the wrong price to a product. Mitigation: mark uncertain columnar prices as blocked for customer-facing cheaper evidence until a confidence gate exists.
3. **Hidden matching regression:** More intake rows increase false positives downstream. Mitigation: matcher remains fail-closed; no fuzzy/default runtime candidate enablement in this slice.

## Acceptance Criteria

- A normalized receipt row contract exists with: `receiptRowId`, `rawName`, `receiptCode`, `quantity`, `unitPrice`, `lineTotal`, `discount`, `extractionStrategy`, `confidence`, and `warnings`.
- The Shufersal Online canary produces many normalized product candidates from the visible product/code/name block instead of one accepted row.
- At least one additional local/sanitized receipt layout still passes existing inline or multiplier parsing behavior.
- Columnar rows with uncertain price pairing cannot produce customer-facing cheaper cards.
- Reports or tests expose separate counters for normalized candidates, rejected non-product rows, extraction strategies, and matcher outcomes.
- No deployment or broad MVP claim is made from this slice.

## Implementation Steps

1. Add a generic receipt-intake normalizer module under `web/src/lib/server/ocr/`.
2. Refactor the current Shufersal-specific WIP into generic columnar/split strategies without store-name gates.
3. Keep `blocked_columnar_price` or an equivalent warning-to-matcher bridge for uncertain reconstructed prices.
4. Add tests for the Shufersal Online canary and one or more additional layouts.
5. Generate sanitized evidence after tests pass.
6. Update `docs/STATUS.md` only after verification shows reality changed.

## Verification Steps

- Targeted OCR parser/intake tests.
- Runtime matcher tests for blocked columnar prices.
- Typecheck for the touched TypeScript surface.
- Code review before commit.

## Available-Agent-Types Roster

- `explore`: codebase mapping and fixture discovery.
- `executor`: implementation and refactor.
- `test-engineer`: fixture/test matrix hardening.
- `code-reviewer`: final review gate.
- `verifier`: evidence/status validation.

## Follow-Up Staffing Guidance

- Ralph path: one executor can implement this sequentially, with reviewer/verifier after tests pass.
- Team path: split fixture/test work and normalizer implementation only if the module grows beyond this slice.
- Suggested reasoning: high for architecture/review, medium for implementation, low for fixture discovery.

## Goal-Mode Follow-Up Suggestions

- `$ultragoal`: use if this becomes a multi-day receipt-intake milestone.
- `$team` + `$ultragoal`: use if geometry extraction, parser strategies, and UI diagnostics are parallelized.
- `$ralph`: use for the current bounded sequential implementation.

## Changelog

- Created as a manual fallback for `$ralplan --deliberate` because the current Codex App surface exposes `omx` but not a direct `omx plan` command.
