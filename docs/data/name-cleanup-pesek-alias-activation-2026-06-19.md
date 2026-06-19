# Name Cleanup Pesek Alias Activation - 2026-06-19

## Result

The approved Pesek Zman exact-alias slice was activated in Railway Postgres after the broader combined write correctly failed closed on existing Cocoa Pebbles alias rows.

This write added only source-backed active aliases for `7290119373048`. It did not write canonical products, source products, store prices, broad aliases, or fuzzy matching rules.

## Evidence

- Combined guarded write: [`approved-alias-activation-name-cleanup-railway-2026-06-19.json`](./approved-alias-activation-name-cleanup-railway-2026-06-19.json)
- Pesek-only gate: [`alias-promotion-gate-name-cleanup-pesek-only-2026-06-19.json`](./alias-promotion-gate-name-cleanup-pesek-only-2026-06-19.json)
- Pesek-only dry-run: [`approved-alias-activation-name-cleanup-pesek-only-dry-run-2026-06-19.json`](./approved-alias-activation-name-cleanup-pesek-only-dry-run-2026-06-19.json)
- Pesek-only Railway write: [`approved-alias-activation-name-cleanup-pesek-only-railway-2026-06-19.json`](./approved-alias-activation-name-cleanup-pesek-only-railway-2026-06-19.json)
- Updated manifest: [`approved-active-alias-manifest.json`](./approved-active-alias-manifest.json)
- DB evaluator: [`db-source-of-truth-evaluator-after-name-cleanup-pesek-alias-activation-2026-06-19.json`](./db-source-of-truth-evaluator-after-name-cleanup-pesek-alias-activation-2026-06-19.json)
- Local OCR/browser smoke: [`local-name-cleanup-pesek-alias-ocr-browser-smoke-2026-06-19.json`](./local-name-cleanup-pesek-alias-ocr-browser-smoke-2026-06-19.json)
- Live API/share smoke: [`live-name-cleanup-pesek-alias-ocr-api-smoke-2026-06-19.json`](./live-name-cleanup-pesek-alias-ocr-api-smoke-2026-06-19.json)

## Counts

- Approved alias groups in manifest: `2`
- Active source-backed alias rows expected by manifest: `4`
- New Pesek active alias rows inserted: `2`
- Existing Cocoa Pebbles active alias rows left unchanged: `2`
- DB evaluator false positives: `0`
- DB evaluator wrong-canonical matches: `0`
- DB evaluator ambiguous DB source codes: `0`
- Local controlled OCR/browser result: `1` cheaper finding, `7` unmatched or filtered rows
- Live API/share result on current deployed app: `2` products, `6` unmatched or filtered rows

## Gate Behavior

The combined write was intentionally blocked with `blocked_conflicting_active_aliases` because the existing Cocoa Pebbles active rows already use a different approved normalized alias. Its transaction outcome is `rolled_back`; committed `db_effects.inserted_alias_rows=0`, while the attempted rows are recorded separately under `rolled_back_db_effects`. The Pesek-only filtered gate removed that conflict and wrote the new Pesek aliases safely.

The DB evaluator reports `activeAliasProof.status=verified_approved_active_aliases`, `activeAliasProof.counts.activeAliasRows=4`, and `capabilityFlags.zeroFalsePositives=true`. It still keeps broad promotion blocked with:

- `active_alias_evaluator_read_only_no_broad_promotion`
- `fuzzy_matching_blocked_until_false_positive_evaluator`
- `broad_ocr_live_proof_blocked_until_source_alias_expansion`
- `live_price_comparison_still_blocked`

## Local Vs Live

The latest local mocks-off OCR/browser smoke passes upload -> OCR -> matching -> chat -> reveal -> share on the Rami Levy fixture with `1` cheaper finding and `7` unmatched or filtered rows. This matches the corrected receipt unit-price behavior, and the smoke artifact marks `proofContext.environment=local` with `acceptedAsLatestProof=true`.

The live API/share smoke still returns `2` products and `6` unmatched or filtered rows, which indicates the public Railway app has not yet deployed the latest unit-price correction and current UI copy. Its smoke artifact marks `proofContext.environment=remote` with `acceptedAsLatestProof=false`. The live browser smoke is not accepted for this slice until Railway runs the latest pushed code and returns the corrected `1` cheaper finding / `7` unmatched result.

## Boundaries

- Runtime fuzzy matching remains disabled.
- No broad alias activation was performed.
- No canonical/source/store-price rows were written.
- Broad arbitrary Hebrew receipt support remains blocked.
- Local proof is current; live proof remains pending a fresh Railway deploy of the latest branch/main state.
