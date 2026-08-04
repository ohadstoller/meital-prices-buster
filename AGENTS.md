# Instructions for coding agents

Before changing this repository, read [`INSTRUCTIONS.md`](./INSTRUCTIONS.md). For work under `web/`, also read [`web/AGENTS.md`](./web/AGENTS.md) and the relevant Next.js 16 documentation installed under `web/node_modules/next/dist/docs/`.

## Non-negotiable contracts

- Fail closed. Ambiguous receipt, identity, quantity, price, or insight evidence must not become a customer-facing savings claim.
- Keep product identity, price evidence, and editorial insights as separate systems. An LLM or an insight match must never create product identity or financial truth.
- Preserve the distinction between local, review-only, committed, pushed, merged, deployed, and live-verified states. Do not describe one as another.
- Never expose or commit secrets, raw receipts, OCR payloads, database dumps, `.env.local`, or `.secrets/`.
- Do not log receipt images, raw OCR text, prompts, credentials, or full request bodies. Production client debug output stays disabled; useful server error markers stay available.
- Run web commands from `web/`; `@/` aliases and package resolution assume that working directory.
- Treat `main` as the normal Railway source branch. Never deploy a dirty or divergent worktree.
- Never run a reset, import, migration, promotion, or other database-writing command until its target and write behavior have been inspected. `db:reset:test` is test-only and must never point at production.
- Prefer current code/tests and live readback over dated prose. If documents conflict, follow the evidence order in `INSTRUCTIONS.md` and repair the drift when it is in scope.
- Preserve existing user work. This repository commonly has multiple worktrees, local-only branches, stashes, and large ignored datasets.

## First-turn checklist

```bash
git status --short --branch
git worktree list
git branch -vv
```

Then read:

1. `INSTRUCTIONS.md`
2. `docs/STATUS.md`
3. `docs/PLAN_INDEX.md`
4. The relevant architecture, plan, source, and tests for the task

For a production claim, also read `/api/version`, inspect all nested `/api/health` readiness fields, and verify Railway deployment identity. For a release, complete the full release ladder in `INSTRUCTIONS.md`.

## Verification expectations

Run the smallest targeted tests first, then the proportionate wider checks. Typical web checks are:

```bash
cd web
pnpm exec tsc --noEmit
pnpm lint
pnpm test
pnpm build
```

Report exactly what was changed, where it exists, which checks passed, what was not tested, and whether the result is local, pushed, deployed, or live-verified.
