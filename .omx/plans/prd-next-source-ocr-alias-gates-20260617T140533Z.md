# PRD: Next Source/OCR/Alias Gates Batch - 2026-06-17

## Objective

Advance the next MVP E2E readiness batch without weakening source, OCR, alias, import, evaluator, or live-proof gates.

## Scope

- Refresh Railway source-connection/auth evidence as far as current non-destructive access allows.
- Convert the OCR benchmark worklist from empty placeholders to 10 sanitized redacted receipt candidates.
- Keep OCR benchmark acceptance blocked until human product-line/price/total labels and provider metrics exist.
- Lock the broader official source/store strategy as evidence-only before any import.
- Re-evaluate alias/source-review readiness without activating aliases.
- Run controlled import/evaluator/live smoke only if new strict candidates appear.

## Decisions

- Railway GitHub auto-deploy remains blocked until `source.repo` is connected through an unblocked dashboard session or API `serviceConnect`.
- The current OCR benchmark has enough redacted receipt candidates for the 10-receipt worklist, but not enough human labels or provider metrics.
- Broader source/store work must inspect official/public Shufersal and Rami Levy rows as source evidence only.
- One-chain packets remain blocked until missing-chain source evidence exists or a broader policy is explicitly approved.
- Alias candidates remain review-only and cannot feed runtime matching.
- Controlled import remains non-runnable while strict import candidate count is `0`.

## Exclusions

- No DB writes, imports, source downloads, alias activation, runtime fuzzy matching, OCR acceptance, API/frontend behavior changes, Railway deploy, or live-proof promotion.

## Acceptance

- All generated reports remain fail-closed.
- OCR report distinguishes redacted candidate availability from missing labels/metrics.
- Promotion queue and aggregate packet agree on OCR/source/alias/import blockers.
- `docs/STATUS.md` names the current blockers and next lane.
