# Selected-Store Catalog Search Import Plan - 2026-06-19

## Outcome

The read-only full selected-store catalog-search import planner is implemented
and runnable.

This is a dry-run planner only. It does not write canonical products, source
products, aliases, store prices, or runtime fuzzy state.

## Evidence

- Machine-readable report:
  [`selected-store-catalog-search-import-plan-2026-06-19.json`](./selected-store-catalog-search-import-plan-2026-06-19.json)
- Policy:
  [`broader-catalog-search-expansion-policy-2026-06-19.md`](./broader-catalog-search-expansion-policy-2026-06-19.md)
- CLI:
  `pnpm --dir web db:report:selected-store-catalog-search-import-plan`

Local disposable Postgres dry-run summary:

- staging snapshot: `11`
- staging rows inspected: `12,959`
- searchable source rows: `11,632`
- grouped global-code candidates: `1,008`
- grouped global source rows: `2,016`
- single-source searchable rows: `9,616`
- ambiguous global-code groups: `594`
- unsupported rows: `139`
- duplicate selected-store rows: `0`

Code-kind counts:

- `global_ean13`: `12,373`
- `global_upca`: `135`
- `chain_private`: `312`
- `invalid`: `139`

## Guardrails

The planner keeps all write and promotion flags false:

- active aliases written: `false`
- alias activation allowed: `false`
- canonical products written: `false`
- source products written: `false`
- store prices written: `false`
- fuzzy matching allowed: `false`
- live proof promoted: `false`

## Interpretation

This is the first concrete implementation step toward full selected-store
catalog searchability. It shows there is enough official selected-store staging
data to expand exact-code search coverage substantially, but it also keeps the
risky groups visible:

- same global code with compatible quantity/unit can become grouped canonical
  candidates in a later controlled import;
- one-store-only rows can become searchable single-source rows, but not
  cross-store equivalence proof;
- ambiguous global-code groups remain blocked until guardrails or data cleanup
  prove they are safe;
- unsupported/invalid source codes remain blocked.

Customer-facing product cards still require strictly cheaper official evidence
after import. Searchable catalog coverage is not the same as a cheaper finding.

## Controlled Import Follow-Up

The next strict implementation slice was controlled import dry-run/write for
the planner-approved rows:

1. import grouped global-code candidates and single-source searchable rows from
   the selected-store snapshot;
2. write only inactive barcode aliases;
3. keep active aliases and runtime fuzzy disabled;
4. rerun evaluator/readiness checks;
5. run local OCR/API/browser smoke and verify equal/more-expensive matches stay
   filtered.

Status: the controlled local import is implemented and documented in
[`selected-store-catalog-search-import-local-2026-06-19.md`](./selected-store-catalog-search-import-local-2026-06-19.md).
The local import verified `10,303` inactive barcode aliases, `11,304` source
rows, and `11,304` store-price rows with content-bound DB checks and no active
aliases or fuzzy matching.

The evaluator/readiness part is still open: the existing MVP evaluator is
proof-scope-specific and invalidates after the broader local catalog import.
The next strict slice is an expanded-catalog evaluator/readiness report, before
any local/browser/Railway smoke can be used as release evidence for the broader
catalog.
