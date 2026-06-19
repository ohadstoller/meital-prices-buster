# Main Deploy Live Proof - 2026-06-19

## Result

`main` was fast-forwarded to the verified `codex/frontend-copy-ux` branch state and pushed to GitHub at commit `32f3ead22452b4e2dee94e26b97c1eac5d12105e`.

The public Railway app at `https://web-production-f564a.up.railway.app` now returns the corrected receipt unit-price behavior for the ignored Rami Levy fixture:

- matched cheaper findings: `1`
- unmatched or filtered rows: `7`
- browser flow: upload -> OCR -> chat -> share
- share response: PNG
- active-alias matching: enabled
- fuzzy matching: disabled

Evidence: [`live-main-name-cleanup-pesek-alias-ocr-browser-smoke-2026-06-19.json`](./live-main-name-cleanup-pesek-alias-ocr-browser-smoke-2026-06-19.json)

## Verification

- `git ls-remote origin refs/heads/main refs/heads/codex/frontend-copy-ux` showed both refs at `32f3ead22452b4e2dee94e26b97c1eac5d12105e`.
- The first public smoke after push still returned stale `2` / `6`; the second poll returned the corrected `1` / `7`.
- Full live browser smoke passed with the corrected `1` / `7` expectation.
- `jq empty` passed on the live browser smoke artifact.

## Remaining Infra Blocker

Authenticated Railway CLI readback is still blocked by expired OAuth:

`invalid_grant: grant request is invalid. Please run railway login again.`

Because Railway deployment metadata could not be read back, the smoke artifact keeps `proofContext.acceptedAsLatestProof=false` and `proofContext.freshness=remote_deploy_freshness_unverified`. The public behavior is verified; deploy metadata readback remains a separate infra cleanup task.

## Boundaries

- This is a controlled OCR/browser proof for the available ignored receipt fixture.
- This does not claim arbitrary Hebrew receipt support.
- This does not enable fuzzy matching.
- Broad source-backed alias coverage remains blocked by evaluator/source-review gates.
