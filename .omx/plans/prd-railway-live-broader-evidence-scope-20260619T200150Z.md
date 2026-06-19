# PRD: Railway Live Broader Evidence Scope

## Decision

Treat the current expanded-catalog comparison scope as an explicit approved evidence-store-set diagnostic until live Railway smoke proves it is deployed and visible. The live app may show cheaper official evidence from the current approved DB evidence store set, but must not imply strict two-selected-store-only proof or arbitrary Hebrew receipt support.

## Scope

1. Verify public Railway health and current API behavior after the pushed `main` commit.
2. Run the existing live OCR/API/browser smoke against the controlled Rami Levy receipt fixture.
3. Capture whether live `/api/scan` exposes `capabilityFlags.comparisonScope`.
4. If the live app has the new metadata and the smoke passes, record a live evidence artifact that states:
   - product count,
   - unmatched count,
   - comparison scope mode,
   - chain/store counts,
   - whether broader proof stores are included,
   - flags proving fuzzy/runtime candidates remain disabled.
5. If Railway has not deployed the commit or the smoke does not expose scope, record the blocker honestly and keep the release gate pending.
6. Update `docs/STATUS.md` only with verified live reality.

## Out Of Scope

- Railway dashboard/source configuration changes.
- Railway DB writes/imports.
- DB migrations.
- Alias activation.
- Fuzzy/runtime candidate activation.
- Frontend copy redesign.
- Claiming broad arbitrary receipt support.

## Acceptance Criteria

- Public health is reachable and reports DB configured/reachable/schema-ready.
- Live OCR/API/browser smoke passes or produces a documented blocker.
- Live smoke evidence includes `capabilityFlags.comparisonScope` when deployed.
- Evidence keeps `fuzzyMatchingEnabled=false` and `runtimeCandidateMatchingEnabled=false`.
- `docs/STATUS.md` distinguishes local diagnostic proof from live deployed proof.

## RALPLAN-DR Summary

### Principles

- Release evidence must describe the actual store set used for comparison.
- Fail closed on missing deploy/readback evidence.
- Preserve matching conservatism.
- Prefer public smoke evidence when Railway auth readback is unavailable.

### Decision Drivers

- Avoid misleading two-store proof claims.
- Keep the client demo usable with official cheaper evidence.
- Avoid restarting DB/import/fuzzy work in a release-smoke slice.

### Viable Options

1. **Deploy/verify broader evidence-store scope live.**
   - Pros: aligns with product goal of finding official cheaper evidence somewhere in the approved DB; unblocks demo clarity.
   - Cons: requires wording/status discipline because it is not strict selected-store-only proof.
2. **Hold production to selected-store-only proof.**
   - Pros: simpler claim boundary.
   - Cons: may remove current useful cheaper findings and slow MVP proof momentum.

Chosen path: verify the current pushed live behavior and document the exact outcome. Do not change runtime filtering in this slice.
