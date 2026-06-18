# PRD: Current-UI Selected-Store Reviewed Alias Batch

## Goal

Complete the next batch after selected-store alias gating:

1. Fix local browser upload smoke for the current UI.
2. Add source-review/gold coverage for the one evaluator-eligible selected-store candidate.
3. Regenerate expanded-catalog alias candidates and rerun the promotion evaluator.
4. Check Railway GitHub source binding.
5. Activate only the approved alias slice and rerun local smoke if the gate clears.

## Scope

- Keep matching fail-closed.
- Use only official selected-store source rows plus reviewed supplemental evidence.
- Keep active aliases limited to approved source-backed alias groups.
- Keep fuzzy matching disabled.
- Keep broad arbitrary Hebrew receipt proof blocked.
- Update status and evidence docs with the actual result.

## Acceptance

- Current browser smoke reaches upload -> OCR -> chat -> share.
- Promotion gate has zero false positives, zero wrong-canonical matches, and zero ambiguous aliases before activation.
- Controlled activation writes only approved aliases.
- DB evaluator rerun keeps false positives at 0.
- Railway source binding state is read back and documented.
- Docs/status reflect the current result and next blockers.
