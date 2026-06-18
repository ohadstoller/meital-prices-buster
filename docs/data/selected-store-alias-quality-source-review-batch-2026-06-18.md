# Selected-Store Alias Quality And Source-Review Batch

Date: 2026-06-18

## Scope

This strict batch advanced the selected-store alias/evidence lane without widening runtime matching:

- source-backed alias candidate quality pruning,
- promotion-gate rerun for reviewed selected-store candidates,
- controlled Railway Postgres alias activation cycle,
- DB source-of-truth evaluator rerun,
- OCR benchmark label/metrics refresh,
- Railway GitHub source-binding readback.

No canonical products, source products, store prices, fuzzy matching rules, or broad live-proof gates were promoted by this batch.

## Alias Candidate Quality

Evidence:

- [`source-backed-alias-candidates-quality-pruned-2026-06-18.json`](./source-backed-alias-candidates-quality-pruned-2026-06-18.json)

Result:

- source-backed receipt rows: `5`,
- review-only candidates after pruning: `4`,
- evaluator-eligible candidates: `1`,
- activation-relevant ambiguous normalized aliases: `0`,
- total ambiguous normalized aliases after pruning: `0`,
- pruned global-barcode mismatch candidates: `73`,
- source-backed rows without barcode-compatible canonical truth: `3`.

The pruning is intentionally conservative: rows that have official source evidence but no barcode-compatible canonical product become coverage gaps, not alias candidates.

Traceable coverage gaps:

- `8410376037883` backed by Rami Levy selected-store source evidence,
- `7290000189192` backed by Shufersal selected-store source evidence,
- `7290016272796` backed by Rami Levy selected-store source evidence.

Each gap row in the JSON includes receipt row refs, source evidence refs, pruned candidate-score count, and hard-gate counts.

## Promotion Gate

Evidence:

- [`alias-promotion-gate-quality-pruned-2026-06-18.json`](./alias-promotion-gate-quality-pruned-2026-06-18.json)
- [`source-backed-alias-gold-review-cocoa-pebbles-2026-06-18.json`](./source-backed-alias-gold-review-cocoa-pebbles-2026-06-18.json)

Result:

- status: `approved_for_separate_alias_activation_slice`,
- eligible candidates: `1`,
- true positives: `2`,
- false positives: `0`,
- wrong-canonical matches: `0`,
- ambiguous aliases: `0`.

The only approved candidate remains the reviewed Cocoa Pebbles alias group. This is not broad alias activation.

## Controlled Activation

Evidence:

- [`approved-alias-activation-quality-pruned-dry-run-2026-06-18.json`](./approved-alias-activation-quality-pruned-dry-run-2026-06-18.json)
- [`approved-alias-activation-quality-pruned-railway-2026-06-18.json`](./approved-alias-activation-quality-pruned-railway-2026-06-18.json)

Railway Postgres activation result:

- existing alias rows: `2`,
- updated alias rows: `2`,
- inserted alias rows: `0`,
- conflicts: `0`,
- source-product lookup failures: `0`.

This refreshed the already-approved Cocoa Pebbles active alias rows. It did not insert new broad aliases.

## DB Evaluator

Evidence:

- [`db-source-of-truth-evaluator-after-alias-quality-pruned-2026-06-18.json`](./db-source-of-truth-evaluator-after-alias-quality-pruned-2026-06-18.json)

Result:

- status: `blocked_db_source_of_truth_evaluator`,
- count failures: `0`,
- active alias proof: `verified_approved_active_aliases`,
- verified active alias rows: `2`,
- `zeroFalsePositives=true`,
- `activeAliasMatchingReady=true`,
- `mayActivateAliases=false`,
- `mayPromoteLiveProof=false`.

The evaluator is safe but still blocked-valid for any broader/fuzzy/live-proof promotion.

## OCR Labeling / Metrics Refresh

Evidence:

- [`ocr-benchmark-ground-truth-report-alias-quality-batch-2026-06-18.json`](./ocr-benchmark-ground-truth-report-alias-quality-batch-2026-06-18.json)
- [`ocr-benchmark-metrics-alias-quality-batch-2026-06-18.json`](./ocr-benchmark-metrics-alias-quality-batch-2026-06-18.json)

Current label corpus:

- usable redacted receipts: `10`,
- labeled product lines: `36`,
- product lines with expected price: `36`,
- receipts with expected total: `2`,
- parser feed requests: `0`.

Metrics still report perfect results for the current labeled corpus, but the benchmark remains blocked for runtime feed until a strict OCR acceptance decision explicitly keeps or changes that gate.

## Railway Source Binding

The client-owned Railway `web` service is now connected to GitHub source and verified by a source-triggered deployment:

- Evidence: [`railway-github-source-binding-readback-2026-06-18.json`](./railway-github-source-binding-readback-2026-06-18.json)
- Live smoke: [`live-source-bound-alias-quality-smoke-2026-06-18.json`](./live-source-bound-alias-quality-smoke-2026-06-18.json)
- repo: `ohadstoller/meital-prices-buster`,
- branch: `codex/frontend-copy-ux`,
- deployment: `d6335db4-9bd5-4935-b8c1-fb19f60f8bef`,
- commit: `879e0dc3d2c6accb5491caca571451016b491f47`,
- root directory: `/web`.

The first source-triggered deployment for commit `f66056e` failed because the deployment metadata showed `rootDirectory=null` and Railpack analyzed the repository root. The follow-up Railway config patch set `source.rootDirectory=/web`, the next source deployment succeeded, and the live smoke passed health -> OCR upload -> chat-step -> share PNG with `1` matched product and `7` unmatched or filtered OCR rows. This verifies GitHub source deployment, not broad OCR/name-alias coverage.

## Next Tasks

1. Add source-review/gold coverage for additional selected-store receipt-overlap candidates only when official source evidence is barcode-compatible.
2. Continue alias candidate quality work to reduce non-evaluator candidate noise without enabling runtime fuzzy matching.
3. Keep broad OCR, fuzzy matching, and arbitrary receipt proof blocked until evaluator and browser/live smoke evidence justify promotion.
