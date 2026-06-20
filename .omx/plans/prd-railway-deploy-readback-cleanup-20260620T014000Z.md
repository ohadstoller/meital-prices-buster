# PRD — Railway Deploy Readback Cleanup

## Objective

Improve deploy readback while Railway CLI auth is unreliable.

## Requirements

- Add a public, non-secret version endpoint.
- Keep response fields narrow and nullable.
- Do not expose DB URLs, OCR keys, or arbitrary env values.
- Keep public health check as liveness/DB evidence, not exact commit evidence.
- Document Railway CLI auth blocker honestly.

## Acceptance

- Unit tests cover metadata serialization and secret exclusion.
- TypeScript passes.
- Status docs describe what public readback can and cannot prove.
