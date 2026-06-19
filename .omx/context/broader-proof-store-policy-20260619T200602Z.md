# Broader Proof-Store Policy Context

## Task

Codify why the live comparison scope currently includes broader proof stores and what evidence is required before any future store participates in customer-facing cheaper findings.

## Desired Outcome

The docs should make it clear that Meital is comparing against an approved evidence-store set, not a hidden all-market search and not only the original two physical proof stores. Broader stores are allowed only when imported source/product/price rows are content-bound to official source rows and runtime still returns only strictly cheaper exact-code evidence.

## Known Facts

- Live Railway smoke now reports `comparisonScope.mode=approved_evidence_store_set`, `chainCount=2`, `storeCount=4`, `includesBroaderProofStores=true`.
- The two broader proof stores are Rami Levy store `001` and Rami Levy store `005`.
- The broader rows were imported by the strict broader-store exact-code cheaper import slice.
- Both broader rows are global EAN-13 exact-code rows from official Rami Levy `PriceFull` files and were cheaper than the controlled receipt unit price.
- Fuzzy matching and runtime candidate matching remain disabled in the live proof.

## Constraints

- Do not write DB truth.
- Do not change runtime matching.
- Do not activate aliases or fuzzy matching.
- Do not claim arbitrary Hebrew receipt support.
- Keep unrelated dirty files untouched.

## Likely Touchpoints

- `docs/data/broader-store-exact-code-cheaper-import-2026-06-19.md`
- `docs/data/live-broader-evidence-scope-browser-smoke-2026-06-19.md`
- `docs/STATUS.md`
