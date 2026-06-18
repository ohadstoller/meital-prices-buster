# Source-Backed Alias Candidate + Promotion Gate - 2026-06-18

## Result

Tasks 3 and 4 from the official catalog staging + alias promotion plan are implemented as read-only tooling:

- `pnpm --dir web identity:source-backed-alias-candidates -- --staging-report <official-catalog-staging-report.json>`
- `pnpm --dir web identity:alias-promotion-gate -- --candidate-report <source-backed-alias-candidates.json>`

The candidate report consumes official staging rows, OCR parsed receipt labels, and the current canonical seed fixture. It emits review-only aliases with score bands, hard gates, source evidence refs, and literal false capability flags for auto-accept, alias activation, runtime alias matching, DB writes, fuzzy matching, and live proof.

The promotion gate evaluates only evaluator-eligible candidates against the 52-case gold set and human-review artifact. It requires:

- zero false-positive alias matches,
- zero wrong-canonical matches,
- no ambiguous normalized alias across canonicals,
- at least one true-positive gold-set match for every promotable candidate,
- source-review decisions for matched gold cases.

Even when the gate is clean, it only approves a separate alias-activation slice; it does not write or activate aliases itself.

## Current Repo Evidence

The committed source-cross-reference artifact contains official source-file metadata but not row-bearing `PriceFull` payloads for the staging CLI. Running the safe read-only chain against current committed data therefore stays blocked:

```bash
pnpm --silent --dir web db:stage:official-catalog -- --official-source-evidence ../docs/data/receipt-source-cross-reference-2026-06-17.json
pnpm --silent --dir web identity:source-backed-alias-candidates -- --staging-report /tmp/official-catalog-staging-report.json
pnpm --silent --dir web identity:alias-promotion-gate -- --candidate-report /tmp/source-backed-alias-candidates.json
```

Observed fail-closed summary:

- staging rows: `0`,
- OCR parsed rows inspected: `40`,
- source-backed receipt rows: `0`,
- source-backed alias candidates: `0`,
- evaluator-eligible candidates: `0`,
- simulated gold-set matches: `0`,
- false positives: `0`,
- activation allowed: `false`.

## Verification

Passed:

```bash
pnpm --dir web exec vitest run src/lib/product-identity/__tests__/source-backed-alias-candidate-report-cli.test.ts src/lib/product-identity/__tests__/alias-promotion-gate-report-cli.test.ts --pool=forks --maxWorkers=1
pnpm --dir web exec tsc --noEmit
pnpm --dir web lint
```

`pnpm --dir web lint` still reports only the existing `web/public/mockServiceWorker.js` unused-disable warning.

## Next Slice

Feed a row-bearing official staging report from local/public `PriceFull*.gz` files, then rerun:

1. source-backed alias candidate generation,
2. alias promotion gate,
3. source-review decision intake for any positive candidate,
4. runtime active-alias exact-name matching only if the gate is clean.

No active aliases, fuzzy matching, DB writes, or live-proof promotion are enabled by this slice.
