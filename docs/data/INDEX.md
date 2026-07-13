# Evidence Index

`docs/data/` contains durable evidence and generated reports. It currently has
hundreds of files; do not scan the whole directory for ordinary status work.
Start here, then open only the referenced artifact needed for the question.

## Current Anchors

| Area | Start here | Why |
| --- | --- | --- |
| Current project status | [`../STATUS.md`](../STATUS.md) | Short dashboard and current blockers |
| Live app smoke | [`live-guarded-unknown-market-main-merge-smoke-2026-06-21.md`](./live-guarded-unknown-market-main-merge-smoke-2026-06-21.md) | Latest cited guarded unknown-market live smoke |
| Railway source/readback | [`railway-auth-deploy-readback-current-2026-06-20.md`](./railway-auth-deploy-readback-current-2026-06-20.md) | Authenticated deploy metadata and source binding |
| Production catalog materialization | [`selected-store-catalog-search-production-materialization-2026-06-21.md`](./selected-store-catalog-search-production-materialization-2026-06-21.md) | Expanded selected-store runtime rows in Railway Postgres |
| Security hardening / Redis rate limiting | [`security-redis-rate-limit-hardening-2026-06-30.md`](./security-redis-rate-limit-hardening-2026-06-30.md) | Redis app-level rate-limit code, Railway service/config readback, and DDoS boundary |
| Custom domain / spend-cap handoff | [`custom-domain-and-spend-cap-handoff-2026-06-30.md`](./custom-domain-and-spend-cap-handoff-2026-06-30.md) | Verified `fuckda.store` Cloudflare registration/DNS/CDN/rate-limit state, Railway domain smoke, and Google Cloud Vision budget evidence |
| MVP readiness | [`mvp-readiness-decision-2026-06-21.json`](./mvp-readiness-decision-2026-06-21.json) | Current bounded decision: blocked by identity/alias |
| VLM diagnostic intake | [`vlm-structured-intake-replay-shufersal-online-2026-06-21.md`](./vlm-structured-intake-replay-shufersal-online-2026-06-21.md) | Cached structured VLM replay, no provider call or DB write |
| Canonical identity diagnostic | [`canonical-identity-index-vlm-shufersal-online-2026-06-21.md`](./canonical-identity-index-vlm-shufersal-online-2026-06-21.md) | Source-backed identity-index diagnostic counts |
| Canonical identity evaluator | [`canonical-identity-index-evaluator-vlm-shufersal-online-2026-06-21.md`](./canonical-identity-index-evaluator-vlm-shufersal-online-2026-06-21.md) | Evaluator pass/fail shape for diagnostic rows |
| Identity-only source expansion | [`identity-only-source-expansion-experiment-vlm-shufersal-online-2026-06-21.md`](./identity-only-source-expansion-experiment-vlm-shufersal-online-2026-06-21.md) | Failed safe-lift experiment; do not productionize |
| Rami Levy coverage uplift | [`rami-levy-coverage-uplift-audit-2026-06-22.md`](./rami-levy-coverage-uplift-audit-2026-06-22.md) | Latest coverage audit and blocked refresh state |
| Combined local catalog DB | [`combined-catalog-local-materialization-2026-06-25.md`](./combined-catalog-local-materialization-2026-06-25.md) | Local Shufersal plus full accepted Rami Levy candidate DB |
| Combined runtime smoke | [`combined-catalog-runtime-targeted-smoke-2026-06-25.json`](./combined-catalog-runtime-targeted-smoke-2026-06-25.json) | Rami private exact, Rami short-code, and Shufersal exact-code readback |
| Rami Levy full catalog local import | [`rami-levy-full-catalog-import-report-2026-06-25.json`](./rami-levy-full-catalog-import-report-2026-06-25.json) | Local DB materialization of accepted Rami global/private codes |
| Rami Levy source-code collision gate | [`rami-levy-source-code-collision-summary-2026-06-25.json`](./rami-levy-source-code-collision-summary-2026-06-25.json) | Fail-closed split of accepted vs blocked Rami source codes |
| Rami Levy private-code runtime smoke | [`rami-levy-runtime-private-code-smoke-2026-06-25.json`](./rami-levy-runtime-private-code-smoke-2026-06-25.json) | Targeted runtime readback for accepted private code `10115777` |
| Rami Levy local-only heavy artifacts | [`rami-levy-local-only-heavy-artifacts-2026-06-25.md`](./rami-levy-local-only-heavy-artifacts-2026-06-25.md) | Hashes and replacements for large generated reports kept out of git |
| Located-not-cheaper import | [`source-backed-located-not-cheaper-import-2026-06-21.md`](./source-backed-located-not-cheaper-import-2026-06-21.md) | Corpus located-row improvement without savings promotion |
| Carrefour local catalog E2E | [`carrefour-local-receipt-e2e-proof-2026-06-25.json`](./carrefour-local-receipt-e2e-proof-2026-06-25.json) | Local DB counts, guarded short-code candidate, and real Carrefour receipt scan smoke |
| Osher Ad local operational import | [`osher-ad-local-operational-import-2026-06-27.md`](./osher-ad-local-operational-import-2026-06-27.md) | Local Osher runtime catalog materialization with collision, metadata, promo, and verify gates |
| Osher Ad real-receipt OCR boundary | [`osher-ad-real-receipt-ocr-no-match-local-e2e-2026-06-27.json`](./osher-ad-real-receipt-ocr-no-match-local-e2e-2026-06-27.json) | Real Osher receipt browser smoke proving OCR/no-match handling without unsafe catalog fallback |
| Combined DB real-receipt regression | [`osher-ad-combined-db-rami-real-receipt-local-e2e-2026-06-27.json`](./osher-ad-combined-db-rami-real-receipt-local-e2e-2026-06-27.json) | Real Rami receipt browser/share smoke against the Osher combined local DB |
| Tiv Taam local operational import | [`tiv-taam-local-operational-import-2026-06-28.md`](./tiv-taam-local-operational-import-2026-06-28.md) | Local Tiv runtime catalog materialization with collision, metadata, promo, runtime, and replay gates |
| Tiv Taam real-receipt runtime replay | [`tiv-taam-real-receipt-runtime-replay-local-e2e-2026-06-28.json`](./tiv-taam-real-receipt-runtime-replay-local-e2e-2026-06-28.json) | Three real-receipt-derived replays through scan/chat/share against the Tiv combined local DB |
| Tiv Taam Carrefour fresh OCR e2e | [`tiv-taam-carrefour-fresh-ocr-local-e2e-2026-06-28.json`](./tiv-taam-carrefour-fresh-ocr-local-e2e-2026-06-28.json) | Fresh Google Vision OCR/browser upload of the attached Carrefour receipt against the Tiv combined local DB |
| Tiv Taam Carrefour peer readback | [`tiv-taam-carrefour-fresh-ocr-global-peer-readback-2026-06-28.json`](./tiv-taam-carrefour-fresh-ocr-global-peer-readback-2026-06-28.json) | Exact global barcode peer readback showing Tiv candidates existed for two rows but were not cheapest |
| Kaggle top-10 local import readiness | [`kaggle-top10-local-import-readiness-2026-06-29.md`](./kaggle-top10-local-import-readiness-2026-06-29.md) | Streaming zip adapter, selected-chain row counts, Eilat candidates, and blocked local DB clone/import gate |
| Kaggle top-10 local operational import | [`kaggle-top10-local-operational-import-2026-06-30.md`](./kaggle-top10-local-operational-import-2026-06-30.md) | Local top-10 candidate DB materialization with four new Kaggle chains, collision gates, Eilat exclusions, and verify counts |
| Insight bank expansion product seeds | [`probable-top-supermarket-products-israel-2026-07-06.md`](./probable-top-supermarket-products-israel-2026-07-06.md) | User-provided 428-row popularity proxy workbook used as the demand-priority seed list for review-gated insight-family expansion |
| Insight candidate expansion bank | [`insight-candidate-expansion-2026-07-06/README.md`](./insight-candidate-expansion-2026-07-06/README.md) | Read-only local DB generation of 1,000 review candidates, all inactive and marked `needs_fact_check` |
| Insight pointer proof | [`insight-pointer-proof-2026-07-06/README.md`](./insight-pointer-proof-2026-07-06/README.md) | Read-only five-pointer proof with 5,209 blocked proof anchors plus 2,214 approved exact canonical-product rows that dry-run as importable, pending a separate explicit DB import |
| Insight pointer 35-category expansion | [`insight-pointer-expanded-2026-07-08/README.md`](./insight-pointer-expanded-2026-07-08/README.md) | Local operational 35-pointer expansion: 31,323 matched source products, 19,205 active exact canonical insight rows imported into `meital_combined_top10_local_20260629`, and 54 stale generated pointer rows deactivated |
| Insight pointer Railway production import | [`insight-pointer-railway-production-import-2026-07-09.md`](./insight-pointer-railway-production-import-2026-07-09.md) | Railway production regeneration/import of the 35-category exact-canonical pointer packet: 19,205 rows written, 0 missing/stale/mismatched, and live `/api/scan` smoke with `אבקת כביסה` insight |
| Insight pointer semantic-v2 frozen-fish pilot | [`insight-pointer-semantic-v2-2026-07-12/README.md`](./insight-pointer-semantic-v2-2026-07-12/README.md) | Completed production remediation for `דג` inside `דגנים`: 0 active v1, 106 active v2, 0 overlap, 0 affected sessions, stable packet/inventory readback, and six-product API/session/chat/share plus 430x932 browser proof |
| Insight pointer 51-term collision-risk audit | [`insight-pointer-risk-audit-2026-07-13/README.md`](./insight-pointer-risk-audit-2026-07-13/README.md) | Hash-bound, read-only ranking of the 51 remaining v1 Inside Category pointers across 20,983 frozen candidates; separates heuristic review candidates from confirmed bugs and performs no promotion, migration, database write, or deployment |
| Inside Category semantic-v2 batch rollout | [`insight-pointer-semantic-v2-batches-2026-07-13/task-00-bootstrap/README.md`](./insight-pointer-semantic-v2-batches-2026-07-13/task-00-bootstrap/README.md) | T0 bootstrap state for the 29 high-signal batches: fish live-state reconciliation complete; final validators/model evidence/reviews, immutable non-main B-E-C pushes, exact-C evidence verification, and no-Railway-deploy proof remain; T1 must branch exact C and all 51 other pointers remain v1 |

