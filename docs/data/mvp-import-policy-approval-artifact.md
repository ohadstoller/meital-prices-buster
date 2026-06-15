# MVP Import Policy Approval Artifact

**Status:** superseded for seed/import execution by `mvp-2chain-seed-import-approval.json`
**Generated:** 2026-06-15
**CLI:** `pnpm --dir web exec tsx scripts/backend-readiness/import-policy-approval-artifact-report.ts`

This artifact records the non-destructive import policy for the locked Shufersal + Rami Levy MVP source-of-truth slice. It consumes the import readiness preflight and approves only the policy shape that a later strict DB lane may inspect.

It does not create a seed payload, read a seed payload, connect to Postgres, run an import script, activate aliases, write store prices, run matching, call OCR, touch API/frontend code, change Railway, or promote live proof.

> Supersession note: this remains useful historical policy evidence and still proves the dry-run role is not a seed payload. The executable seed/import lane now uses [`mvp-2chain-seed-import-approval.json`](./mvp-2chain-seed-import-approval.json), which permits only the constrained non-store-price seed script after Phase 1a Railway Postgres verification. Store prices, alias activation, runtime matching, OCR, API/frontend integration, and live proof remain blocked.

## Current Policy

| Area | Decision |
| --- | --- |
| Dry-run role | Must remain `policy_resolution_artifact_not_seed_payload` |
| Strict DB planning handoff | Allowed as a blocked planning input only |
| Executable import | Blocked |
| Dry-run as seed payload | Blocked |
| Import script reading seed payload | Blocked |
| Database target | Superseded: Phase 1a Railway Postgres verification passed; constrained seed/import DB write and verify-only count checks passed in [`mvp-2chain-seed-import-railway-verification-2026-06-15.md`](./mvp-2chain-seed-import-railway-verification-2026-06-15.md) |
| Alias activation | Blocked; projected alias rows are inactive only |
| Store prices | Blocked at zero rows |
| Runtime matching | Blocked |
| OCR/API/frontend/Railway/live proof | Blocked |

## Projected Rows

| Target table | Rows | Policy |
| --- | ---: | --- |
| `chains` | 2 | Candidate only after strict DB verification |
| `stores` | 2 | Candidate only after strict DB verification |
| `canonical_products` | 9 | Candidate only after strict DB verification |
| `source_products` | 18 | Candidate only after strict DB verification |
| `product_aliases` | 9 | Candidate only after strict DB verification, inactive only |
| `store_prices` | 0 | Blocked until store-price import evidence exists |

The future non-store-price row projection is 40 rows. This is policy-projected shape only, not seed data.

## Strict-Lane Handoff

The historical next backend lane was real Postgres verification and migration validation. That lane has since proved:

- migrations apply and verify against real Postgres,
- the seed/import successor artifact rejects this dry-run role as a seed payload,
- no reset-style verification is run against the client Railway Postgres,
- import execution remains constrained to the later seed/import implementation plan.

## Validation Criteria

The report is valid only when:

- the import readiness preflight is blocked-valid and exits 0,
- all preflight aggregate and prerequisite gates remain false,
- source counts remain 2 chain/store prerequisites, 6 table mappings, 9 canonical products, 18 source rows, and 9 inactive barcode alias candidates,
- target counts remain 2 chains, 2 stores, 9 canonical products, 18 source products, 9 inactive aliases, and 0 store prices,
- `store_prices` remains an explicit blocked target with zero rows,
- all downstream capability flags remain false.

Any promoted capability flag, count drift, missing store-price blocker, or executable import decision must make the report invalid.
