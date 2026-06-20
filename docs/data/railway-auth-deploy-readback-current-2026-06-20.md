# Railway Auth and Deploy Readback Current - 2026-06-20

Machine-readable evidence:
[`railway-auth-deploy-readback-current-2026-06-20.json`](./railway-auth-deploy-readback-current-2026-06-20.json)

## Summary

Railway OAuth was refreshed successfully through the browser login flow. Authenticated CLI readback works again for the client-owned `Meital` project.

This is an infra/readback update only. It does not deploy the current feature branch, change Railway config, write DB rows, activate aliases, enable fuzzy matching, or promote a new live-proof gate.

## Auth Evidence

- `railway login` completed successfully.
- `railway whoami --json` returned `ohadstoller@gmail.com`.

## Project Readback

- project: `Meital`
- project id: `428884af-5dee-475e-ad1b-a258aa3add80`
- workspace: `My Projects`
- environment: `production`
- environment id: `fafab17d-556b-4e30-9fae-2afccc140c1a`
- services:
  - `web`: `ba0564ce-d5dd-4055-9fa6-b746003fabe5`
  - `Postgres`: `dc03b052-9a18-4865-ae96-71a15e528029`

## Deploy Readback

Authenticated Railway CLI readback and public `/api/version` agree on the active web deployment:

- deployment id: `f6f37637-a5a6-4598-9fb2-bc6ee599b8d7`
- deployment status: `SUCCESS`
- instance status: `RUNNING`
- source repo: `ohadstoller/meital-prices-buster`
- branch: `main`
- root directory: `/web`
- commit: `84857ff10fede0966ba045930f0e0b20f45dd881`
- public URL: `https://web-production-f564a.up.railway.app`

Public `/api/health` returned `status=ok`, with DB configured/reachable/schema-ready and seed counts:

- chains: `2`
- stores: `4`
- canonical products: `1599`
- source products: `3195`
- inactive product aliases: `1599`
- store prices: `3216`

## Gate Decision

- Railway CLI readback is no longer blocked locally.
- The deployed service is still `main`, not the latest `codex/frontend-copy-ux` feature-branch commit.
- Do not claim the current feature branch is live until it is merged/deployed and `/api/version` confirms that commit.

## Verification

```bash
railway login
railway whoami --json
railway status --json
curl -fsS https://web-production-f564a.up.railway.app/api/version
curl -fsS https://web-production-f564a.up.railway.app/api/health
```
