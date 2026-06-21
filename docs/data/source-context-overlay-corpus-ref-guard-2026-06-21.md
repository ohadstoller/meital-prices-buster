# Source-Context Overlay Corpus-Ref Guard — 2026-06-21

## Outcome

The offline imported-catalog fuzzy report now fails closed when a receipt source-context overlay declares an `input_refs.corpus_ref` that does not match the coverage artifact passed to the report.

This prevents sanitized receipt ids such as `ignored_local_receipt_019` from accidentally inheriting chain/store context from an older corpus rerun.

## Evidence

- Targeted regression: `pnpm --dir web exec vitest run src/lib/product-identity/__tests__/offline-fuzzy-imported-catalog-report-cli.test.ts --pool=forks --maxWorkers=1`
- Result: 9 tests passed.
- Real stale-overlay check: running the current local corpus coverage with `receipt-source-context-overlay-fallback-filter-2026-06-21.json` now exits non-zero with `Receipt source context corpus_ref does not match coverage input`.
- Fresh temporary context rerun for `local-corpus-located-counters-smoke-2026-06-21.json` emitted 16 contexts, but none for `ignored_local_receipt_019`.
- Fresh temporary offline scorer rerun with the matching context emitted 3 review candidates and 0 strong review candidates across the 42 parsed corpus rows.

## Unknown-Market Receipt Impact

The unknown-market receipt remains at 0 safe matches after this correction. That is expected because the corrected context run does not assign Shufersal/Rami Levy context to that receipt, and its rows remain private-code/global-code-miss/name-only evidence without a safe source-backed match.

This guard moves the MVP forward by preventing false-positive source-context decisions before broader guarded matching work.

## Gates

- DB writes: not performed.
- Alias activation: not performed.
- Runtime fuzzy matching: not enabled.
- Live proof: not promoted.
- Arbitrary Hebrew receipt support: still not claimed.
