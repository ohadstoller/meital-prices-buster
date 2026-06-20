# Runtime Candidate Code-Missing / Private-Code Safety - 2026-06-20

## Outcome

Runtime candidate/name matching remains flag-gated and non-persistent, but its
input contract is now stricter:

- receipt rows with no source code may use the guarded runtime candidate scorer;
- chain-private receipt codes may use the guarded scorer only after exact lookup
  misses;
- valid global barcode misses now block before scorer evaluation;
- invalid barcode-shaped codes still fail closed;
- runtime candidate matches still do not write aliases, canonical products,
  source products, prices, or any other DB truth.

The OCR parser also improves the opt-in name-only feed:

- quantity rows such as `12.40 X 3 37.20 <Hebrew product name>` preserve unit
  price and quantity evidence;
- short trailing private-code OCR fragments on name-only rows are stripped only
  inside the opt-in name-only path;
- default OCR parsing remains exact-code first and name-only rows remain behind
  `OCR_NAME_ONLY_RUNTIME_FEED_ENABLED=true` plus the runtime candidate flags.

## Evidence

Machine-readable evaluator evidence:

- [`runtime-candidate-evaluator-code-missing-private-code-2026-06-20.json`](./runtime-candidate-evaluator-code-missing-private-code-2026-06-20.json)

Summary:

- status: `runtime_candidate_guardrail_passed`
- guardrail cases: `197`
- imported catalog candidates: `25`
- positive match cases: `100`
- negative no-match cases: `97`
- false positives: `0`
- wrong-canonical matches: `0`
- true positive matches: `90`
- accepted false negatives: `10`
- `mayEnableRuntimeCandidateMatching=true`
- `mayPersistAliases=false`
- `mayPromoteBroadLiveProof=false`
- `mayWriteDb=false`

The accepted false negatives are conservative misses caused by package or
ambiguity blockers. They are not customer-facing wrong matches.

## Smoke Harness

`pnpm --dir web smoke:live` now calls `GET /api/version` directly and includes
non-secret deployment metadata in the JSON artifact:

- `version.status`
- `version.git`
- `version.railway`
- `proofContext.deployedCommitSha`
- `proofContext.deployedBranch`
- `proofContext.expectedCommitSha`

For remote runs, `proofContext.acceptedAsLatestProof` is true only when
`MEITAL_EXPECTED_DEPLOY_COMMIT_SHA` is set and matches `/api/version`.

Live Railway evidence:

- [`live-runtime-candidate-code-missing-private-code-browser-smoke-2026-06-20.json`](./live-runtime-candidate-code-missing-private-code-browser-smoke-2026-06-20.json)

The live smoke ran against deployed commit
`1ba35f95a586c6f4c531a826b4eaf0b8ae975097` after the guarded runtime
candidate flags were enabled on the `web` service:

- `RUNTIME_CANDIDATE_MATCHING_ENABLED=true`
- `RUNTIME_CANDIDATE_GUARDRAIL_ACCEPTED=true`
- `OCR_NAME_ONLY_RUNTIME_FEED_ENABLED=true`

The browser path passed with `3` matched products and `4` unmatched rows. Those
matches are still safe official-code matches for the current receipt fixture; the
run verifies deployed wiring, `/api/version` proof, OCR execution, guarded
runtime-candidate availability, and share generation, but it does not prove a new
runtime-name match from the photo corpus.

In the current API shape, `capabilityFlags.fuzzyMatchingEnabled=true` means the
guarded runtime candidate scorer is available behind the explicit flags above.
It does not mean aliases were persisted, DB truth was written, or arbitrary
runtime fuzzy matching was accepted.

## Verification

- `pnpm --dir web exec vitest run src/lib/product-identity/__tests__/runtime-candidate-scorer.test.ts src/lib/product-identity/__tests__/runtime-candidate-evaluator-report.test.ts src/lib/product-identity/__tests__/runtime-candidate-evaluator-report-cli.test.ts src/lib/server/ocr/__tests__/parse-hebrew-receipt.test.ts src/lib/__tests__/live-railway-smoke-static.test.ts --pool=forks --maxWorkers=1`
- `pnpm --dir web exec vitest run src/lib/backend/__tests__/runtime-matcher.test.ts src/app/api/scan/__tests__/route.test.ts --pool=forks --maxWorkers=1`
- `pnpm --silent --dir web identity:runtime-candidate-evaluator -- --format=json > docs/data/runtime-candidate-evaluator-code-missing-private-code-2026-06-20.json`
- `jq '.status, .counts, .guardrail.counts, .capabilityFlags, .blockers' docs/data/runtime-candidate-evaluator-code-missing-private-code-2026-06-20.json`

## Remaining Gate

This does not claim arbitrary Hebrew receipt support and does not enable broad
runtime fuzzy matching. New runtime-name photo coverage still needs source-backed
rows that the OCR parser can extract without a global code. Future browser
release evidence must continue to show no unsafe cheaper claims.
