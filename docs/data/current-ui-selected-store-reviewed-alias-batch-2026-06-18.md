# Current-UI Selected-Store Reviewed Alias Batch

Date: 2026-06-18

## Scope

This batch covered:

- local browser upload smoke repair for the current `/scan` UI,
- source-review/gold coverage for the single selected-store evaluator-eligible Cocoa Pebbles candidate,
- expanded selected-store alias candidate regeneration and promotion-gate evaluation,
- controlled approved-alias activation against Railway Postgres,
- DB evaluator rerun,
- local OCR/API/browser smoke with mocks off,
- manual Railway deploy plus live OCR/browser smoke,
- Railway GitHub source-binding readback.

## Guardrails

- No manual receipt codes were added as production truth.
- No canonical/source/product-price truth rows were written by the alias work.
- No fuzzy matching was enabled.
- No broad arbitrary Hebrew receipt support was claimed.
- Broad live-proof gates stay blocked unless evaluator and live smoke explicitly clear them.

## Evidence

### Current UI Upload Smoke

The reusable smoke script now accepts the current homepage upload CTA text and sets the receipt file through the visible gallery control or a hidden-input fallback that dispatches both `input` and `change` events.

Evidence:

- [`local-current-ui-browser-smoke-2026-06-18.json`](./local-current-ui-browser-smoke-2026-06-18.json)
- [`local-selected-store-reviewed-alias-browser-smoke-2026-06-18.json`](./local-selected-store-reviewed-alias-browser-smoke-2026-06-18.json)

Both local browser smokes used mocks-off Railway-backed environment variables and reached:

- upload -> OCR scan -> chat-step -> share,
- `1` matched/customer-facing cheaper finding,
- `7` unmatched or filtered OCR rows,
- `activeAliasMatchingEnabled=true`,
- `fuzzyMatchingEnabled=false`,
- `storePricesAvailable=true`.

### Live Railway Smoke

Evidence:

- [`live-current-ui-selected-store-reviewed-alias-browser-smoke-2026-06-18.json`](./live-current-ui-selected-store-reviewed-alias-browser-smoke-2026-06-18.json)

Manual Railway deploy:

- deployment id: `d73afb53-23e9-4924-80cd-8c7f50199477`,
- commit: `7d17101`,
- status: `SUCCESS`,
- base URL: `https://web-production-f564a.up.railway.app`.

Live browser/API smoke reached:

- `/api/health` with `1,592` canonical products, `3,184` source products, `1,592` inactive aliases, and `3,199` store-price rows,
- image `/api/scan` with Google Vision OCR attempted and exact code+price parser mode,
- `1` matched/customer-facing cheaper finding,
- `7` unmatched or filtered OCR rows,
- `/api/chat-step` with `1` product,
- `/api/share` returning `image/png`,
- browser upload -> chat -> share with final path `/share`.

The live smoke proves this deployed controlled path only. It does not clear broad arbitrary-receipt, fuzzy matching, or broad alias coverage gates.

### Source-Review / Gold Coverage

The selected-store candidate packet now has source-reviewed supplemental coverage for the one evaluator-eligible Cocoa Pebbles candidate:

- receipt code: `884912129512`,
- canonical: `cp_cocoa_pebbles_cereal_311g`,
- selected-store Shufersal evidence: `PriceFull7290027600007-007-179-20260618-030825.gz#row=3472&ItemCode=884912129512`.

Evidence:

- [`source-backed-alias-candidates-expanded-current-batch-2026-06-18.json`](./source-backed-alias-candidates-expanded-current-batch-2026-06-18.json)
- [`alias-promotion-gate-selected-store-next-gate-with-review-2026-06-18.json`](./alias-promotion-gate-selected-store-next-gate-with-review-2026-06-18.json)
- [`alias-promotion-gate-expanded-current-batch-2026-06-18.json`](./alias-promotion-gate-expanded-current-batch-2026-06-18.json)
- [`approved-active-alias-manifest.json`](./approved-active-alias-manifest.json)

Gate result:

- status: `approved_for_separate_alias_activation_slice`,
- false positives: `0`,
- wrong-canonical matches: `0`,
- ambiguous aliases: `0`,
- true positives: `2`,
- activation remains limited to the approved Cocoa Pebbles alias group.

