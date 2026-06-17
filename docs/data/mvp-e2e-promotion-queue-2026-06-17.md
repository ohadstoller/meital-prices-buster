# MVP E2E Promotion Queue - 2026-06-17

## Scope

Read-only promotion queue for the next full E2E MVP gates. It aggregates the current source-import readiness, OCR benchmark readiness, alias/evaluator prep, and controlled deployed browser smoke evidence into one fail-closed decision artifact.

Machine-readable artifact: [`mvp-e2e-promotion-queue-2026-06-17.json`](./mvp-e2e-promotion-queue-2026-06-17.json)

## Result

- status: `blocked_valid_no_promotions_available`
- promotable queues now: `0`
- blocked queues now: `7`
- current safe source-import candidates: `0`
- usable redacted OCR benchmark receipts: `10`
- usable redacted OCR benchmark receipts with product-line labels: `10`
- human-labeled OCR product lines: `36`
- OCR benchmark receipts with expected totals: `3`
- alias review candidates: `1`
- controlled fixture smoke available: `true`
- controlled fixture match count: `2`
- controlled fixture unmatched count: `7`

## Decisions

- Do not write DB/source/store-price rows from this queue.
- Do not accept OCR benchmark/parser output for runtime matching.
- Do not auto-accept or activate aliases.
- Do not enable fuzzy matching.
- Do not promote broad/arbitrary Hebrew receipt live proof.
- The deployed controlled fixture proof remains useful release evidence, but only for the exact ignored local fixture.

## Next Evidence Needed

- Broader official two-chain source evidence beyond the locked selected-store result.
- OCR provider/parser metrics for the 10 labeled redacted OCR benchmark candidates.
- Receipt-total detection is still unproven; 3 benchmark receipts now have expected totals, but parser/provider output does not expose detected totals for comparison.
- Human/source review for the one offline alias candidate before any alias evaluator promotion.
- DB-backed evaluator rerun with `0` false positives after any import or alias promotion.
- Live browser smoke after each strict promotion.

## Railway Source Connection Note

GitHub auto-deploy remains unresolved. Railway docs describe service source connection through Service Settings or Public API `serviceConnect`; current read-back still shows `web_source = null`, local CLI auth needs `railway login`, and the latest usable dashboard retry showed the target repo but re-entered the GitHub Railway App install/config flow instead of binding the repo to the service.
