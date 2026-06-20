# Test Spec — OCR Store Context / Private-Code Matching Slice

## Test Matrix

### Receipt Source-Context Overlay

- Emits chain-only contexts from sanitized manifests without leaking filenames.
- Emits store-level contexts only when explicit `store_ref` or `external_store_id` exists.
- Supports sanitized OCR/header metadata fields when present in a corpus scan.
- Keeps `mayWriteDb`, `mayEnableRuntimeMatching`, `mayEnableFuzzyMatching`, and `mayPromoteLiveProof` false.
- Counts no-code and private/non-global rows with chain/store context correctly.

### Offline Imported-Catalog Candidate Report

- Applies receipt source context to parsed rows.
- Preserves store context in row candidates.
- Keeps all offline candidates review-only with runtime/fuzzy/DB flags false.
- Uses same-chain/source-row selection and keeps private-code candidates hard-gated without store context.

### Private-Code Runtime Candidate Coverage

- Counts chain and store context separately.
- Reports `private_code_without_store_context` when chain context exists but store context is missing.
- Reports `private_code_without_chain_context` only when chain context is missing.
- Surfaces review-only candidates without enabling runtime matching.
- Fails closed if any input advertises writable/runtime/fuzzy capability.

## Verification Commands

Run from the repository root:

```bash
pnpm --dir web exec vitest run \
  src/lib/product-identity/__tests__/receipt-source-context-overlay-report-cli.test.ts \
  src/lib/product-identity/__tests__/offline-fuzzy-imported-catalog-report-cli.test.ts \
  src/lib/product-identity/__tests__/private-code-runtime-candidate-coverage-report-cli.test.ts \
  --pool=forks --maxWorkers=1
```

Generate fresh evidence:

```bash
pnpm --silent --dir web identity:receipt-source-context-overlay -- --format=json
pnpm --silent --dir web identity:offline-fuzzy-imported-catalog -- --receipt-source-context ../docs/data/<new-overlay>.json --format=json
pnpm --silent --dir web identity:private-code-runtime-candidates -- --offline-fuzzy-report ../docs/data/<new-offline-fuzzy>.json --format=json
```

If and only if strict candidates appear, run the controlled import/evaluator/local browser smoke path selected by the candidate report. Otherwise, explicitly document the skipped gate.

## Review Criteria

- No code path enables runtime fuzzy matching.
- No report writes database rows or product truth.
- No alias activation occurs.
- No arbitrary Hebrew receipt support is claimed.
- Docs distinguish source-context evidence from product/source truth.

## Follow-up Verification - 2026-06-20

For the proof-store widening decision artifact:

- JSON parses with `jq`.
- Capability flags remain false for DB writes, alias activation, fuzzy matching,
  runtime candidate matching, proof-store changes, and live-proof promotion.
- The decision explicitly keeps unsupported-chain private codes out of
  Shufersal/Rami Levy runtime matching.
- The decision preserves exact global-code lookup and existing approved broader
  exact-code proof stores as separate from private-code widening.

## Follow-up Runtime Guard Verification - 2026-06-20

- A compatible Shufersal receipt context can still exact-match a Shufersal
  `chain_private` source code.
- An unsupported Hazi Hinam receipt context cannot exact-match a Shufersal/Rami
  Levy `chain_private` source code.
- The same unsupported private-code row may use guarded runtime candidate
  evidence only when the explicit runtime candidate flags are enabled.
- Existing global barcode exact-code behavior remains unchanged.

Verification command:

```bash
pnpm --dir web exec vitest run src/lib/backend/__tests__/runtime-matcher.test.ts --pool=forks --maxWorkers=1
```

## Follow-up Unsupported-Code Name Candidate Verification - 2026-06-20

- The unsupported-code name-candidate report excludes valid global EAN/UPC rows
  from name fallback.
- Private/non-global and missing-code rows can surface only review-only
  name/package candidates.
