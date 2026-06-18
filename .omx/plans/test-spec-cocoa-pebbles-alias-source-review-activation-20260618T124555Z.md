# Test Spec: Cocoa Pebbles Alias Source-Review Activation Slice

Generated: 2026-06-18T12:45:55Z

## Targeted Tests

- `alias-promotion-gate-report` accepts supplemental gold/review artifacts and approves only when all matched true-positive cases have source-review decisions.
- `alias-promotion-gate-report` fails closed on duplicate supplemental case IDs.
- `activate-approved-aliases` dry-run produces a no-write activation plan from an approved gate report.
- `activate-approved-aliases` rejects non-approved gate reports.
- `activate-approved-aliases --write` fails closed without DB configuration.

## CLI Verification

- Run row-bearing alias promotion gate with supplemental Cocoa Pebbles artifacts.
- Run activation dry-run against the generated gate report.
- Run activation write only if DB config is present.

## Broader Verification

- Targeted Vitest files for promotion gate and activation script.
- Typecheck.
- Lint.
- Full test suite if targeted checks pass.
- Local OCR/browser E2E only after aliases are actually active in a configured DB.

## Expected Evidence Artifacts

- `docs/data/source-backed-alias-gold-review-cocoa-pebbles-2026-06-18.json`
- `docs/data/alias-promotion-gate-cocoa-pebbles-2026-06-18.json`
- `docs/data/approved-alias-activation-cocoa-pebbles-2026-06-18.json`
- `docs/data/cocoa-pebbles-alias-source-review-activation-2026-06-18.md`