### Controlled Alias Activation

Dry-run passed first:

- [`approved-alias-activation-selected-store-next-gate-with-review-dry-run-2026-06-18.json`](./approved-alias-activation-selected-store-next-gate-with-review-dry-run-2026-06-18.json)

Railway Postgres activation then ran as a controlled write:

- [`approved-alias-activation-selected-store-next-gate-with-review-railway-2026-06-18.json`](./approved-alias-activation-selected-store-next-gate-with-review-railway-2026-06-18.json)

DB effects:

- existing alias rows: `2`,
- updated alias rows: `2`,
- inserted alias rows: `0`,
- source-product lookup failures: `0`,
- conflicts: `0`.

This was not broad alias activation. It refreshed the already-approved Cocoa Pebbles alias proof with selected-store evidence.

### DB Evaluator

Evidence:

- [`db-source-of-truth-evaluator-after-selected-store-reviewed-alias-activation-2026-06-18.json`](./db-source-of-truth-evaluator-after-selected-store-reviewed-alias-activation-2026-06-18.json)

Result:

- status: `blocked_db_source_of_truth_evaluator`,
- false positives: `0`,
- wrong-canonical matches: `0`,
- active alias proof: `verified_approved_active_aliases`,
- active alias rows verified: `2`,
- `activeAliasMatchingReady=true`,
- `mayActivateAliases=false` for further aliases,
- `mayPromoteLiveProof=false`.

The evaluator is passing the safety invariant while still blocking broader promotion, which is expected for this slice.

### Railway Source Binding

Evidence:

- [`railway-source-binding-check-current-ui-alias-batch-2026-06-18.json`](./railway-source-binding-check-current-ui-alias-batch-2026-06-18.json)

Readback still shows:

- `web.source.repo = null`,
- latest deployment: `d73afb53-23e9-4924-80cd-8c7f50199477`,
- latest deployment status: `SUCCESS`,
- instance status: `RUNNING`.

The client service is still manually deployed with `railway up`. GitHub auto-deploy remains blocked until dashboard source binding succeeds or a known-safe Railway API mutation is executed.

## Verification Commands

Representative commands used in this batch:

```bash
pnpm --silent --dir web smoke:live -- --base-url http://127.0.0.1:3000 --receipt ../receipts/receipt-sample-20260610-05-rami-levy-long-327.jpg --expect-ocr --expect-products 1 --expect-unmatched 7 --browser
pnpm --silent --dir web smoke:live -- --base-url https://web-production-f564a.up.railway.app --receipt ../receipts/receipt-sample-20260610-05-rami-levy-long-327.jpg --expect-ocr --expect-products 1 --expect-unmatched 7 --browser
pnpm --silent --dir web identity:alias-promotion-gate -- --candidate-report ../docs/data/source-backed-alias-candidates-selected-store-next-gate-2026-06-18.json --supplemental-gold-set ../docs/data/source-backed-alias-gold-review-cocoa-pebbles-2026-06-18.json --supplemental-human-review ../docs/data/source-backed-alias-gold-review-cocoa-pebbles-2026-06-18.json --format=json
pnpm --silent --dir web db:evaluate:mvp-source-of-truth -- --selected-store-expansion-report ../docs/data/selected-store-catalog-expansion-railway-fast-refresh-2026-06-18.json --approved-active-alias-manifest ../docs/data/approved-active-alias-manifest.json --format=json
```

Railway DB commands were run with Railway-provided environment variables and without printing database credentials.

## Outcome

The current browser upload smoke is fixed locally and live on Railway. The single reviewed selected-store Cocoa Pebbles candidate clears the promotion gate and the controlled alias activation/evaluator remain safe. This does not improve the controlled receipt beyond `1` matched cheaper finding because additional receipt rows still lack source-reviewed alias/canonical approval.

## Next Tasks

1. Source-review and gold coverage for additional selected-store receipt-overlap candidates.
2. Controlled alias activation only for candidates that clear the same zero-false-positive gate.
3. Source-backed candidate generation improvements that reduce false candidate ties without enabling runtime fuzzy matching.
4. Railway GitHub source binding via dashboard or documented API mutation.
5. Additional receipt/OCR corpus labeling to find more source-backed, reviewable alias candidates.