- Upstream offline-fuzzy reports and candidate rows must keep runtime, fuzzy,
  alias, DB-write, and live-proof capability flags false.
- The report must keep `evaluator_ready_rows=0` until separate positive,
  near-miss negative, and ambiguity guardrail cases exist.

Verification command:

```bash
pnpm --dir web exec vitest run src/lib/product-identity/__tests__/unsupported-code-name-candidate-report-cli.test.ts --pool=forks --maxWorkers=1
```

## Follow-up Unsupported-Code Name Candidate Evaluator Verification - 2026-06-20

- The evaluator report turns review-only unsupported/private-code name
  candidates into explicit guardrail cases.
- No-code and chain-private-code positives can match only the intended
  canonical candidate.
- Near-miss candidates and valid-global-code fallback cases must remain
  blocked with `0` false positives and `0` wrong-canonical matches.
- The report keeps runtime matching, fuzzy matching, alias activation, DB
  writes, arbitrary-receipt support, and live-proof capability flags false.
- A passing report status may be
  `blocked_guardrails_ready_runtime_smoke_required`, but no status may be
  treated as runtime-ready.

Verification command:

```bash
pnpm --dir web exec vitest run src/lib/product-identity/__tests__/unsupported-code-name-candidate-evaluator-report-cli.test.ts --pool=forks --maxWorkers=1
pnpm --silent --dir web identity:unsupported-code-name-candidate-evaluator -- --offline-fuzzy-report ../docs/data/offline-fuzzy-imported-catalog-sanitized-header-hints-2026-06-20.json --format=json
```

## Follow-up Filtered-Only Smoke Verification - 2026-06-20

- `pnpm --dir web smoke:live` accepts `--expect-unmatched-reason REASON=COUNT`
  and reports `scan.unmatchedReasonCounts`.
- `pnpm --dir web smoke:local:e2e` accepts `--expect-filtered-only`, omits the
  live-price-comparison assertion, and skips browser mode so filtered-only
  evidence can be proven without requiring a customer-facing cheaper card.
- The Persil unsupported-code fixture smoke must pass with `0` products,
  `2` unmatched rows, `matched_runtime_candidate_not_cheaper=1`, and
  `missing_code=1`.
- The smoke remains API-level evidence only; it must not be treated as alias
  activation, DB truth, broad fuzzy matching, arbitrary-receipt support, or
  Railway/live proof.
- A follow-up browser proof may pass only if the UI stops in a zero-cheaper
  `/chat` state and does not reveal product cards for filtered-only evidence.

Verification command:

```bash
pnpm --dir web exec vitest run src/lib/__tests__/local-e2e-ocr-browser-smoke-static.test.ts src/lib/__tests__/live-railway-smoke-static.test.ts --pool=forks --maxWorkers=1
pnpm --dir web smoke:local:e2e -- --port 3015 --receipt /Users/ohadstoller/Development/meital-prices-buster/receipts/receipt-online-grocery-20260614-03-shufersal-85900812314-page1-redacted.jpg --expect-filtered-only --expect-products 0 --expect-unmatched 2 --expect-unmatched-reason matched_runtime_candidate_not_cheaper=1 --expect-unmatched-reason missing_code=1
node web/scripts/smoke/local-e2e-ocr-browser-smoke.mjs --port 3016 --receipt /Users/ohadstoller/Development/meital-prices-buster/receipts/receipt-online-grocery-20260614-03-shufersal-85900812314-page1-redacted.jpg --expect-filtered-only --expect-products 0 --expect-unmatched 2 --expect-unmatched-reason matched_runtime_candidate_not_cheaper=1 --expect-unmatched-reason missing_code=1 --browser
```

## Follow-up Sanitized OCR Header Verification - 2026-06-20

- OCR parser tests prove supported headers produce fixed sanitized hints and
  unsupported headers do not emit source context.
