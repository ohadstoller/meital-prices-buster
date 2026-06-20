# Test Spec — Railway Deploy Readback Cleanup

## Required Tests

```bash
pnpm --dir web exec vitest run src/app/api/version/__tests__/route.test.ts --pool=forks --maxWorkers=1
pnpm --dir web exec tsc --noEmit --pretty false
```

## Smoke Checks

```bash
railway whoami
curl -fsS -m 20 https://web-production-f564a.up.railway.app/api/health
curl -fsS -m 20 https://web-production-f564a.up.railway.app/api/version
```

Expected current state: Railway CLI auth may remain blocked; `/api/version` returns 404 before deploy and should return JSON after the pushed route is deployed.
