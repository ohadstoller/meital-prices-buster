# Railway Auth and Deploy Readback Repaired - 2026-06-20

## Summary

Railway OAuth was refreshed successfully with the normal browser login flow. Authenticated CLI readback now works for the client-owned `Meital` project.

This is an infra/readback repair only. It does not deploy new code, change variables, write database rows, activate aliases, enable fuzzy matching, or promote a new OCR/browser release gate.

## Auth Evidence

- `railway login` completed successfully.
- `railway whoami --json` returned:
  - name: `Ohad Mark Stoller`
  - email: `ohadstoller@gmail.com`
  - workspaces visible: `Ohad Mark Stoller's Projects`, `My Projects`

## Project Readback

`railway status --json` now reads the linked client project:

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

- service: `web`
- status: `SUCCESS`
- deployment id: `f6f37637-a5a6-4598-9fb2-bc6ee599b8d7`
- instance status: `RUNNING`
- source repo: `ohadstoller/meital-prices-buster`
- branch: `main`
- root directory: `/web`
- commit: `84857ff10fede0966ba045930f0e0b20f45dd881`
- public URL: `https://web-production-f564a.up.railway.app`

`/api/health` also returned `status=ok`, `database.reachable=true`, `schemaReady=true`, `requiredTablesReady=true`, and seed counts:

- chains: `2`
- stores: `4`
- canonical products: `1599`
- source products: `3195`
- inactive product aliases: `1599`
- store prices: `3216`

## Remaining Infra Notes

- Railway CLI version is `5.15.0`; a newer `5.18.0` is available, but the current version is sufficient for readback.
- This repair proves authenticated readback now works from Ohad's local CLI session. Future failures should be treated as auth-token expiry, not project access failure, unless `railway status --json` also loses project visibility.
