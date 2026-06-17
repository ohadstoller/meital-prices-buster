# Railway GitHub Auto-Deploy Check - 2026-06-17

## Scope

Non-destructive check of whether the client-owned Railway `Meital` web service is connected to GitHub auto-deploy.

This does not expose Railway variables, secrets, provider credentials, or database connection strings.

## Observed Railway Context

- CLI user: `manager@studiohess.org`
- Project: `Meital`
- Project ID: `428884af-5dee-475e-ad1b-a258aa3add80`
- Environment: `production`
- Environment ID: `fafab17d-556b-4e30-9fae-2afccc140c1a`
- Web service: `web`
- Web service ID: `ba0564ce-d5dd-4055-9fa6-b746003fabe5`
- Public URL: `https://web-production-f564a.up.railway.app`

## Current Source State

`railway status --json` reports:

```json
{
  "serviceName": "web",
  "source": {
    "image": null,
    "repo": null
  },
  "latestDeployment": {
    "id": "3da860b2-05b9-45cf-af24-8199025c72f2",
    "status": "SUCCESS",
    "meta": {
      "cliMessage": "Deploy evidence packet fce72c3"
    }
  }
}
```

The web service is therefore still a manual CLI deploy service. It is not connected to a GitHub repository for auto-deploy.

## Attempted CLI Setup

The first two CLI attempts returned no-op responses:

```bash
railway environment edit --environment production \
  --service-config web source.repo ohadstoller/meital-prices-buster \
  --service-config web source.branch main \
  --service-config web source.rootDirectory /web \
  --message 'Connect web service to GitHub main /web' \
  --json
```

```bash
railway environment edit --environment production \
  --service-config web source.repo https://github.com/ohadstoller/meital-prices-buster \
  --service-config web source.branch main \
  --service-config web source.rootDirectory /web \
  --message 'Connect web service to GitHub main /web' \
  --json
```

Result:

```json
{
  "committed": false,
  "message": "No changes to apply",
  "staged": false
}
```

A later exact-context attempt using the client project ID returned the same no-op:

```bash
railway environment edit --project 428884af-5dee-475e-ad1b-a258aa3add80 \
  --environment production \
  --service-config web source.repo ohadstoller/meital-prices-buster \
  --service-config web source.branch main \
  --service-config web source.rootDirectory /web \
  --message 'Connect web service to GitHub main /web' \
  --json
```

`railway environment config --environment production --json` still shows no source block for the `web` service, and `railway status --json` still reports `source.repo = null`. Sensitive variables were not copied into this document.

## 2026-06-17 Follow-Up

Current CLI/auth context:

- `railway whoami --json` reports the Railway CLI user as `manager@studiohess.org`.
- `railway --help` and `railway service --help` expose status/deploy/service-management commands, but no dedicated source-connect command.
- A filtered config read-back was run so secrets were not printed:

```bash
railway environment config --environment production --json \
  | jq '{web_source:(.services.web.source // null), web_rootDirectory:(.services.web.rootDirectory // null)}'
```

Result:

```json
{
  "web_source": null,
  "web_rootDirectory": null
}
```

Official Railway docs describe this as either a Service Settings "Service Source" dashboard operation or a Public API `serviceConnect` operation:

- Service source docs: https://docs.railway.com/services
- Public API manage-services docs: https://docs.railway.com/integrations/api/manage-services

The local GraphQL helper still has no Railway API token, so the API path cannot be executed from this environment yet.

Machine-readable follow-up status is recorded in [`railway-github-source-status-2026-06-17.json`](./railway-github-source-status-2026-06-17.json). It confirms the same blocker: `source_repo = null`, no current CLI source-connect command, and no Railway API token available for `serviceConnect`.

## Dashboard Follow-Up

The 2026-06-17 follow-up attempt reached the client-owned Railway `web` service Settings page, opened `Source -> Connect Repo`, and confirmed that `ohadstoller/meital-prices-buster` is visible as a selectable private repository.

Selecting the repo redirected to the GitHub Railway App installation flow and stopped at GitHub sudo/passkey confirmation for `@ohadstoller`. The source connection is therefore still incomplete; Railway read-back still reports `source.repo = null`.

## 2026-06-17 Retry After Browser Handoff

A later retry used the existing Chrome profile and opened the exact client-owned Railway `web` service Settings URL. Chrome reached the URL but blocked `railway.com` with `ERR_BLOCKED_BY_CLIENT`, so the dashboard source connection could not continue in that profile/window.

The Railway CLI read-back was also retried and now fails before status read-back with `invalid_grant`; run `railway login` again before relying on CLI deploy/status operations. A browserless `railway login` attempt produced an activation flow, but the activation value was not recorded and browser automation could not complete `https://railway.com/activate` because Railway timed out/blocked in the browser surfaces. GitHub auto-deploy is still not connected.

## 2026-06-17 Unblocked Browser Retry

The in-app browser later reached the client-owned Railway `web` service Settings page and opened `Source -> Connect Repo`.

Observed:

- `ohadstoller/meital-prices-buster` was visible in the Railway repo picker.
- Selecting the repo opened the GitHub Railway App installation/configuration flow.
- GitHub showed the Railway App is already installed for owner `ohadstoller` with access to all repositories.
- Returning to Railway still left the service source unbound; selecting the repo again re-entered the GitHub App install/configuration flow instead of connecting the repo.
- Railway CLI auth remained expired with `invalid_grant`, and no Railway API token was available for `serviceConnect`.

Therefore, the current blocker is no longer repo visibility or GitHub App repository access. The blocker is completing the Railway service-source binding itself, either through a successful dashboard retry after the GitHub App loop or through a Railway API token-backed `serviceConnect` mutation.

## Decision

Do not mark GitHub auto-deploy connected.

The next setup path should retry the Railway dashboard GitHub source connection from the already-installed Railway GitHub App state, or use the Railway GraphQL `serviceConnect` mutation if an API token-backed Railway session is available. Refresh the local Railway CLI login before manual deploy/status operations.

## Required Dashboard Settings

When setting this manually in Railway:

- Source repo: `ohadstoller/meital-prices-buster`
- Branch: `main`
- Root directory: `/web`
- Service: `web`
- Environment: `production`

After connection, verify with:

```bash
railway status --json
pnpm --dir web smoke:live -- \
  --receipt <ignored-local-receipt-fixture-path> \
  --expect-ocr \
  --expect-live-price-comparison \
  --expect-products 2 \
  --expect-unmatched 7 \
  --browser
```
