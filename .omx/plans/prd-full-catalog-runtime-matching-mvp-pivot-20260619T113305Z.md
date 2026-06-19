# PRD - Full Catalog Runtime Matching MVP Pivot

## Decision

Pivot the remaining backend/OCR/matching work from per-product human approval toward a full selected-store catalog runtime matching MVP.

The MVP should make every imported selected-store product searchable, but only return a customer-facing match when identity confidence is strong enough. Exact code matches remain first. Approved exact aliases remain second. A new high-confidence runtime name/package scorer becomes third. Ambiguous rows remain unmatched.

## RALPLAN-DR Summary

### Principles

- Prefer missing matches over false product or price claims.
- Use official source rows and prices as catalog truth.
- Treat OCR as user input, not source evidence.
- Use the evaluator as a rule/regression guardrail, not as per-product manual approval.
- Show cheaper evidence only when the official comparison price is strictly cheaper than the receipt comparable unit price.

### Decision Drivers

- The user needs a useful 2-store MVP quickly.
- The DB already contains a broad selected-store catalog, but runtime matching is still narrow.
- The main product risk is false cheaper claims, especially from fuzzy/name mistakes or unit-price mistakes.

### Viable Options

1. Recommended: full catalog runtime matching with strict thresholds.
   - Pros: fastest path to useful receipt coverage; keeps fail-closed behavior; avoids human approval per product.
   - Cons: requires careful evaluator and UI diagnostics before live claims.
2. Conservative: keep the current per-alias promotion workflow.
   - Pros: very low false-positive risk.
   - Cons: too slow for the requested MVP; receipts continue to match too few rows.
3. Aggressive: enable broad fuzzy auto-match without strict guardrails.
   - Pros: fastest visible match-count improvement.
   - Cons: unacceptable risk of false products and false cheaper claims.

## Scope

### In Scope

- Verify current selected-store catalog coverage and freshness.
- Build a runtime-only candidate scorer over imported `source_products`, `canonical_products`, `product_aliases`, and `store_prices`.
- Keep exact source/global code matching first.
- Keep approved active exact aliases second.
- Add high-confidence normalized Hebrew name/package matching third.
- Add explicit ambiguity and blocker reasons.
- Add evaluator regression cases for known mistakes and near-misses.
- Update local browser E2E to prove receipt upload -> OCR -> parser -> matching -> frontend display.
- Update status/evidence after each proven behavior change.

### Out Of Scope

- Manual per-product approval as the default path.
- Automatic alias persistence from fuzzy matches.
- Runtime low-confidence fuzzy matching.
- Arbitrary Hebrew receipt support claims.
- More chains or stores.
- Destructive DB reset testing against Railway Postgres.

## Target Runtime Match Ladder

1. Exact source/global code match.
2. Approved active exact-alias match.
3. High-confidence runtime name/package candidate match.
4. Unmatched.

## Candidate Scoring Contract

A candidate may match only when:

- normalized Hebrew text similarity is above the strict threshold;
- package size/unit/percent does not conflict;
- brand/manufacturer evidence is compatible when present;
- top-1 score clears the threshold;
- top-1 is separated from top-2 by the configured ambiguity margin;
- no hard blocker fires;
- price evidence can support the requested customer-facing claim.

## Evaluator Contract

The evaluator must prove:

- 0 false positives for enabled runtime rules;
- 0 wrong-canonical matches;
- known near-misses remain unmatched;
- known receipt unit-price cases compute savings from unit price times quantity;
- ambiguous candidate sets fail closed.

Evaluator failures should tighten thresholds or add blockers. They should not require human review of every product.

## Implementation Slices

1. Catalog coverage readiness.
   - Report selected-store catalog row counts, freshness, store mappings, active aliases, inactive aliases, current prices, and candidate searchability.
2. Runtime candidate scorer design and tests.
   - Implement DB-independent scoring first where possible; then wire DB-backed lookup.
3. Evaluator guardrail rewrite.
   - Convert existing promotion-oriented checks into runtime-rule regression checks.
4. API integration.
   - Expose exact, active-alias, and high-confidence runtime matches with explicit reasons and confidence bands.
5. Frontend clarity.
   - Show matched, unmatched, and cheaper-evidence rows distinctly.
6. Local E2E.
   - Mocks off, local OCR/API/browser smoke with receipt fixtures.
7. Railway/live smoke.
   - Run only after local evaluator and browser proof pass and deploy auth is available.

## Acceptance Criteria

- Full selected-store catalog is searchable by code and candidate scorer.
- Exact-code behavior remains unchanged and tested.
- Existing active aliases still work and ambiguity still fails closed.
- Runtime name/package matching improves local receipt match count when evidence supports it.
- Evaluator exits clean with 0 false positives.
- UI never shows a non-cheaper item as cheaper.
- `docs/STATUS.md` reports the new pivot and the measured current state.

## Risks

- OCR text quality may still be too weak for some products.
- Package-size disagreements can create false positives if not blocked.
- Store-price freshness can drift.
- Railway auth can block live smoke even when local proof passes.

## Execution Recommendation

Use one strict batch plan for the implementation sequence, not one plan per small subtask. Run code review after scorer/evaluator/API behavior changes and after E2E evidence. Commit and push after each stable slice.
