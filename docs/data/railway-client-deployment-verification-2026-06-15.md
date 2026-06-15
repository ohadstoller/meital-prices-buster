# Railway Client Deployment Verification — 2026-06-15

## Scope

Verify the Daniel/client-owned Railway deployment path for the current Meital proof app.

This evidence does not prove OCR, runtime matching, seed/import readiness, or frontend/backend integration with mocks disabled.

## Railway Resources

| Resource | Value |
| --- | --- |
| Workspace | `My Projects` (`1df06df4-dfe8-482e-9b55-14e85aea5724`), account `manager@studiohess.org` |
| Project | `Meital` (`428884af-5dee-475e-ad1b-a258aa3add80`) |
| Environment | `production` (`fafab17d-556b-4e30-9fae-2afccc140c1a`) |
| Web service | `web` (`ba0564ce-d5dd-4055-9fa6-b746003fabe5`) |
| Postgres service | `Postgres` (`dc03b052-9a18-4865-ae96-71a15e528029`) |
| Public URL | `https://web-production-f564a.up.railway.app` |

## Verification

| Check | Result |
| --- | --- |
| Railway CLI auth | Authenticated as `manager@studiohess.org` |
| Client workspace plan | User confirmed Pro subscription and Admin invite for `ohadstoller@gmail.com` |
| Web deploy | `railway up --detach` from `/web` produced deployment `d84918fe-0017-499f-939e-4d89e2663ddc` |
| Web runtime | Deployment status `SUCCESS`; instance status `RUNNING` |
| Public HTTP smoke | `curl -I https://web-production-f564a.up.railway.app` returned `HTTP/2 200` |
| Public content smoke | The page returned the Hebrew title `מיטל מכסחת המחירים` |
| Web variables | `DATABASE_URL` is set from the internal Railway Postgres service reference; `NEXT_PUBLIC_ENABLE_MOCKS=true` |
| Database schema | `pnpm db:verify` passed against the client-owned Railway Postgres |

## Important Constraints

- The client-owned `web` service is currently deployed by manual Railway CLI upload, not GitHub auto-deploy.
- The old Ohad-owned Railway deployment may still exist; treat the client-owned URL above as the active client proof URL.
- `DATABASE_SSL_INSECURE=true` was used only for local verification against Railway's public Postgres URL after certificate-chain verification failed locally. The Railway `web` service uses the internal `DATABASE_URL` reference and does not require that local override.
- `NEXT_PUBLIC_ENABLE_MOCKS=true` remains set, so the live app is still the mock frontend proof, not a real OCR/matching/backend proof.
- No secrets are recorded in this evidence file.

## Follow-Up

- Confirm Ohad accepted the Railway Admin invite from `ohadstoller@gmail.com`.
- Connect the client-owned `web` service to GitHub auto-deploy or explicitly keep manual CLI deploys as the deploy policy.
- Add `/api/health` database connectivity once the backend runtime API exists.
- Continue with the constrained 2-chain seed/import implementation only through the approved import-policy gates.
