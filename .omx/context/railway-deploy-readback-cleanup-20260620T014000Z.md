# Context — Railway Deploy Readback Cleanup

Railway CLI remains unauthorized (`invalid_grant` on token refresh), but the public app health endpoint is live.

This slice adds a non-secret `/api/version` endpoint so future public smoke checks can verify deployed commit/branch/metadata without relying only on Railway CLI source metadata.

The endpoint must not expose secrets or arbitrary environment variables.
