# MVP E2E Evidence Packet — 2026-06-17

## Status

`blocked_valid_evidence_packets_not_import_ready`

This artifact is the next-work handoff for Railway source connection, broader official source review, OCR benchmark labeling, alias/source-review, strict import review candidates, and controlled import runnability.

It is read-only. It does not connect Railway GitHub sources, import source rows, import store prices, write Postgres data, accept OCR benchmark output, activate aliases, enable fuzzy matching, or promote broad live proof.

## Inputs

- Source import readiness: [`receipt-source-import-readiness-2026-06-17.json`](./receipt-source-import-readiness-2026-06-17.json)
- OCR benchmark readiness: [`ocr-benchmark-ground-truth-report-2026-06-17.json`](./ocr-benchmark-ground-truth-report-2026-06-17.json)
- Alias evaluator prep: [`alias-evaluator-prep-2026-06-17.json`](./alias-evaluator-prep-2026-06-17.json)
- Promotion queue: [`mvp-e2e-promotion-queue-2026-06-17.json`](./mvp-e2e-promotion-queue-2026-06-17.json)
- Railway source status: [`railway-github-source-status-2026-06-17.json`](./railway-github-source-status-2026-06-17.json)

## Packet Counts

- Railway GitHub source connection: blocked, `source.repo = null`; the latest dashboard retry reached Service Settings, showed the target private repo, and confirmed the Railway GitHub App is installed for all repos, but selecting the repo re-entered the GitHub App install/config flow instead of binding the service source. Railway CLI auth is still expired and no API token is available for `serviceConnect`.
- Source candidates inspected: 32.
- Already-seeded two-chain proof packets: 2.
- One-chain official-source packets: 3.
- New strict import candidate packets: 0.
- OCR benchmark labeling slots: 10 usable redacted receipt candidates, 10 candidates with product-line labels, 36 labeled product lines, 2 receipts with expected totals.
- OCR benchmark receipts still needed: 0 usable redacted receipts; metrics now pass on the labeled local benchmark, but strict OCR acceptance is still required before OCR output can feed matching.
- Alias review-only candidates: 1.
- Strict import review candidates now: 0.
- Controlled import runnable now: false.
- Live proof eligible now: false.

## Current Blockers

- Railway auto-deploy needs a successful dashboard source binding after the GitHub App install/config loop, refreshed Railway CLI auth for read-back/manual deploys, or a Railway API token for `serviceConnect`.
- Locked selected stores have 0 new strict import candidates.
- One-chain source packets are explicitly kept blocked until missing-chain evidence exists or a broader official source/store policy is approved; the former shipping/service-fee row is now blocked as non-product before import review.
- OCR benchmark has 10 usable redacted candidates with product-line labels and 2 expected-total labels. Metrics pass after the parser guard and receipt-total detection work, but `may_feed_matching=false` and strict OCR acceptance is still required before runtime matching can consume OCR output.
- Alias candidate is review-only; activation still requires source evidence and zero-false-positive evaluator proof.
- Promotion queue has 0 promotable queues.
- Live proof remains blocked until controlled import, OCR benchmark acceptance, alias/evaluator approval, promotable queue evidence, and deployed browser smoke all pass.

## Next Lanes

1. Railway GitHub source connection — Standard / Infra.
2. Broader official source/store strategy — Strict planning.
3. Strict OCR acceptance decision — Strict.
4. Alias/source-review decision packet — Strict.

Machine-readable report: [`mvp-e2e-evidence-packet-2026-06-17.json`](./mvp-e2e-evidence-packet-2026-06-17.json)
