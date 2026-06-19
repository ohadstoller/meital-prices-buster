# Test Spec - Full Catalog Runtime Matching MVP Pivot

## Test Strategy

The pivot is safe only if runtime matching expands coverage without increasing false product or false cheaper claims. Tests should prove the matcher fails closed whenever evidence is weak, ambiguous, stale, or not cheaper.

## Unit Tests

- Hebrew normalization keeps meaningful brand/product/package tokens.
- Quantity/unit-price parser treats `12.40 X 3` as unit price `12.40`, quantity `3`, and line total `37.20`.
- Candidate scorer rejects package/unit conflicts.
- Candidate scorer rejects low-score candidates.
- Candidate scorer rejects candidates when top-1 and top-2 are too close.
- Candidate scorer accepts clear same-product Hebrew alias variants.
- Savings calculation uses unit delta times quantity.

## Integration Tests

- Exact code lookup still resolves imported source rows.
- Active alias lookup still resolves only when normalized aliases map to one canonical product.
- Runtime candidate scorer can search the selected-store catalog without writing aliases.
- Store-price lookup returns current selected-store prices for matched canonicals.
- Non-cheaper official prices are filtered from cheaper findings.
- Missing/stale prices do not create cheaper claims.

## Evaluator Tests

- Existing approved positives remain matched.
- Known negative near-misses remain unmatched.
- Known ambiguous cases remain unmatched.
- The receipt unit-price regression remains correct.
- Runtime candidate scorer produces 0 false positives.
- Evaluator output reports false negatives separately from false positives.

## API Tests

- `POST /api/scan` returns match reasons: `exact_code`, `active_alias`, `runtime_candidate`, or `unmatched`.
- API response distinguishes matched rows, unmatched rows, and cheaper findings.
- API response includes confidence/blocker metadata for diagnostics.
- API does not expose broad-live-proof claims unless the release gate is met.

## Browser/E2E Tests

- With mocks off, upload a local receipt fixture.
- Verify OCR runs when configured.
- Verify parsed rows appear as matched/unmatched in the chat flow.
- Verify more rows can match after runtime candidate matching when evaluator permits.
- Verify only strictly cheaper official prices appear as cheaper findings.
- Verify share PNG renders from persisted matched facts.

## Release Gate

Before live release claims:

- targeted tests pass;
- full relevant test suite passes;
- typecheck passes;
- lint passes;
- evaluator reports 0 false positives;
- local browser E2E passes;
- Railway/live smoke passes if auth/deploy path is available.

## Non-Tested Until Later

- Arbitrary Hebrew receipt support across all chains.
- More than the selected two stores.
- Automatic fuzzy alias persistence.
- Destructive DB reset/import tests against Railway production.