- API route tests prove `/api/scan` returns `intake.sanitizedHeaderText` without
  leaking raw addresses or phone numbers.
- Corpus-smoke static tests prove only whitelisted sanitized hints are persisted
  and raw header fields are ignored.
- Overlay CLI tests prove fixed sanitized OCR header tokens can create
  selected-store context when the token contains a supported selected-store ID.
- Current corpus rerun proves the real local fixture set yields chain-only
  context (`10` OCR-header contexts, `0` selected-store contexts), so import,
  evaluator, browser release-gate, alias activation, runtime fuzzy, and
  live-proof gates remain blocked.

## Follow-up Next Required Data Verification - 2026-06-20

- The private-code runtime candidate coverage report emits row-level
  `next_required_data`.
- The report aggregates blocked rows by required input and chooses the primary
  unlock deterministically.
- The current corpus reports `selected_store_receipt_context` as the primary
  unlock because all private/non-global rows have chain context and none have
  selected-store context.
- Selected-store context outranks evaluator-packet prep for private-code rows,
  and manual product-entry inputs fail closed.
- The report-level `must_not_do` list keeps manual private-code truth entry,
  alias activation, runtime matching, fuzzy matching, DB writes, and arbitrary
  Hebrew receipt support blocked.

Verification command:

```bash
pnpm --dir web exec vitest run src/lib/product-identity/__tests__/private-code-runtime-candidate-coverage-report-cli.test.ts --pool=forks --maxWorkers=1
jq empty docs/data/private-code-next-required-data-2026-06-20.json
```

## Follow-up Selected-Store Context Collection Verification - 2026-06-20

- The collection report reads only the sanitized receipt source manifest.
- It emits stable `manifest_entry_NNN` refs rather than image filenames,
  source URLs, or raw header text.
- It recognizes selected-store readiness only from accepted sanitized manifest
  store fields or sanitized header text.
- Invalid/non-selected store fields stay blocked.
- Capability flags keep manifest writes, DB writes, alias activation, runtime
  matching, fuzzy matching, product-truth use, broad OCR support, and live
  proof false.

Verification command:

```bash
pnpm --dir web exec vitest run src/lib/product-identity/__tests__/selected-store-receipt-context-collection-report-cli.test.ts --pool=forks --maxWorkers=1
jq empty docs/data/selected-store-receipt-context-collection-2026-06-20.json
```

## Follow-up Selected-Store Context Intake Verification - 2026-06-20

- With no candidate-input file, the intake report emits a redacted template and
  remains blocked.
- Paired `external_store_id` + `store_ref` candidate inputs are accepted only
  when both point to the same selected proof store.
- Partial or wrong manifest store fields fail closed.
- Sanitized header text can prove selected-store context, but raw header text is
  not echoed in the report.
- Mixed explicit store fields plus sanitized header text must independently
  agree on the selected proof store.
- Candidate-input paths and unrequested candidate refs are redacted.
- Unsupported fields that could smuggle product truth fail closed.
- Capability flags keep manifest writes, DB writes, alias activation, runtime
  matching, fuzzy matching, product-truth use, broad OCR support, and live proof
  false.

Verification command:

```bash
pnpm --dir web exec vitest run src/lib/product-identity/__tests__/selected-store-receipt-context-intake-report-cli.test.ts --pool=forks --maxWorkers=1
jq empty docs/data/selected-store-receipt-context-intake-2026-06-20.json
```

## Follow-up Manifest Patch Preview Verification - 2026-06-20

- With no valid intake candidates, the patch preview report remains blocked.
- Explicit selected-store intake rows preview `external_store_id` and `store_ref`
  operations without writing them.
- Sanitized-header intake rows preview only a redacted-value placeholder.
- Intake reports with invalid or missing candidates remain blocked.
- Malformed valid intake rows fail closed, including valid-row count mismatches,
  partial explicit-store fields, explicit-store target disagreement, and
  method-inconsistent sanitized-header rows.
