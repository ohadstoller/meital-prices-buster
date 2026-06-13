# Backend Gold-Set Source Review Packet Context

## Task Statement

Create the next backend MVP data-bearing support slice: a DB-independent gold-set source-review packet for the locked Shufersal + Rami Levy proof scope.

## Desired Outcome

The repository exposes a read-only, deterministic packet that reviewers can use to inspect the current 52-case MVP gold set by review queue before evaluator/API/import work begins.

## Known Facts / Evidence

- `docs/data/mvp-gold-set.json` contains 52 draft cases.
- Current static triage reports 13 static-evidence reviewable cases, 22 missing-source cases, 3 barcode live-proof blocked cases, 12 negative safety cases, 2 ambiguous manual-review cases, and 0 invalid contracts.
- Existing code in `web/src/lib/product-identity/gold-set-review-triage.ts` already partitions the gold set without enabling evaluator, live-proof, alias activation, DB access, OCR, import, or matching behavior.
- Existing CLI and tests under `web/scripts/product-identity/gold-set-review-triage-report.ts` and `web/src/lib/product-identity/__tests__/gold-set-review-triage*` provide patterns for deterministic static reports.

## Constraints

- Keep the slice DB-independent, read-only, and non-executable with respect to imports, runtime matching, OCR, API routes, frontend, Railway, aliases, and DB writes.
- Do not change gold-set case truth, approve labels, activate aliases, or mark any case evaluator/live-proof ready.
- Keep unrelated dirty files unstaged and untouched.
- Use the existing product-identity module boundaries and report CLI patterns.

## Unknowns / Open Questions

- Human reviewers still need to approve or reject gold-set evidence after this packet exists.
- Barcode placeholders and receipt-demo input gaps remain blockers for later slices.

## Likely Codebase Touchpoints

- `web/src/lib/product-identity/gold-set-review-triage.ts`
- `web/src/lib/product-identity/index.ts`
- `web/scripts/product-identity/`
- `web/src/lib/product-identity/__tests__/`
- `docs/data/`
- `docs/STATUS.md`