## Heavy Artifacts

These files are useful for deep source-evidence debugging, but they are too
large for routine status context:

- [`receipt-corpus-broader-source-evidence-refresh-2026-06-21.json`](./receipt-corpus-broader-source-evidence-refresh-2026-06-21.json)
- [`receipt-corpus-broader-source-evidence-variant-refresh-2026-06-21.json`](./receipt-corpus-broader-source-evidence-variant-refresh-2026-06-21.json)
- `rami-levy-full-catalog-staging-report-2026-06-25.json` was kept as a local-only debug artifact under `tmp/rami-levy-local-evidence-2026-06-25/`; use [`rami-levy-full-catalog-staging-summary-2026-06-25.json`](./rami-levy-full-catalog-staging-summary-2026-06-25.json) first.
- Detailed Rami source-code collision reports were kept as local-only debug artifacts under `tmp/rami-levy-local-evidence-2026-06-25/`; use the committed `*-collision-summary-2026-06-25.json` files first.
- [`osher-ad-source-code-collision-summary-2026-06-27.json`](./osher-ad-source-code-collision-summary-2026-06-27.json)
  keeps accepted/blocked source-code detail because the local import snapshot is
  bound to its SHA; start with
  [`osher-ad-local-operational-import-2026-06-27.md`](./osher-ad-local-operational-import-2026-06-27.md)
  for routine status.