- Malformed intake reports fail closed.
- Capability flags keep manifest writes, DB writes, alias activation, runtime
  matching, fuzzy matching, product-truth use, broad OCR support, and live proof
  false.

Verification command:

```bash
pnpm --dir web exec vitest run src/lib/product-identity/__tests__/selected-store-receipt-context-manifest-patch-preview-report-cli.test.ts --pool=forks --maxWorkers=1
jq empty docs/data/selected-store-receipt-context-manifest-patch-preview-2026-06-20.json
```

## Follow-up Candidate-Input Template Verification - 2026-06-20

- The template report emits redacted candidate shapes from missing intake rows.
- It includes explicit selected-store field shape and sanitized-header
  placeholder shape only.
- It does not include receipt filenames, source URLs, raw OCR/header text,
  product names, source codes, or product-truth notes.
- Unsupported `entry_ref` values fail closed.
- Capability flags keep manifest writes, DB writes, alias activation, runtime
  matching, fuzzy matching, product-truth use, broad OCR support, and live proof
  false.

Verification command:

```bash
pnpm --dir web exec vitest run src/lib/product-identity/__tests__/selected-store-receipt-context-candidate-template-report-cli.test.ts --pool=forks --maxWorkers=1
jq empty docs/data/selected-store-receipt-context-candidate-template-2026-06-20.json
```

## Follow-up Receipt Corpus Match-Rate Gate Verification - 2026-06-20

- The match-rate gate counts customer-facing cheaper rows plus
  matched-but-not-cheaper rows as located products.
- It fails closed when there are no accepted parsed product rows.
- It remains diagnostic only even if the configured majority threshold passes.
- Capability flags keep DB writes, alias activation, runtime matching, broad
  fuzzy matching, product-truth use, broad OCR support, and live proof false.
- Current generated evidence remains blocked below the diagnostic `60%` target:
  `42` accepted parsed product rows, `9` located/matched rows, and `21.43%`
  current match rate.

Verification command:

```bash
pnpm --dir web exec vitest run src/lib/product-identity/__tests__/receipt-corpus-match-rate-gate-report-cli.test.ts --pool=forks --maxWorkers=1
pnpm --silent --dir web identity:receipt-corpus-match-rate-gate -- --format=json > docs/data/receipt-corpus-match-rate-gate-2026-06-20.json
jq empty docs/data/receipt-corpus-match-rate-gate-2026-06-20.json
```

## Follow-up MVP Coverage Action Aggregation Verification - 2026-06-21

- The action report combines match-rate, source-coverage, offline fuzzy/name,
  and unsupported/private-name candidate evidence.
- It reports rows needed to reach the diagnostic majority target and keeps all
  capability flags false.
- It fails closed when upstream artifacts advertise any `may*` runtime/write
  capability.
- It surfaces offline fuzzy input drift when the name-candidate evidence was
  generated from a different parsed-row count than the current match-rate gate.
- Current generated evidence remains blocked below the diagnostic `60%` target:
  `42` accepted parsed product rows, `9` located/matched rows, `17` additional
  rows needed, `0` strict exact-code import candidates, and offline fuzzy/name
  evidence aligned with the `42`-row corpus. Same-chain private/missing-code
  filtering leaves `1` review-only candidate, `4` weak pairs, and `0`
  strong-review rows. The unsupported-code/name evaluator passes `6` guardrail
  cases with `0` false positives and `0` wrong-canonical matches, while keeping
  runtime matching disabled until local OCR/API/browser smoke.

Verification command:

