# Local E2E After Runtime Private-Code Guard

Date: 2026-06-20

## Result

Passed.

The local full-catalog OCR/API/browser smoke still reaches:

- Google Vision OCR execution.
- DB-backed `/api/scan`.
- `3` safe cheaper matched products.
- `4` unmatched or filtered rows.
- `/api/chat-step`.
- share PNG generation.
- browser final path `/share`.

This confirms the runtime private-code source-context guard did not regress the
current controlled full-catalog local E2E proof.

## Command

```bash
DATABASE_URL='postgresql:///meital_runtime_candidate_e2e_20260619_2008' \
NEXT_PUBLIC_ENABLE_MOCKS=false \
OCR_GOOGLE_VISION_TEST_ONLY_ENABLE_EXECUTION=true \
OCR_NAME_ONLY_RUNTIME_FEED_ENABLED=true \
RUNTIME_CANDIDATE_GUARDRAIL_ACCEPTED=true \
RUNTIME_CANDIDATE_MATCHING_ENABLED=true \
pnpm --dir web smoke:local:e2e -- \
  --receipt /Users/ohadstoller/Development/meital-prices-buster/receipts/receipt-sample-20260610-05-rami-levy-long-327.jpg \
  --port 3012 \
  --database-url 'postgresql:///meital_runtime_candidate_e2e_20260619_2008' \
  --expect-products 3 \
  --expect-unmatched 4
```

The first attempt failed before app logic because a relative receipt path
resolved one directory too high. The rerun used the absolute ignored local
receipt path and passed.

## Evidence

Machine-readable artifact:
[`local-e2e-after-private-code-guard-smoke-2026-06-20.json`](./local-e2e-after-private-code-guard-smoke-2026-06-20.json)

## Gates That Did Not Move

- No DB writes.
- No alias activation.
- No broad fuzzy matching.
- No arbitrary Hebrew receipt support claim.
- No live-proof promotion.
- No Railway deploy/readback claim.