- [`tiv-taam-source-code-collision-summary-2026-06-28.json`](./tiv-taam-source-code-collision-summary-2026-06-28.json)
  keeps accepted/blocked source-code detail because the local import snapshot is
  bound to its SHA; start with
  [`tiv-taam-local-operational-import-2026-06-28.md`](./tiv-taam-local-operational-import-2026-06-28.md)
  for routine status.
- Kaggle top-10 detailed full-row reports should stay local-only under
  `tmp/top10-import-2026-06-30/`. Commit only compact per-chain summaries and
  the operational/readiness evidence above unless debugging requires exact
  row-level evidence.
- The expanded pointer packet under
  `insight-pointer-expanded-2026-07-08/` includes very large generated JSON/JSONL
  files. Start from its `README.md` and only open the full packet when auditing
  exact generated source keys or canonical-product evidence.

Use the matching `.md` summaries or decision JSON first. Open the heavy JSON
only when debugging exact official-source coverage.

## Rules

- Machine-readable `.json` files are evidence, not narrative docs.
- Markdown evidence should summarize the decision, command, counts, and gates
  moved or explicitly not moved.
- If a new run changes current status, update [`../STATUS.md`](../STATUS.md)
  with a short delta and add the detailed evidence here.
- Do not commit raw receipt images, raw provider payloads, secrets, or local
  paths. Curated sanitized evidence belongs here; experiment outputs do not.
