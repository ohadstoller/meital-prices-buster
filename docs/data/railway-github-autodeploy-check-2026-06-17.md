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
    "id": "2c41d9d8-0a79-480f-85b9-bf7beeb585ae",
    "status": "SUCCESS",
    "meta": {
      "cliMessage": "Deploy receipt overlap proof 74036a6"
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

## Decision

Do not mark GitHub auto-deploy connected.

The next setup path should use the Railway dashboard GitHub source connection, or the Railway GraphQL `serviceConnect` mutation if an API token-backed Railway session is available. The local CLI is authenticated and can deploy manually, but the local Railway GraphQL helper could not access a token for mutation-based setup.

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
  --receipt /Users/ohadstoller/Development/meital-prices-buster/receipts/receipt-sample-20260610-05-rami-levy-long-327.jpg \
  --expect-ocr \
  --expect-live-price-comparison \
  --expect-products 2 \
  --expect-unmatched 7 \
  --browser
```
