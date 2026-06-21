# Runtime Hebrew Token-Variant Scorer Evidence — 2026-06-21

## Scope

This slice aligns runtime candidate scoring with the conservative Hebrew token
variants already used by the offline imported-catalog scorer. It is a scoring
quality fix only.

It does not enable broad fuzzy matching, activate aliases, write DB rows, import
catalog truth, or claim arbitrary Hebrew receipt support.

## Runtime Change

Runtime candidate scoring now evaluates token overlap with the shared
candidate-scoring tokenizer. This keeps Hebrew morphology variants such as
`חטיפים` / `חטיפי` from creating a false `token_overlap_too_low` blocker while
leaving the existing minimum-score, ambiguity, barcode, package, percent, and
brand/manufacturer gates unchanged.

Exact normalized-name evidence remains stricter than token overlap: morphology
variants can improve `token_jaccard` / `token_containment`, but they do not turn
different normalized names into `normalized_name_exact` matches.

The regression case `חטיפים מתוקים עלית 390 גרם` vs
`מיקס מיני חטיפי עלית390ג` now fails closed as `low_score` instead of failing
earlier on token overlap. That row is still not a runtime match.

## Evidence

- Runtime scorer regression:
  `pnpm --dir web exec vitest run src/lib/product-identity/__tests__/runtime-candidate-scorer.test.ts --pool=forks --maxWorkers=1`
  passed with `12` tests.
- Focused evaluator/report tests:
  `pnpm --dir web exec vitest run src/lib/product-identity/__tests__/runtime-candidate-scorer.test.ts src/lib/product-identity/__tests__/unsupported-code-name-candidate-evaluator-report-cli.test.ts src/lib/product-identity/__tests__/private-code-source-independent-evaluator-report-cli.test.ts --pool=forks --maxWorkers=1`
  passed with `21` tests.
- Machine-readable evaluator evidence:
  [`unsupported-code-name-candidate-evaluator-runtime-hebrew-token-variants-2026-06-21.json`](./unsupported-code-name-candidate-evaluator-runtime-hebrew-token-variants-2026-06-21.json)
  reports `blocked_guardrails_ready_runtime_smoke_required`, `6` guardrail
  cases, `0` false positives, and `0` wrong-canonical matches.
- Source-independent private-code handoff evidence:
  [`private-code-source-independent-evaluator-runtime-hebrew-token-variants-2026-06-21.json`](./private-code-source-independent-evaluator-runtime-hebrew-token-variants-2026-06-21.json)
  reports `blocked_evaluator_ready_runtime_smoke_required`, `1` private review
  candidate row, `6` guardrail cases, `0` false positives, and `0`
  wrong-canonical matches.
- Local OCR/browser smoke:
  [`local-runtime-hebrew-token-variant-unsupported-code-browser-smoke-2026-06-21.json`](./local-runtime-hebrew-token-variant-unsupported-code-browser-smoke-2026-06-21.json)
  passed with guarded runtime-candidate flags enabled. The Persil private-code
  row was recognized and withheld as `matched_runtime_candidate_not_cheaper`;
  the second row remained `missing_code`.

## Current Gate

The runtime scorer is now consistent with the offline scorer for Hebrew token
variants, and the single Persil unsupported-code candidate has local real-flow
proof. This does not move the broader corpus-majority gate because it is a
matched-but-not-cheaper row already tracked as located coverage, not a new
customer-facing cheaper finding.

- runtime candidate matching remains flag-gated;
- broad fuzzy matching remains disabled;
- alias activation remains disabled;
- DB writes remain blocked by this evidence;
- live-proof promotion remains blocked.
