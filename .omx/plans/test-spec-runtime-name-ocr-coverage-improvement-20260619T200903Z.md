# Test Spec: Runtime Name OCR Coverage Improvement

## Static Evidence

- Generated JSON report validates with `jq empty`.
- Report contains counts for:
  - no-code rows,
  - low/private-code rows,
  - truncated-name rows,
  - accepted runtime-name candidates,
  - blocked runtime-name candidates.

## Safety Assertions

- Report capability flags keep:
  - `runtimeCandidateMatchingEnabledByDefault=false`
  - `fuzzyMatchingAllowed=false`
  - `dbWritesAllowed=false`
  - `aliasActivationAllowed=false`
  - `arbitraryReceiptSupportClaimAllowed=false`

## Tests If Code Changes

- Parser tests for any changed no-code/truncated-name extraction.
- Runtime candidate scorer tests for any changed threshold/blocker.
- Report CLI test for blocker summary shape.

## Smoke

- Local OCR/API/browser smoke is required only if a parser/scorer behavior change could affect runtime scan output.
- Railway/live smoke is out of scope unless runtime flags or customer-facing behavior changes.
