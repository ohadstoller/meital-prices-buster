# Runtime Brand/Package Candidate Profile - 2026-06-21

## Summary

This slice adds a narrow, fail-closed runtime candidate profile for receipt rows where:

- the receipt and catalog row share inferred product-brand evidence,
- package evidence agrees,
- token containment/Jaccard evidence is high enough,
- no global source-code exact-match requirement is present, and
- variant descriptors such as color/flavor/sensitivity do not conflict.

It is intended to improve private-code/no-code receipt matching from the imported full catalog without activating broad fuzzy matching or writing product truth.

## Evidence

- Offline imported-catalog report: [`offline-fuzzy-imported-catalog-brand-package-2026-06-21.json`](./offline-fuzzy-imported-catalog-brand-package-2026-06-21.json)
- Unsupported-code/name candidates: [`unsupported-code-name-candidates-brand-package-2026-06-21.json`](./unsupported-code-name-candidates-brand-package-2026-06-21.json)
- Unsupported-code/name evaluator: [`unsupported-code-name-candidate-evaluator-brand-package-2026-06-21.json`](./unsupported-code-name-candidate-evaluator-brand-package-2026-06-21.json)
- Private-code coverage: [`private-code-runtime-candidate-coverage-brand-package-2026-06-21.json`](./private-code-runtime-candidate-coverage-brand-package-2026-06-21.json)
- Private-code evaluator handoff: [`private-code-source-independent-evaluator-brand-package-2026-06-21.json`](./private-code-source-independent-evaluator-brand-package-2026-06-21.json)
- Local browser smoke: [`local-brand-package-runtime-candidate-browser-smoke-2026-06-21.json`](./local-brand-package-runtime-candidate-browser-smoke-2026-06-21.json)
- Fresh corpus rerun: [`receipt-overlap-coverage-brand-package-corpus-rerun-2026-06-21.json`](./receipt-overlap-coverage-brand-package-corpus-rerun-2026-06-21.json)
- Match-rate gate: [`receipt-corpus-match-rate-gate-brand-package-corpus-rerun-2026-06-21.json`](./receipt-corpus-match-rate-gate-brand-package-corpus-rerun-2026-06-21.json)
- Unmatched clusters: [`receipt-corpus-unmatched-clusters-brand-package-corpus-rerun-2026-06-21.json`](./receipt-corpus-unmatched-clusters-brand-package-corpus-rerun-2026-06-21.json)
- Global exact-code decision: [`receipt-corpus-global-exact-source-decision-brand-package-corpus-rerun-2026-06-21.json`](./receipt-corpus-global-exact-source-decision-brand-package-corpus-rerun-2026-06-21.json)
- MVP coverage actions: [`receipt-corpus-mvp-coverage-actions-brand-package-corpus-rerun-2026-06-21.json`](./receipt-corpus-mvp-coverage-actions-brand-package-corpus-rerun-2026-06-21.json)

## Current Result

- Accepted parsed receipt rows: `41`
- Customer-facing cheaper rows: `4`
- Located but not cheaper rows: `6`
- Rows counted as located/matched: `10`
- True unmatched rows: `31`
- Diagnostic match rate: `24.39%`
- Diagnostic majority target: `60%` / `25` located rows
- Additional located rows needed for majority: `15`

The main long receipt smoke still shows `3` customer-facing cheaper products plus `4` matched-but-not-cheaper rows. The full local corpus now has `10` located rows, but the majority gate remains blocked.

## Guardrails

- Unsupported-code/name evaluator: `17` guardrail cases, `5` true positives, `12` true negatives, `0` false positives, `0` wrong-canonical matches.
- Private-code evaluator handoff: `2` private review rows mapped, `0` evaluator-missing rows, `0` wrong candidates.
- Variant-token conflicts block candidates where the catalog row adds missing variant evidence such as color/flavor/sensitivity.

## Capability Boundaries

This slice does not:

- write DB rows,
- activate aliases,
- enable broad fuzzy/default runtime matching,
- use private receipt codes as product truth,
- claim arbitrary Hebrew receipt support,
- promote live proof, or
- make all example receipts majority-matched yet.

The next safe lane is targeted parser/source/scorer improvement for the remaining `18` private/chain-code rows and `3` no-code rows, plus exact-code source coverage for the `9` rows still missing official imported source/runtime coverage.
