# E2E Source/OCR/Alias Evidence Packets Context

## Task Statement

Handle the next MVP E2E batch:

1. Railway GitHub source connection.
2. Broader official source coverage.
3. OCR benchmark labeling workflow.
4. Alias/source-review packet.
5. Controlled import + evaluator + live smoke only if evidence gates permit it.

## Desired Outcome

Create an implementation-ready, machine-readable evidence handoff that turns the current OCR/source/alias artifacts into concrete review packets and blocked/promotable next actions. Keep DB writes, source imports, store-price imports, alias activation, fuzzy matching, OCR runtime-feed acceptance, and broad live proof disabled unless current evidence explicitly permits promotion.

## Known Facts / Evidence

- Railway CLI auth is `manager@studiohess.org`; project `Meital`, service `web`, environment `production`.
- Railway `web` service is healthy but still reports `source.repo = null`.
- The Railway CLI has no dedicated GitHub source-connect command and no `RAILWAY_API_TOKEN` is present for GraphQL `serviceConnect`.
- Current source-import readiness has `new_import_candidate_count = 0`.
- Current source-import readiness has 2 already-seeded two-chain source codes and 4 one-chain-only official-source candidates.
- OCR ground-truth benchmark report has 0 usable labeled redacted receipts.
- Alias evaluator prep has 1 review-only candidate and no activation/runtime permissions.
- MVP E2E promotion queue has 0 promotable queues and 7 blocked queues.
- Controlled deployed smoke is available for the ignored Rami Levy fixture, currently 2 matched / 7 unmatched.

## Constraints

- Do not manually type receipt products into production tables.
- Do not import source rows or store prices unless official evidence plus strict gates permit it.
- Do not activate aliases, run broad fuzzy matching, or feed OCR output into runtime matching from benchmark acceptance.
- Do not commit raw receipt images, local receipt paths, OCR provider payloads, or secrets.
- Keep existing frontend/deployment behavior intact.
- Leave unrelated dirty architecture/spec/archive files unstaged.

## Unknowns / Open Questions

- Railway GitHub source connection requires dashboard authorization or a usable Railway API token.
- Broader official source strategy still needs a concrete catalog/store expansion policy before downloads/imports widen.
- OCR benchmark acceptance needs redacted ground-truth labels and provider metrics.

## Likely Codebase Touchpoints

- `web/scripts/backend-readiness/**`
- `web/scripts/ocr/**`
- `web/scripts/product-identity/**`
- `web/package.json`
- `web/src/lib/**/__tests__/**`
- `docs/data/**`
- `docs/STATUS.md`
