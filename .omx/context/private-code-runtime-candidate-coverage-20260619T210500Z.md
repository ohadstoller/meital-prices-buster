# Private-Code Runtime Candidate Coverage Context

## Goal

Turn the current private/non-global receipt-code gap into a machine-readable, fail-closed diagnostic before enabling any runtime name or fuzzy behavior.

## Inputs

- `docs/data/receipt-corpus-broader-source-evidence-2026-06-19.json`
- `docs/data/offline-fuzzy-imported-catalog-candidates-2026-06-19.json`

## Constraints

- Report only. Do not write DB truth, aliases, source rows, canonical products, or store prices.
- Keep runtime candidate matching, active aliases, fuzzy matching, and live proof disabled.
- Treat private/non-global receipt codes as blocked unless a later evaluator gate proves a specific safe runtime candidate path.
- Preserve receipt unit-price context so quantity/subtotal rows cannot become false savings evidence.

## Expected Output

- A CLI report under `identity:private-code-runtime-candidates`.
- Machine-readable and markdown evidence under `docs/data/`.
- Focused regression tests proving all capability flags remain false.
- `docs/STATUS.md` update only for changed project reality.
