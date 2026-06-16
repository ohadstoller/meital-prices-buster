# Expired Scan Session Behavior — 2026-06-16

## Scope

The runtime API now has explicit tests and repository behavior for expired scan sessions.

## Contract

- `loadScanSession(sessionId)` reads only rows with `expires_at > now()`.
- If no active row is found, `loadScanSession(sessionId)` returns `null` and attempts to delete only that requested row when it is expired.
- `purgeExpiredScanSessions()` is available for future maintenance cleanup and deletes rows with `expires_at <= now()`.
- `/api/chat-step` returns `SESSION_LOST` for missing, empty, expired, or deleted sessions.
- `/api/share` already returns `SESSION_LOST` for missing, empty, expired, or deleted sessions.

## Safety

- Cleanup is bounded by `id` during ordinary session loads.
- Cleanup is best-effort and does not mask the `SESSION_LOST` response if the delete fails after an active read misses.
- Cleanup does not delete active sessions.
- Cleanup does not affect matching, OCR, store-price import, alias activation, or live proof gates.

## Verification

- `pnpm --dir web exec vitest run src/app/api/chat-step/__tests__/route.test.ts src/lib/server/__tests__/mvp-catalog-repository-sessions.test.ts`

## Remaining Gaps

- A scheduled/background cleanup job is still deferred; the helper is ready for a later maintenance or cron slice.
