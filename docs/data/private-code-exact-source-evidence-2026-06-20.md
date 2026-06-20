# Private-Code Exact Source Evidence - 2026-06-20

## Summary

This strict diagnostic checks whether the current private/non-global receipt
codes can be matched by exact source item code inside the official imported
catalog for the detected receipt chain.

This is intentionally narrower than fuzzy/name matching. It asks only whether a
receipt private code such as a chain-local source code already exists as an
official `source_item_code` for the same chain. The report is read-only and does
not write DB truth rows, activate aliases, enable runtime matching, enable fuzzy
matching, or promote live proof.

## Evidence

- Exact private/source-code report:
  [`private-code-exact-source-evidence-sanitized-fixture-manifest-2026-06-20.json`](./private-code-exact-source-evidence-sanitized-fixture-manifest-2026-06-20.json)
- Full-catalog readiness aggregation:
  [`full-catalog-runtime-readiness-private-code-exact-source-2026-06-20.json`](./full-catalog-runtime-readiness-private-code-exact-source-2026-06-20.json)
- Input private-code coverage:
  [`private-code-runtime-candidate-coverage-sanitized-fixture-manifest-2026-06-20.json`](./private-code-runtime-candidate-coverage-sanitized-fixture-manifest-2026-06-20.json)
- Input catalog fixture:
  `tmp/offline-fuzzy-imported-catalog-fixture-2026-06-20.json` (local generated fixture, not committed)

## Results

- Private/non-global receipt rows checked: `22`.
- Rows with receipt chain context: `22`.
- Rows missing receipt chain context: `0`.
- Exact same-chain source-code rows found in the imported catalog: `0`.
- Rows with exact same-chain source-code evidence: `0`.
- Rows with exact same-chain current price evidence: `0`.
- Rows with exact other-chain-only source-code evidence: `0`.
- Ambiguous exact same-chain rows: `0`.
- Review-only exact private/source-code candidates: `0`.
- Full-catalog readiness now exposes `private_code_exact_source_overlap_missing`
  as an explicit blocker.

## Gate Decisions

- Exact private/source-code runtime enablement stays blocked because the current
  imported catalog has no exact same-chain source-code hits for these rows.
- Controlled import/evaluator is skipped because there are no exact private-code
  candidates to promote.
- Runtime fuzzy/name matching remains disabled.
- Active aliases remain unchanged.
- DB writes remain disallowed by this report.
- Arbitrary Hebrew receipt support remains unclaimed.

## Verification

- `pnpm --dir web exec vitest run src/lib/product-identity/__tests__/private-code-exact-source-evidence-report-cli.test.ts --pool=forks --maxWorkers=1`
- `pnpm --dir web exec tsc --noEmit --pretty false`
- `pnpm --silent --dir web identity:private-code-exact-source-evidence -- --private-code-coverage ../docs/data/private-code-runtime-candidate-coverage-sanitized-fixture-manifest-2026-06-20.json --catalog-fixture ../tmp/offline-fuzzy-imported-catalog-fixture-2026-06-20.json --format=json`
- `pnpm --silent --dir web identity:full-catalog-runtime-readiness -- --private-code-exact-source-evidence ../docs/data/private-code-exact-source-evidence-sanitized-fixture-manifest-2026-06-20.json --format=json`
