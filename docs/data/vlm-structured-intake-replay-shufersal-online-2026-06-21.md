# VLM Structured Intake Replay - Shufersal Online Canary

Date: 2026-06-21

Machine-readable evidence: [`vlm-structured-intake-replay-shufersal-online-2026-06-21.json`](./vlm-structured-intake-replay-shufersal-online-2026-06-21.json)

## Decision

The first implementation slice of the VLM pivot is now a diagnostic replay path. It validates cached structured VLM rows and reports row-stage counters without provider calls, DB writes, alias activation, broad fuzzy matching, or customer-facing VLM scan promotion.

## Evidence

The cached Shufersal Online canary replay reports:

- `27` extracted rows.
- `27` validated rows.
- `0` rejected rows in the cached accepted-row artifact.
- `26` rows with receipt codes.
- `27` rows with comparable receipt-price evidence.
- `7` rows with a current safe catalog/matcher candidate.
- `7` rows canonical-accepted and price-comparable, all located-but-not-cheaper.
- `0` customer-facing cheaper rows.
- `20` true unmatched rows.

The replay is intentionally diagnostic-only. The report capability flags keep DB writes, alias activation, broad fuzzy matching, arbitrary Hebrew receipt support claims, live-proof promotion, and customer-facing VLM evidence disabled.

## What This Moves

- Adds a reusable app-level validation/replay contract for structured VLM intake rows.
- Adds stage counters that separate intake success from identity/source/matching failures.
- Adds a CLI replay command:
  `pnpm --dir web ocr:vlm-structured-intake-replay -- --rows-json <cached-vlm-output> --out <report.json>`

## What Did Not Move

- No live VLM provider integration in `/api/scan`.
- No Google Vision/parser replacement.
- No canonical/source/store-price writes.
- No alias activation.
- No broad/default fuzzy matching.
- No arbitrary Hebrew receipt support claim.
- No Railway deploy/live-proof gate.

## Next Slice

Build the canonical identity-index diagnostic over accepted VLM rows, using official source-backed candidates and explicit statuses (`active_runtime`, `needs_review`, `blocked_ambiguous`) before any runtime/customer-facing promotion.
