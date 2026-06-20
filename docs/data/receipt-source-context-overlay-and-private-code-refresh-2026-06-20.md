# Receipt Source-Context Overlay and Private-Code Refresh - 2026-06-20

## Summary

This slice adds a read-only source-context overlay for the local receipt OCR corpus and reruns the offline imported-catalog/private-code reports with that overlay.

It improves the next matching lane by giving private-code and no-code receipt rows sanitized chain context when the ignored local fixture source is known. It does not provide store-level evidence, product identity evidence, import permission, runtime matching permission, alias activation, fuzzy matching, or live-proof promotion.

## Evidence

- Source-context overlay: [`receipt-source-context-overlay-2026-06-20.json`](./receipt-source-context-overlay-2026-06-20.json)
- Offline imported-catalog fuzzy candidate refresh: [`offline-fuzzy-imported-catalog-candidates-source-context-2026-06-20.json`](./offline-fuzzy-imported-catalog-candidates-source-context-2026-06-20.json)
- Private-code runtime-candidate coverage refresh: [`private-code-runtime-candidate-coverage-source-context-refresh-2026-06-20.json`](./private-code-runtime-candidate-coverage-source-context-refresh-2026-06-20.json)

## Results

- The overlay emits `18` sanitized receipt contexts: `15` Shufersal and `3` Rami Levy.
- All `3` no-code rows now have chain-only context.
- All `22` private/non-global rows now have chain-only context.
- The offline imported-catalog report scored `458,136` candidate pairs across `42` parsed rows and the imported catalog.
- The offline report still found only `3` review candidates, all already-known global/exact-code rows from the controlled Rami Levy receipt path.
- The private-code refresh reports `19` private/non-global codes, `22` rows, `110` listed candidate pairs, `110` blocked pairs, `0` review candidates, and `0` strong-review candidates.

## Gate Decisions

- Controlled import is skipped because the refreshed private-code/no-code evidence produced `0` evaluator-ready candidates.
- Local/live OCR browser release-gate rerun is skipped because no new safe coverage activated beyond the already-proven exact-code path.
- Broad fuzzy matching remains disabled.
- Runtime candidate matching is not enabled by these reports.
- DB writes, canonical/source expansion, store-price writes, alias activation, and live-proof promotion remain blocked.

## Railway Readback

Authenticated Railway CLI readback is still blocked by OAuth refresh failure:

```text
Token refresh failed: invalid_grant
Unauthorized. Please run `railway login` again.
```

`RAILWAY_TOKEN` is not set in the local shell. Public `/api/version` and `/api/health` remain the non-secret live readback path until Railway OAuth or token auth is restored.