```bash
pnpm --dir web exec vitest run src/lib/product-identity/__tests__/receipt-corpus-mvp-coverage-action-report-cli.test.ts --pool=forks --maxWorkers=1
pnpm --dir web exec vitest run src/lib/product-identity/__tests__/offline-fuzzy-imported-catalog-report-cli.test.ts --pool=forks --maxWorkers=1
pnpm --silent --dir web identity:offline-fuzzy-imported-catalog -- --catalog-fixture ../tmp/offline-fuzzy-imported-catalog-fixture-2026-06-20.json --coverage ../docs/data/receipt-overlap-coverage-sanitized-header-hints-2026-06-20.json --receipt-source-context ../docs/data/receipt-source-context-overlay-sanitized-header-hints-2026-06-20.json --format=json > docs/data/offline-fuzzy-imported-catalog-current-corpus-2026-06-21.json
pnpm --silent --dir web identity:unsupported-code-name-candidates -- --offline-fuzzy-report ../docs/data/offline-fuzzy-imported-catalog-current-corpus-2026-06-21.json --format=json > docs/data/unsupported-code-name-candidates-current-corpus-2026-06-21.json
pnpm --silent --dir web identity:unsupported-code-name-candidate-evaluator -- --offline-fuzzy-report ../docs/data/offline-fuzzy-imported-catalog-current-corpus-2026-06-21.json --format=json > docs/data/unsupported-code-name-candidate-evaluator-current-corpus-2026-06-21.json
pnpm --silent --dir web identity:receipt-corpus-mvp-coverage-actions -- --format=json > docs/data/receipt-corpus-mvp-coverage-actions-2026-06-21.json
jq empty docs/data/offline-fuzzy-imported-catalog-current-corpus-2026-06-21.json
jq empty docs/data/unsupported-code-name-candidates-current-corpus-2026-06-21.json
jq empty docs/data/unsupported-code-name-candidate-evaluator-current-corpus-2026-06-21.json
jq empty docs/data/receipt-corpus-mvp-coverage-actions-2026-06-21.json
```

## Follow-up Local Current-Corpus Browser Smoke Verification - 2026-06-21

- The live smoke harness supports `--include-scan-details` and emits only a
  sanitized subset of matched/unmatched row fields.
- The local wrapper forwards `--include-scan-details` to the live smoke harness.
- Main demo receipt smoke passes with `3` customer-facing cheaper findings,
  `4` `matched_source_not_cheaper` rows, and browser final path `/share`.
- Persil private-code/name candidate smoke passes the zero-cheaper browser path
  with `0` products, `2` unmatched rows,
  `matched_runtime_candidate_not_cheaper=1`, `missing_code=1`, and final path
  `/chat`.
- Broad fuzzy matching remains disabled and no DB writes, alias activation, or
  arbitrary-receipt claim is made.

Verification command:

```bash
pnpm --dir web exec vitest run \
  src/lib/__tests__/local-e2e-ocr-browser-smoke-static.test.ts \
  src/lib/__tests__/live-railway-smoke-static.test.ts \
  --pool=forks --maxWorkers=1
pnpm --silent --dir web smoke:local:e2e -- \
  --expect-products 3 \
  --expect-unmatched 4 \
  --expect-unmatched-reason matched_source_not_cheaper=4 \
  --include-scan-details \
  > docs/data/local-current-corpus-runtime-candidate-browser-smoke-2026-06-21.json
pnpm --silent --dir web smoke:local:e2e -- \
  --receipt receipts/receipt-online-grocery-20260614-03-shufersal-85900812314-page1-redacted.jpg \
  --expect-filtered-only \
  --expect-products 0 \
  --expect-unmatched 2 \
  --expect-unmatched-reason matched_runtime_candidate_not_cheaper=1 \
  --expect-unmatched-reason missing_code=1 \
  --browser \
  --include-scan-details \
  > docs/data/local-current-corpus-unsupported-code-name-browser-smoke-2026-06-21.json
jq empty docs/data/local-current-corpus-runtime-candidate-browser-smoke-2026-06-21.json
jq empty docs/data/local-current-corpus-unsupported-code-name-browser-smoke-2026-06-21.json
```
