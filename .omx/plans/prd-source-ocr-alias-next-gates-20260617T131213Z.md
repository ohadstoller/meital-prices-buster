# PRD: Source/OCR/Alias Next Gates Refresh

## Decision

Refresh the current source/OCR/alias handoff without changing runtime behavior. The batch keeps Railway auto-deploy, broader source/store decisions, OCR benchmark acceptance, one-chain source packets, alias activation, evaluator promotion, and controlled import fail-closed until explicit evidence exists.

## Lanes

- Railway GitHub source connection: Standard / Infra.
- Broader official source/store strategy: Strict planning.
- OCR benchmark labeling with 10 redacted receipts: Standard tooling, Strict acceptance.
- One-chain source packet decisions: Strict.
- Alias/source-review + evaluator gate: Strict.
- Controlled import if candidates appear: Strict.

## Scope

- Attempt the Railway dashboard source connection and record the precise blocker if auth prevents completion.
- Keep `source.repo` readback as the source of truth for GitHub auto-deploy status.
- Materialize the OCR benchmark ground-truth artifact as a 10-slot pending redacted-receipt worklist.
- Extend the E2E evidence packet with explicit one-chain packet decisions, OCR receipt-slot counts, and separate strict-import-review availability versus controlled-import runnability.
- Regenerate evidence JSON/Markdown and update `docs/STATUS.md`.

## Exclusions

- No DB writes, imports, migrations, source downloads, OCR provider execution, runtime matching changes, alias activation, fuzzy matching, API/frontend changes, or live-proof promotion.
- Do not commit raw receipt images, receipt paths, OCR payloads, or secrets.

## Acceptance

- Railway status records dashboard reachability, target repo visibility, and any GitHub auth blocker.
- OCR benchmark remains blocked with 10 pending slots, 0 usable redacted receipts, and parser feed disabled.
- One-chain official source packets remain blocked with explicit decisions.
- Controlled import remains non-runnable unless a later strict slice approves source packets, price evidence, DB dry-run/write policy, evaluator rerun, and zero false positives; new strict candidates only make review available.
- All capability flags that could promote DB/OCR/alias/live proof remain false.
