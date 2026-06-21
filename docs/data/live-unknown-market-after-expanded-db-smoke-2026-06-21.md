# Live Unknown-Market Receipt After Expanded DB Materialization - 2026-06-21

## Scope

This evidence reruns the ignored unknown-market receipt after production Railway Postgres was materialized with the expanded selected-store catalog-search rows.

It answers whether the previous 0-match result was caused by the smaller production DB.

## Result

Machine-readable evidence:
[`live-unknown-market-after-expanded-db-smoke-2026-06-21.json`](./live-unknown-market-after-expanded-db-smoke-2026-06-21.json)

Public `/api/version` served `main` commit `e6f7652de1df34d59759318fb989482e558d578e`.

Public `/api/health` reported:

- Canonical products: `10,975`
- Source products: `12,577`
- Inactive product aliases: `10,975`
- Store prices: `12,598`

The scan still returned:

- Customer-facing cheaper products: `0`
- Located rows: `0`
- True unmatched rows: `3`
- Unmatched reason: `no_seed_source_match`

## Decision

The unknown-market receipt remains a source-evidence/OCR-parser coverage miss, not a production-DB-size problem.

The accepted OCR rows still do not have safe source matches, so the runtime correctly fails closed instead of using broad fuzzy/name fallback for valid global-code-shaped rows.

No DB write, alias activation, broad fuzzy matching, arbitrary Hebrew receipt claim, or live-proof gate moved.
