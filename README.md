# Meital Prices Buster

Meital Prices Buster is a mobile-first Hebrew receipt analyzer. A shopper uploads a supermarket receipt; the app extracts conservative receipt evidence, identifies products against a trusted catalog, shows only safely supported cheaper alternatives, adds reviewed editorial context, and creates a shareable result.

Production: [https://fuckda.store](https://fuckda.store)

The most important product rule is simple: **a missed saving is preferable to a false saving claim**. OCR, matching, price comparison, and editorial insight attachment all fail closed.

## Start here

- [`INSTRUCTIONS.md`](./INSTRUCTIONS.md) — canonical project, architecture, deployment, logging, and computer-migration guide.
- [`AGENTS.md`](./AGENTS.md) — non-negotiable instructions for Codex and other coding agents.
- [`docs/STATUS.md`](./docs/STATUS.md) — dated workstream status; verify its date and current Git/live state before relying on it.
- [`docs/PLAN_INDEX.md`](./docs/PLAN_INDEX.md) — index of active, conditional, and historical plans.
- [`web/README.md`](./web/README.md) — web-app commands and environment-variable reference.

## Quick local start

```bash
git clone git@github.com:ohadstoller/meital-prices-buster.git
cd meital-prices-buster/web
corepack enable
corepack prepare pnpm@10.33.4 --activate
pnpm install --frozen-lockfile
cp .env.example .env.local
NEXT_PUBLIC_ENABLE_MOCKS=true pnpm dev
```

This starts the usable UI/mock scan path; it does not prove OCR, matching, or
database behavior. For the real scan and catalog path, keep mocks off and
restore/configure the relevant local database and OCR settings as described in
[`INSTRUCTIONS.md`](./INSTRUCTIONS.md).

## Verify the current production release

```bash
curl -fsS https://fuckda.store/api/version | jq
curl -fsS https://fuckda.store/api/health | jq
```

Do not treat HTTP 200 alone as readiness: inspect the nested database readiness fields returned by `/api/health`.
