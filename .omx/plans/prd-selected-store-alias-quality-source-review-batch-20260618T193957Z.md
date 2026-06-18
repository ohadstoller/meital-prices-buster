# PRD: Selected-Store Alias Quality And Source-Review Batch

## Goal

Advance the controlled selected-store proof without widening runtime risk:

1. Add selected-store source-review/gold coverage where receipt-overlap candidates have enough official evidence.
2. Rerun the controlled alias promotion/evaluator gate for any newly approved candidates.
3. Improve source-backed alias candidate quality so barcode-incompatible candidates do not inflate ambiguity counts.
4. Verify Railway GitHub source binding for the client-owned `Meital` project.
5. Refresh OCR benchmark labeling/corpus evidence without treating labels as runtime matching approval.

## Scope

- Use official selected-store staging rows, existing OCR overlap labels, and existing human/source review artifacts only.
- Keep canonical/source/store-price truth unchanged unless a later strict import gate explicitly approves it.
- Keep runtime fuzzy matching disabled.
- Keep aliases inactive unless the promotion gate proves zero false positives, zero wrong-canonical matches, zero activation-relevant ambiguous aliases, and complete source-review/gold coverage.
- Treat OCR benchmark labels as quality evidence only; they do not authorize arbitrary receipt support.
- Keep Railway source binding evidence scoped to the `web` service in the client-owned Railway project.

## Acceptance

- Source-backed alias candidate reports expose both total ambiguity and activation-relevant ambiguity.
- Barcode-incompatible global mismatches are pruned from alias-review candidates and counted as coverage gaps.
- Alias promotion gate remains fail-closed unless every approved alias candidate has source-review/gold coverage.
- DB activation is dry-run or skipped when no new approved candidates exist.
- OCR corpus evidence records redacted receipt-label coverage and keeps `may_feed_matching=false` until strict acceptance.
- Railway readback records repo, branch, root-directory/deploy state, and any remaining deployment blocker.
- `docs/STATUS.md` and evidence artifacts reflect the current truth.

## Exclusions

- No fuzzy/name similarity runtime matching.
- No broad alias activation.
- No canonical/source/store-price expansion.
- No manual receipt-code production truth.
- No arbitrary Hebrew receipt support claim.
- No destructive DB reset.
