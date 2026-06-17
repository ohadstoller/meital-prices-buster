# Test Spec: E2E Source/OCR/Alias Evidence Packets

## Unit / CLI Tests

Add a Vitest CLI test that creates temporary JSON inputs and runs:

```bash
node scripts/backend-readiness/mvp-e2e-evidence-packet-report.mjs \
  --source-import-readiness <tmp> \
  --ocr-benchmark-report <tmp> \
  --alias-evaluator-prep <tmp> \
  --promotion-queue <tmp> \
  --railway-source-status <tmp>
```

Assertions:

- `artifact = "mvp_e2e_evidence_packet_report"`.
- Status is blocked-valid in the current 0-import-candidate state.
- Capability flags for DB writes, imports, OCR feed, aliases, fuzzy matching, and broad live proof are all false.
- Already-seeded source packets and one-chain source-review packets are counted separately.
- Strict import candidate count is 0.
- OCR label packet reports 0 usable redacted receipts and 10 required target receipts.
- Alias review candidate count is preserved while activation/runtime flags stay false.
- Controlled import eligibility is false.

## Static Verification

- Generated JSON must pass `jq empty`.
- Regenerating the report and diffing after removing `generated_at` should be stable.
- Markdown evidence must summarize status, counts, blockers, and next lane recommendations.

## Regression Verification

- Run the new targeted test.
- Run existing related report tests:
  - MVP E2E promotion queue.
  - broader source coverage decision.
  - OCR benchmark ground-truth report.
  - alias evaluator prep report.
- Run typecheck, full tests, and lint before completion.

## Deployment Verification

If code/docs are committed and pushed, manually deploy to Railway because GitHub auto-deploy is still not connected. Then run the live smoke against the controlled receipt fixture and confirm the deployed app still returns health, OCR test-only intake, 2 matched / 7 unmatched, and share PNG.
