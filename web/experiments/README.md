# Experiments

This directory is for diagnostic-only local experiments. Nothing here is a
production runtime path, source of truth, or customer-facing evidence unless a
future change promotes it into `web/src` with tests and documented guardrails.

## Current Experiments

| Experiment | Status |
| --- | --- |
| `vlm-receipt-intake` | Diagnostic structured VLM extraction and row validation. Provider calls stay local/explicit; production scan integration remains disabled by default. |
| `canonical-identity-index` | Side experiment for canonical identity matching. Current durable logic lives under `web/src/lib/product-identity/` and `docs/data/`. |
| `official-identity-corpus` | Side experiment for official identity source coverage. Curated evidence belongs in `docs/data/`, not in experiment output files. |
| `grocery-skill-benchmark` | Read-only benchmark for saved receipt rows plus external Israeli grocery skill/MCP lookup results. Emits query batches without lookup input and diagnostic comparison reports with saved lookup JSON. |

## Rules

- Generated `output/` files are ignored and should not be committed.
- Do not store raw receipt images, raw provider payloads, secrets, or local image
  paths in tracked files.
- If experiment source is promoted, move the implementation into `web/src` or
  `web/scripts`, add focused tests, and update `docs/data/INDEX.md` with the
  evidence artifact.
- Experiment results must stay diagnostic-only until evaluator and smoke
  evidence explicitly move a production gate.
