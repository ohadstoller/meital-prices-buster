# PRD: Selected-Store Source-Review Packet

## Objective

Turn the 14 identity-risked selected-store expansion candidates into a reviewer-friendly, machine-readable source-review packet without approving imports.

## Scope

- Consume `docs/data/selected-store-review-queues-2026-06-19.json`.
- Emit one source-review packet per two-store candidate.
- Preserve official source row refs, item names, quantities, prices, and identity risks.
- Provide explicit reviewer options while defaulting every decision to pending/blocked.

## Acceptance Criteria

- The packet contains all 14 candidate codes.
- All candidates remain import-blocked until identity risks are explicitly resolved.
- No DB write/import/alias/fuzzy/live capability flag is enabled.
- Tests cover pending identity-risked candidates and fail-closed permissions.

## Exclusions

- No source-review acceptance decisions.
- No canonical/source/store-price writes.
- No evaluator run.
- No alias activation or fuzzy matching.
- No OCR/browser/live-proof promotion.
