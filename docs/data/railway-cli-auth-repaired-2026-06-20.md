# Railway CLI Auth Repaired — 2026-06-20

## Result

Railway CLI OAuth was refreshed with browser login and now authenticates as:

- `ohadstoller@gmail.com`

Authenticated project readback works again:

- Project: `Meital`
- Project ID: `428884af-5dee-475e-ad1b-a258aa3add80`
- Environment: `production`
- Web service: `web` / `ba0564ce-d5dd-4055-9fa6-b746003fabe5`
- Postgres service: `Postgres` / `dc03b052-9a18-4865-ae96-71a15e528029`
- Web source repo: `ohadstoller/meital-prices-buster`
- Source branch: `main`
- Root directory: `/web`
- Latest authenticated web deployment status: `SUCCESS`
- Latest authenticated web deployment commit: `f7a0ea16b47a154c1eb51457a6dd2f48b6c49dc2`

Public readback also works:

- `/api/version` returned `200`
- `/api/version` reports commit `f7a0ea16b47a154c1eb51457a6dd2f48b6c49dc2` on branch `main`
- `/api/health` returned `200`
- DB health is configured, reachable, schema-ready, and seed-ready

## Remaining Note

`railway whoami --json` lists the signed-in user and visible workspaces, but the project readback workspace name still appears as `My Projects` in CLI output. Treat the project ID, service IDs, source repo/branch, and successful public version/health readbacks as the operational deployment evidence.
