# PRD: Code-Bearing OCR Miss Broader Source Coverage

## Decision

Treat the current code-bearing OCR misses as source-reviewed but still customer-facing blocked: exact official evidence exists, but no row is strictly cheaper than the receipt price. Therefore there is no controlled import, no alias activation, and no live-smoke rerun from this slice.

## Scope

- Create a dated evidence artifact summarizing code-bearing OCR misses after the broader proof-store policy.
- Include:
  - current matched/unmatched counts,
  - remaining `no_seed_source_match` codes,
  - official source evidence counts,
  - cheapest official prices,
  - blocker reasons,
  - capability flags kept closed.
- Update `docs/STATUS.md` with the new blocked-valid source-coverage result.

## Out Of Scope

- DB writes/imports.
- Runtime matcher changes.
- Parser changes.
- Alias activation.
- Fuzzy/runtime candidate activation.
- Browser/live smoke rerun unless a new safe match appears.

## Acceptance Criteria

- JSON evidence validates with `jq`.
- Report states `new_customer_facing_cheaper_candidates=0`.
- Report lists `7290000189192` and `7290016272796` with source evidence and not-cheaper blocker reasons.
- `docs/STATUS.md` records that code-bearing misses remain blocked by cheaper-only policy.

## Verification

- `jq empty docs/data/code-bearing-ocr-miss-broader-source-coverage-2026-06-19.json`
- Content assertion for candidate count and blocked flags.
- `git diff --check`
