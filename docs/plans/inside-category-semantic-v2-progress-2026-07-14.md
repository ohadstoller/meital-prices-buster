# Inside Category Semantic-v2 — Plan and Progress

Last updated: 2026-07-14

This is the durable progress companion to the [high-signal batch plan](./inside-category-semantic-v2-high-signal-batches-2026-07-13.md). It records what is actually complete, what is blocked, and which state boundaries have not been crossed.

## Current state

- **T0:** implemented and tested locally, but not formally frozen, pushed, or closed.
- **T1:** not started.
- **Non-fish production:** unchanged; no other Inside Category term has been migrated.
- **Railway:** no T0 rollout/deploy was performed from this work.
- **Database:** no new non-fish migration was applied.

The remaining T0 remediation pass is now implemented locally: full-inventory supersession checks, retry/packet chronology binding, semantic authorization binding, artifact-derived freshness, execution-scope binding, credential-safe references, environment equality, and schema/runtime parity tests. A fresh review found no remaining semantic-reference blocker. Because Luna runtime identity is not observable, the plan now explicitly restricts Luna to read-only preparation and assigns all implementation/release work to Sol. T0 still requires the immutable B → E → C freeze before it can close.

T1 preparation was started only as a read-only preflight. The five legacy corpora reconcile to **922 rows** with deterministic source hashes, but final T1 semantic corpora are correctly blocked until exact T0 closeout C exists and each term has an independently approved `semanticV2` policy. No T1 migration or deployment has occurred.

## Completed T0 evidence

- Fish semantic-v2 pilot is the production reference: `0` active fish v1 rows, `106` active v2 rows, and `0` active overlap.
- Generalized corpus generator, smoke harness, collision-risk audit, schema compiler/tests, ledger/evidence validators, and exact-C Git verification are implemented.
- Verification completed: full Vitest `1,687 passed / 1 skipped`; focused evidence/schema `61/61`; TypeScript, lint, build, risk audit, and local OCR/browser E2E passed.
- Local E2E proof covered real OCR upload, `8` matched products, `7` unmatched products, chat pagination, PNG share, and browser upload-to-share.

## Why T0 is not frozen

“Sol Ultra review” means an independent read-only code review performed by the `gpt-5.6-sol` model with ultra reasoning. It is a release gate, not a test runner. It reviews the exact diff for security, provenance, state-machine, schema, and regression risks.

The latest review still requested changes around:

1. field-specific safe reference grammars (Git refs, object-store paths, and human-envelope references must not be interchangeable);
2. traversal, empty path segments, UUID/session identifiers, and schema/runtime parity;
3. dedicated regression tests for invalid dispatched packet states and stale blocked/superseded packet references.

Until a fresh review returns `APPROVE`, T0 cannot be frozen or pushed as the immutable baseline C.

## T1 and later candidates

The audit found `0` confirmed bugs outside the fish pilot. It identified `29` high-signal and `22` medium-signal pointers. These are review priorities, not confirmed defects.

T1 is the first non-fish batch:

`ice_cream`, `frozen_schnitzel`, `pretzels`, `grapes`, `canola_oil`.

Subsequent high-signal batches are documented in the main plan, including body wash/toothpaste, deodorant/wet wipes/diapers, beverages, chilled products, pantry terms, vegetables, chocolate, and fruits. Medium-signal terms are deferred until the high-signal work and a new audit are complete.

## Relative effort

T0 is the heaviest platform/setup work because it creates the reusable trust boundary: corpus model, schemas, evidence chain, migration gates, no-deploy ceremony, and review harness.

T1 should be materially lighter because it reuses those primitives, but it still owns five terms end-to-end: corpus review, positive/hostile/negative metrics, quarantine decision, local migration and browser proof, human acceptance, Railway deployment, production migration, and production/session proof.

Current planning estimate for the full 29 high-signal rollout is **84–158 active Codex hours**, target **about 116 hours**. T1 itself is estimated at roughly **10–18 active Codex hours**, excluding human approval waits, Railway queues, and rework. The estimate must be recalibrated after T0 closes and the first batch exposes the real review density.

## Model-routing decision

The plan uses a tiered model policy rather than spending the highest-cost model on every step:

- **`gpt-5.6-sol` with ultra reasoning** is reserved for the persistent planner, architecture and safety-boundary decisions, adversarial review, final verification, and release/migration approval gates. It is not the routine implementation model.
- **`gpt-5.6-luna` with normal/medium reasoning** is restricted to read-only deterministic lookup and preparation because its worker runtime identity is not observable. It has no implementation, semantic-labeling, migration, or release authority.
- **`gpt-5.5`** is an escalation path only when Luna encounters unresolved ambiguity, a failed quality gate, or an architectural/security boundary that needs deeper diagnosis. It is not the default executor.
- **`gpt-5.3-codex-spark`** is limited to low-risk repository lookup and mechanical triage. It cannot define semantic policy, approve migrations, or make release decisions.

Sol owns implementation, review/verifier work, semantic decisions, and all approval-gated Railway, migration, session, and browser-proof decisions. Luna remains read-only until independently verifiable runtime metadata exists.

## Next gate sequence

1. Finish the reference-grammar and packet-state regression fixes.
2. Obtain fresh Sol Ultra `APPROVE` on the exact tree.
3. Freeze and push T0 B → E → C, proving Railway did not deploy.
4. Start T1 from exact immutable C only.
5. Complete T1 locally and stop for human review before any Railway or production migration.
