# Inside Category Semantic-v2 High-signal Batch Plan

Status: T0 execution in progress; the plan is independently reviewed and revised, but final validator/model evidence, follow-up review, immutable B-E-C pushes, exact-C verification, and no-deploy proof remain. No deployment or data mutation is authorized by this file alone.

Date: 2026-07-13

Scope: the 29 Inside Category pointers ranked `high_signal` by the frozen collision-risk audit. `frozen_fish` is not assigned to a batch because its production migration and post-migration proof are complete: `0` active v1 rows, `106` active v2 rows, and `0` active overlap. The other **51** Inside Category pointers remain on v1; no other pointer has been migrated. The 22 `medium_signal` pointers are not classified as safe. After the 29 high-signal terms finish, T10 must rerun the full audit and obtain an explicit human risk-acceptance/prioritization decision for all 22 medium-signal terms.

Estimated active elapsed Codex time: **84-158 hours**, with a working target of about **116 hours**. This revises the earlier 80-150-hour estimate by 4-8 active hours for the non-deploy evidence channel, human-provenance adapter, schemas, validators, and gate tests; the clean local migration/runtime proof itself was already included. Human review/approval waits, live-session expiry, and Railway build queues are excluded. Human-requested rework consumes the range, and repeated rejection cycles require recalibration.

## Requirements summary

1. Separate the 29 terms by measured corpus workload and collision-risk shape, not by intuition alone.
2. Complete a mandatory T0 bootstrap/live-state gate, then execute nine independently handable Codex batch tasks. Every T1-T9 task owns its terms end to end: semantic policy, reviewed corpus, metrics, quarantine decision, local migration/proof, code review, Railway deployment, production migration, production/session/browser proof, and documentation. T10 then reruns the complete audit and records a human decision for the 22 medium-signal terms; it does not silently defer or declare them safe.
3. Keep pointer promotions serialized and hash-bound even when corpus preparation is parallelized or one code deployment carries multiple pointer specifications.
4. Preserve the fail-closed contract: a source alias may corroborate or veto category evidence, but it may never create category truth by itself (`.omx/plans/prd-insight-pointer-semantic-v2-remediation-20260712.md:116-182`).
5. Protect the already-delivered Planned Unique Insight Display work. Every task must verify that commit `0608468` is an ancestor of its base and must regression-test insight selection, ordering, and rendering before promotion.
6. Distinguish all state boundaries in every handoff: local code, pushed commit, merged `main`, Railway deployment, local database migration, production database migration, and browser/runtime proof.
7. Use a conservative tiered planner/executor strategy. `gpt-5.6-sol` with `ultra` reasoning owns implementation, semantic decisions, architecture, security-sensitive review, final verification, and approval-gated release decisions until a worker runtime exposes independently verifiable model/reasoning metadata. `gpt-5.6-luna` with normal/medium reasoning is restricted to read-only deterministic lookup/preparation; it must not edit code, author semantic labels, migrate data, or approve releases while its runtime identity is unobservable. `gpt-5.5` is an escalation path for unresolved ambiguity or failed gates. `gpt-5.3-codex-spark` is limited to low-risk repository lookup and mechanical triage. Fresh Sol reviewer/verifier tasks are read-only, and the persistent planner is the single production operator.
8. Add a mandatory batch-level human local-acceptance gate after all fixes, reviews, and the final local database migration/browser proof, but before any Railway deployment or production database migration. Approval must bind the exact release-candidate tree and local evidence; any subsequent material change invalidates it.

## Evidence boundary

The audit ranks work; it does not prove defects or safety. It found **zero confirmed bugs**, **29 high-signal** and **22 medium-signal** pointers, and explicitly does not calculate precision/recall before human-reviewed corpora exist ([audit README](../data/insight-pointer-risk-audit-2026-07-13/README.md#what-the-audit-means)). Its 29 high-signal pointers cover:

- 14,698 frozen v1 candidates;
- 3,124 heuristic review-queue rows;
- 1,200 source-dependent candidates;
- 27 split-field dependencies;
- all 62 observed strict-containment cases; and
- 1,077 pre-deduplication cross-pointer overlaps.

Those figures are workload and prioritization signals, not probabilities that a pointer is wrong. A term can only be promoted, deferred, or declared sufficiently safe after its corpus is reviewed and its metrics have defined denominators.

The fish pilot remains the implementation reference: its corpus expanded from 1,186 legacy rows to 1,412 semantic cases, produced 1,309 changed cases, and required a 102-of-103 unchanged-source-family sample ([fish corpus README](../data/insight-pointer-semantic-v2-2026-07-12/corpus/README.md#frozen-counts)). The plan therefore does not assume that a small heuristic queue means a small final corpus.

## Risk taxonomy

Use the dimensions below independently. Do not collapse them into a single probability score.

| Dimension | Bands | What it controls |
| --- | --- | --- |
| Frozen candidates | XS `<100`; small `100-249`; medium `250-499`; large `500-999`; broad `>=1000` | Base corpus and migration size |
| Review density | low `<10%`; moderate `10-<25%`; high `25-<40%`; critical `>=40%` | Expected manual review concentration |
| Strict containment | none `0`; present `1-2`; concentrated `3-5`; extreme `>=6` | Hostile inside-word and parent/child fixtures |
| Split field | none `0`; present `1-3`; concentrated `4-7`; extreme `>=8` | Name/alias/source-field composition review |
| Pre-dedup overlap | none `0`; low `1-9`; moderate `10-49`; high `50-99`; extreme `>=100` | Cross-pointer direction and exclusivity review |
| Exposure | low `<25`; moderate `25-<50`; high `50-<75`; very high `>=75` | Blast-radius ordering and proof depth |

Source dependency remains a separate count. Review density is a workload proxy; overlap is symmetric evidence and does not identify which pointer, if either, is too broad.

## Term risk matrix

`Queue %` is the heuristic review queue divided by frozen candidates. `Src`, `Split`, `Contain`, and `Overlap` are audit counts. The source files are [`ranked-pointers.jsonl`](../data/insight-pointer-risk-audit-2026-07-13/ranked-pointers.jsonl), [`review-queue.jsonl`](../data/insight-pointer-risk-audit-2026-07-13/review-queue.jsonl), and [`summary.json`](../data/insight-pointer-risk-audit-2026-07-13/summary.json).

| Task | Pointer | Candidates | Queue | Queue % | Src | Split | Contain | Overlap | Exposure | Primary risk shape |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| T1 | `ice_cream` | 355 | 125 | 35% | 73 | 0 | 1 | 23 | 60.9 | high review density + source dependence |
| T1 | `frozen_schnitzel` | 194 | 21 | 11% | 7 | 0 | 1 | 6 | 45.0 | bounded containment calibration |
| T1 | `pretzels` | 280 | 49 | 18% | 17 | 0 | 2 | 12 | 62.9 | containment + moderate overlap |
| T1 | `grapes` | 27 | 4 | 15% | 1 | 0 | 1 | 2 | 4.0 | child boundary required before `fruits` |
| T1 | `canola_oil` | 66 | 9 | 14% | 3 | 0 | 1 | 4 | 13.9 | small bounded containment case |
| T2 | `body_wash` | 307 | 92 | 30% | 60 | 2 | 1 | 8 | 62.7 | split-field + source dependence |
| T2 | `toothpaste` | 223 | 112 | 50% | 80 | 10 | 0 | 0 | 47.8 | extreme split-field + critical density |
| T2 | `laundry_powder` | 54 | 24 | 44% | 14 | 4 | 1 | 0 | 9.6 | concentrated split-field |
| T2 | `dishwasher_detergent` | 72 | 29 | 40% | 17 | 7 | 0 | 0 | 15.4 | concentrated split-field |
| T2 | `shampoo` | 749 | 43 | 6% | 19 | 0 | 3 | 12 | 87.4 | high exposure despite low queue density |
| T3 | `deodorant` | 750 | 167 | 22% | 73 | 0 | 2 | 29 | 87.6 | very-high exposure + source dependence |
| T3 | `wet_wipes` | 209 | 42 | 20% | 24 | 0 | 2 | 3 | 41.4 | bounded personal-care ambiguity |
| T3 | `diapers` | 80 | 55 | 69% | 48 | 0 | 0 | 0 | 24.1 | critical density + source dependence |
| T4 | `carbonated_drinks` | 770 | 184 | 24% | 29 | 0 | 1 | 130 | 92.0 | extreme overlap + very-high exposure |
| T4 | `white_wine` | 309 | 66 | 21% | 47 | 3 | 4 | 0 | 52.6 | split-field + concentrated containment |
| T4 | `oat_drink` | 134 | 40 | 30% | 19 | 1 | 0 | 5 | 34.0 | beverage identity context |
| T4 | `soy_drink` | 43 | 7 | 16% | 3 | 0 | 1 | 0 | 14.4 | small beverage boundary case |
| T5 | `chocolate_milk` | 286 | 121 | 42% | 27 | 0 | 3 | 59 | 65.5 | child boundary for `chocolate` + high density |
| T5 | `cream` | 244 | 92 | 38% | 24 | 0 | 1 | 66 | 58.4 | high chilled overlap |
| T5 | `cottage_cheese` | 18 | 4 | 22% | 1 | 0 | 1 | 3 | 7.6 | small chilled lexical boundary |
| T5 | `hummus` | 265 | 21 | 8% | 6 | 0 | 4 | 11 | 63.3 | concentrated containment |
| T6 | `coffee` | 501 | 125 | 25% | 48 | 0 | 4 | 17 | 81.8 | broad pantry variants + exposure |
| T6 | `flour` | 455 | 77 | 17% | 20 | 0 | 4 | 46 | 75.6 | concentrated containment + overlap |
| T6 | `breakfast_cereal` | 132 | 48 | 36% | 23 | 0 | 2 | 17 | 30.7 | cereal/fish-style substring boundary |
| T6 | `tuna` | 465 | 33 | 7% | 7 | 0 | 2 | 12 | 72.0 | high exposure despite low density |
| T6 | `mayonnaise` | 142 | 18 | 13% | 8 | 0 | 1 | 4 | 38.2 | bounded pantry lexical boundary |
| T7 | `vegetables` | 2,875 | 245 | 9% | 132 | 0 | 11 | 33 | 98.0 | broad parent + extreme containment |
| T8 | `chocolate` | 1,708 | 459 | 27% | 217 | 0 | 3 | 106 | 96.0 | broad parent + extreme overlap |
| T9 | `fruits` | 2,985 | 812 | 27% | 153 | 0 | 5 | 469 | 100.0 | largest queue + largest overlap |

## Batch map and order

| Task | Batch | Terms | Candidates | Queue | Src | Split | Contain | Overlap | Exposure mean/range | Active Codex time |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | --- | ---: |
| T0 | Bootstrap and live-state reconciliation | no new term | 0 | 0 | 0 | 0 | 0 | 0 | n/a | 4-6 h |
| T1 | Bounded containment calibration | `ice_cream`, `frozen_schnitzel`, `pretzels`, `grapes`, `canola_oil` | 922 | 208 | 101 | 0 | 6 | 47 | 37.3 / 4-62.9 | 10-18 h |
| T2 | Split-field mechanics | `body_wash`, `toothpaste`, `laundry_powder`, `dishwasher_detergent`, `shampoo` | 1,405 | 300 | 190 | 23 | 5 | 20 | 44.6 / 9.6-87.4 | 9-16 h |
| T3 | Personal-care exposure/density | `deodorant`, `wet_wipes`, `diapers` | 1,039 | 264 | 145 | 0 | 4 | 32 | 51.0 / 24.1-87.6 | 7-12 h |
| T4 | Beverage/context boundaries | `carbonated_drinks`, `white_wine`, `oat_drink`, `soy_drink` | 1,256 | 297 | 98 | 4 | 6 | 135 | 48.3 / 14.4-92 | 8-14 h |
| T5 | Chilled overlap boundaries | `chocolate_milk`, `cream`, `cottage_cheese`, `hummus` | 813 | 238 | 58 | 0 | 9 | 139 | 48.7 / 7.6-65.5 | 7-12 h |
| T6 | Pantry staples | `coffee`, `flour`, `breakfast_cereal`, `tuna`, `mayonnaise` | 1,695 | 301 | 106 | 0 | 13 | 96 | 59.7 / 30.7-81.8 | 8-14 h |
| T7 | Broad vegetables | `vegetables` | 2,875 | 245 | 132 | 0 | 11 | 33 | 98 | 9-16 h |
| T8 | Broad chocolate | `chocolate` | 1,708 | 459 | 217 | 0 | 3 | 106 | 96 | 9-17 h |
| T9 | Broad fruits | `fruits` | 2,985 | 812 | 153 | 0 | 5 | 469 | 100 | 13-24 h |
| **Total** |  | **29 unique terms** | **14,698** | **3,124** | **1,200** | **27** | **62** | **1,077** |  | **84-149 h; quote 84-158 h** |

Order and dependencies:

1. T0 must finish first. No T1 worktree may be created from uncommitted tooling, mutable evidence, or an unverified fish/production state.
2. T0 is committed and pushed to a non-`main` baseline branch as exact commit B without merge or deployment. Evidence E is rooted directly at B. A separately pushed checkpoint closeout commit C has exactly parent B and adds only its canonical per-task sealed checkpoint file that pins exact B and E objects/content. T1 branches from exact immutable C, records the B/C commit/tree hashes and E checkpoint hashes, and then runs end to end. It proves the first non-fish migration and establishes `grapes` as a hostile child-boundary fixture for T9. T0 support code first reaches Railway only as part of the exact human-approved T1 candidate.
3. T2-T6 corpus/spec preparation may run in parallel worktrees after T1, but shared-surface convergence, merge, deploy, and production writes are serialized. Each separate Codex task starts from the production state left by the last completed task.
4. T2 owns 23 of the 27 observed split-field cases. Its reviewed field-composition rules must be applied before T4 resolves the remaining four.
5. T5 must finish before T8 so proven `chocolate_milk` behavior becomes a hostile boundary for broad `chocolate`.
6. T7, T8, and T9 run as standalone broad-parent tasks. T9 is last because it has the largest review queue and overlap set.
7. Recompute conflicts and generate a fresh production packet after every pointer migration. Never reuse an earlier local or production packet, approval hash, session count, or readback.
8. After T1-T9 close, T10 reruns the complete 51-term collision-risk audit against the then-current production inventory. A human must explicitly accept continued v1 risk, reprioritize, or authorize a new migration plan for each of the 22 current `medium_signal` terms.

## Execution tracker

Update this table only after the referenced evidence exists.

| Task | Status | Required predecessor | Evidence root |
| --- | --- | --- | --- |
| T0 | In progress | none | `docs/data/insight-pointer-semantic-v2-batches-2026-07-13/task-00-bootstrap/` |
| T1 | Pending | T0 | `docs/data/insight-pointer-semantic-v2-batches-2026-07-13/task-01-containment/` |
| T2 | Pending | T1 | `docs/data/insight-pointer-semantic-v2-batches-2026-07-13/task-02-split-fields/` |
| T3 | Pending | T1 | `docs/data/insight-pointer-semantic-v2-batches-2026-07-13/task-03-personal-care/` |
| T4 | Pending | T1 plus T2 rule handoff | `docs/data/insight-pointer-semantic-v2-batches-2026-07-13/task-04-beverages/` |
| T5 | Pending | T1 | `docs/data/insight-pointer-semantic-v2-batches-2026-07-13/task-05-chilled/` |
| T6 | Pending | T1 | `docs/data/insight-pointer-semantic-v2-batches-2026-07-13/task-06-pantry/` |
| T7 | Pending | T1-T6 production state | `docs/data/insight-pointer-semantic-v2-batches-2026-07-13/task-07-vegetables/` |
| T8 | Pending | T5 and current production state | `docs/data/insight-pointer-semantic-v2-batches-2026-07-13/task-08-chocolate/` |
| T9 | Pending | T1 and current production state | `docs/data/insight-pointer-semantic-v2-batches-2026-07-13/task-09-fruits/` |
| T10 | Pending | T1-T9 | `docs/data/insight-pointer-semantic-v2-batches-2026-07-13/task-10-medium-signal-decision/` |

## Model-routing contract: planner brain plus fast executioners

Use one strong, context-rich brain and several small, bounded execution contexts.

### Resolved model configuration

- Planner brain: `gpt-5.6-sol` with `ultra` reasoning, with the full canonical plan, batch state, prior decisions, hashes, and evidence ledger.
- Independent reviewer/verifier: a fresh `gpt-5.6-sol` context with `ultra` reasoning that did not author the change it reviews.
- Selected fast-preparation candidate: `gpt-5.6-luna` with `medium` reasoning. Its dispatch request is recorded, but the worker runtime did not expose a separate in-task model/reasoning readback. The calibration therefore rejects implementation authority and permits only read-only deterministic preparation. `gpt-5.3-codex-spark` with `high` reasoning was rejected after its explicitly selected task ended with `systemError`.
- The callable and dispatch surfaces are resolved. A prompt label remains insufficient model-selection evidence; use the recorded dispatch surface and preserve the observation boundary on every later calibration.
- “Persistent” means one planner brain remains authoritative for the lifetime of a batch task. Across separate T1-T9 tasks, continuity is file-backed through the canonical plan, execution tracker, batch README, hashes, and evidence ledger; each new `gpt-5.6-sol` brain must rehydrate from those artifacts rather than relying on hidden conversational memory.

### Dispatch topology

A prompt cannot change the model of its current task. T0 must select, prove, and record one real dispatch topology:

1. Start each Tn planner task with `gpt-5.6-sol` and `ultra` reasoning selected through the exact supported UI/CLI/runtime surface; preflight and record the actual model ID and reasoning setting before repository work.
2. Write a non-secret execution packet to the batch artifact path.
3. Dispatch only read-only deterministic preparation packets to a separate task or worker pool. Until runtime model selection is independently observable, all implementation and semantic work stays with the Sol planner.
4. The fast task/pool writes a structured return artifact. The 5.6 planner reads and accepts/rejects it in its own task.
5. Dispatch the integrated diff/evidence to a separate fresh `gpt-5.6-sol` `ultra` review task. The review task writes a read-only verdict; it does not deploy, migrate, create sessions, or mutate production.
6. If the available runtime cannot prove separate model selection, disable the cheaper lane and execute with the 5.6 planner. Never simulate model separation with prompt wording alone.

T0 records the exact surface and evidence for each role: UI selection or command, runtime/task type, model ID, reasoning setting, whether child-model selection exists, and the packet/return path used. Every T1-T9 task repeats the planner-model preflight before reading or editing repository files.

### Authority by role

| Work | Planner brain (`gpt-5.6-sol`, `ultra`) | Fast executioner |
| --- | --- | --- |
| Batch decomposition, dependencies, state ledger, packet creation | Owns | No |
| File/symbol inventory, counts, deterministic partitioning/dedupe, schema/hash/path checks | Defines/checks | Executes |
| Bounded code/test/doc edits with exact requested diff and acceptance commands | Specifies and validates | Executes |
| Mechanical implementation of an already approved semantic clause/fixture list | Approves exact content first | May transcribe/implement only |
| First-pass obvious negative/unchanged label proposal | Defines rules and samples | May propose |
| Positive labels; source-only, split-field, containment, overlap, display-gap, ambiguous cases | Decides/reviews | No decision authority |
| Semantic-v2 policy, required context, variants, negatives, hostile boundaries | Owns | No invention or widening |
| Cross-pointer directionality, quarantine/release, payload decision | Owns | No |
| Code review and follow-up review | Fresh independent 5.6 contexts | May fix exact findings in a new packet |
| Assemble hash-bound local review pack; record human decision | Owns; cannot self-approve | No |
| Railway, database write, rollback/readback, session-creating API/browser proof | Persistent planner owns and operates | No production authority |
| Final completion claim | Owns | No |

Independent 5.6 reviewers/verifiers are read-only and receive no production credentials. They verify the integrated diff and redacted/hash-bound evidence, then return a verdict to the persistent planner. Only that planner may perform production mutations or proof traffic that creates sessions.

### Execution packet contract

The planner brain gives an executioner one bounded packet at a time; the executioner does not need the whole plan. Every packet contains:

1. Batch, pointer, and unique subtask ID.
2. One concrete objective and explicit non-goals.
3. Allowed files/directories and forbidden surfaces.
4. Exact input/config/corpus hashes and invariants that may not change.
5. Expected diff or artifact schema.
6. Exact commands and testable pass criteria.
7. Required return evidence: changed files, diff summary, command outputs, artifact hashes, warnings, and unresolved uncertainty.
8. Stop/escalate conditions: ambiguity, unexpected shared-file conflict, changed bound input, unlisted file needed, semantic decision needed, failing invariant, production/credential access, or destructive action.

### Handoff loop

1. The planner brain refreshes state, makes the semantic/safety decision, and emits one execution packet.
2. The fast executioner performs only that packet and returns evidence; it cannot reinterpret scope or declare completion.
3. The planner brain checks the diff, hashes, invariants, and tests. Rejected work becomes a narrower correction packet or is taken back by the brain.
4. A fresh read-only 5.6 reviewer examines the integrated result. Findings become new bounded execution packets; the authoring planner cannot self-approve.
5. The persistent 5.6 planner assembles the local review request, then stops for the human's exact hash-bound decision. Only after that decision validates may it perform approval-gated Railway, production migration, production/session/browser proof, and task closeout. A fresh read-only 5.6 verifier reviews the resulting redacted/hash-bound evidence and returns a verdict that the planner integrates.

Guardrails:

- Fast output must be deterministically revalidated before planner acceptance.
- The executioner may never attest a corpus, resolve ambiguity, invent semantic policy, approve a payload, operate Railway, write a database, handle production credentials, or claim a task complete.
- Reviewers/verifiers may never hold production credentials or issue mutating/session-creating requests; they review evidence only.
- Any semantic error in an executioner-reviewed sample escalates the affected term/source family and that task type to planner-brain-only work until recalibrated.
- Human approval remains mandatory for the exact corpus attestation and exact target-bound migration payload hash. Model strength cannot replace either gate.
- Batch-level local acceptance is a third, distinct human gate. It approves the exact integrated local candidate and proof pack, not individual corpus labels or a production payload.
- This routing is intended to reduce cost and latency, not reduce the 84-158-hour safety estimate until T1 calibration provides measured evidence.

## T0 - bootstrap and live-state reconciliation

T0 is a prerequisite gate, not a term migration batch. Complete it in the current lane before opening T1 as a separate task.

1. Review the full generalized-tooling/audit/plan diff in the current working tree. Fix every finding, run an independent follow-up review, and rerun the relevant tests and reproducibility commands.
2. Before any push, resolve and record every Railway deployment trigger. Current live configuration watches `main`; a `main` push auto-deploys, and no preview environment was observed. T0 therefore must not merge to or push `main`, invoke a Railway deploy, or mutate production. T0 support code is not deployed separately; its first Railway release occurs only inside a human-approved T1 candidate.
3. Establish a dedicated non-`main` Git evidence ref E for per-batch requests, decisions, manifests, ledgers, and closeout documentation. The private free GitHub repository cannot server-side protect this ref, so the trust boundary is the independently recorded full SHA of checkpoint commit C plus an append-only parent/ledger validator and exact commit/object/content hashes. E's genesis has exactly parent baseline B and every ledger entry binds B. C has exactly parent B, adds only its canonical per-task sealed `evidence-checkpoint.json`, and pins exact B and E objects/content. Rewrite, deletion, parent discontinuity, unavailable evidence, an arbitrary expectation file, or any additional/non-canonical C diff must fail closed and block deployment. Prove that the E and C pushes do not trigger a Railway production or preview deployment. Approval evidence must never be committed into the frozen application candidate it approves.
   - Closeout retries are sibling C commits from the same frozen B, each adding the same canonical per-task path and pinning the then-current E tip. Never build C2 on C1, merge/deploy C, or use C as the next application candidate. If E advances, old C must fail; if the candidate tree changes, create a new B before its sibling C. T0 C alone is used once as T1's starting commit so the bootstrap trust framework enters ancestry.
4. Add explicit `.gitignore` rules for `generated/inside-category-semantic-v2/local/` and `generated/inside-category-semantic-v2/production/`, then prove both with `git check-ignore`. Commit only the intended generalized tooling, audit evidence, all eight schemas and validators, provenance foundation, ignore rules, and tracked plan/index changes; push exact baseline B to a non-`main` branch and record its commit and tree hashes. After E is sealed, create and push exact closeout C as the one-file child of B and record C's commit/tree plus checkpoint artifact/expectation hashes. Do not merge or deploy either commit. Do not ask T1 to branch from B, a moving branch, an arbitrary expectation, or files that exist only in this dirty working tree.
5. Verify that `0608468` is an ancestor of the bootstrap SHA and preserve all unrelated concurrent changes.
6. Preserve the resolved planner/reviewer model as `gpt-5.6-sol` with `ultra` reasoning and the actual dispatch surface. Preserve the Luna calibration as **read-only-preparation-only** because worker runtime identity was unavailable; do not describe it as an accepted executioner calibration. Keep the failed Spark attempt as rejection evidence.
7. Keep the four calibration cases as evidence, but because worker identity is not observable, restrict Luna to read-only deterministic preparation. A future runtime with verifiable model/reasoning readback may repeat the calibration before any implementation authority is reconsidered.
8. Preserve the completed fish live proof under `task-00-bootstrap/README.md`: Railway commit/deployment, health/version, production database identity hash, active fish v1/v2/overlap counts, quarantine/backup/session readback, API/share/browser proof, logs, and metrics. The verify-only database pass must be recorded as read-only.
9. Create the batch evidence root; update the tracker/status/index; run final and follow-up review/check passes; finish model calibration; commit and push baseline B; push separate evidence ref E; create and push one-file closeout C; retrieve exact C and run the B-E-C verifier; then prove Railway deployment history did not change after any of those pushes.
10. T0 is complete only when B, E, and C are immutable and retrievable, C's sole parent and sole-file diff validate, C's sealed checkpoint pins exact B and E objects/content, all eight schema/validator/provenance foundations pass, model calibration passes, both review passes are clear, and none of the B/E/C pushes deployed Railway. T1 then branches from exact C and records B/C commit/tree hashes, E checkpoint hashes, and `0608468` ancestry.

T0 estimate: 4-6 active Codex hours, including deployment-trigger/no-deploy-evidence-channel proof. The fish live-state prerequisite is already confirmed; final validator/model evidence, follow-up review, immutable B-E-C pushes, exact-C verification, and no-deploy proof still determine T0 completion.

## One-time non-fish integration owned by T1

T0 owns all eight schemas, runtime validators, canonical hashing, supersession validation, append-only evidence-chain validation, and the independently verifiable human-provenance foundation. T1 must not redesign those trust primitives. Before its first non-fish promotion, T1 wires them into the domain gates and closes these reusable integration gaps:

1. Replace fish-specific attestation readers in `web/scripts/product-insights/build-semantic-pointer-v2-promotion-packet.ts` and `web/scripts/product-insights/promote-semantic-pointer-v2.ts` with a pointer/config-bound generic reader. The current calls to `readFrozenFishHumanAttestationFile` are not a valid non-fish boundary.
2. Add a complete non-fish prepare/finalize/dry-run/rollback/write/verify-only integration path.
3. Implement and prove an explicit, target-bound, hash-bound production quarantine apply/release capability in `web/scripts/product-insights/apply-semantic-pointer-quarantine.ts`; retain the current refusal unless the production mode, target identity, approvals, and readback gates are all present. Actual production quarantine mutation remains conditional on a reviewed confirmed false pair, but the safe capability is not optional.
4. Wire T0's generic local-acceptance and exact-C-derived human-decision primitives into the corpus-attestation, local-acceptance, and production-payload gates. Each gate supplies the independently recorded latest C plus the expected task ID, candidate B commit/tree, envelope ID/hash, and explicit `approved` decision; the verifier derives the complete subject chain from C's pinned E tip. Railway/production preflight must reject absent, rejected, provenance-free, stale, superseded, cross-task, cross-candidate, or otherwise mismatched approval.
5. Prove generic attestation, promotion, quarantine, release, no-op, and all three human-gate validation paths with unit/integration tests before adding the T1 pointer policies.

No later task may copy fish-named paths, accept fish-specific defaults, or assume T1 completed merely because generic generation works.

## Universal end-to-end task contract

Every T1-T9 Codex task must execute all stages below. A batch can share one reviewed code deployment, but each pointer keeps a separate corpus attestation, payload approval, migration transaction, rollback/readback record, affected-session gate, and browser proof.

### Stage 0 - refresh actual state

1. Preflight the actual planner task model ID and reasoning setting through the T0-approved dispatch surface before repository work. If it is not `gpt-5.6-sol` with `ultra` reasoning, stop rather than relying on prompt identity.
2. Start from the latest `main` after the preceding batch. Record branch, commit, working-tree status, and whether `0608468` is an ancestor.
3. Resolve and record the exact local database, production database, Railway project, environment, service, domain, and current deployment.
4. Capture `/api/version`, `/api/health`, active v1/v2 inventory, quarantine state, generated-insight epoch, and affected live-session count.
5. Diff against concurrent/merged work before editing. Do not overwrite unrelated dirty changes.
6. Treat an older packet, corpus hash, release, session count, deployment status, or browser screenshot as stale.

### Stage 1 - freeze scope and author semantic policy

1. Freeze each pointer's approved-candidate input, source families, aliases, current v1 matches, cross-pointer conflicts, quarantine rows, config, and hashes.
2. Add a pointer-specific `semanticV2` specification in `web/src/lib/product-insights/insight-pointer-expanded-catalog.ts`: identity clauses, required context, allowed variants, explicit negatives, and field-composition policy.
3. Make source fields corroborating or veto evidence only. A canonical name that lacks semantic category evidence must remain rejected even when a source alias contains the term.
4. Keep every unresolved cross-pointer case fail-closed. Do not silently widen this task to a medium-signal pointer; record and defer it unless a separately approved plan adds that pointer.

### Stage 2 - build and review the corpus

1. Generate a complete per-pointer corpus using `web/scripts/product-insights/semantic-pointer-corpus-generator.ts`, with config/input hashes recorded in the manifest.
2. Cover all frozen candidates and every audit signal: source-only, split-field, containment, alias disagreement, display-context gap, canonical conflict, pre-dedup overlap, changed candidates, and the required unchanged-source-family sample.
3. Partition the corpus report by risk reason and review lane: positive, hostile-positive, hostile-negative, unchanged, source-only, split-field, containment, alias disagreement, display-gap, canonical conflict, overlap, and ambiguous. Record counts and completion for every partition in the corpus README/evaluation; a row may belong to several partitions but has one final label.
4. Add explicit positive, hostile-positive, hostile-negative, unrelated-positive, and parent/child boundary fixtures. A substring inside a longer Hebrew word must not satisfy an exact-token/phrase clause unless the reviewed semantic policy explicitly permits it.
5. Let the calibrated fast executioner propose only deterministic/obvious labels through a bounded packet; route all positives and all signaled/ambiguous rows to the 5.6 planner brain for decision and a fresh 5.6 context for review.
6. Before final agent review/attestation, merge or rebase the latest `main`, resolve all shared matcher/catalog/generator conflicts, and regenerate the corpus, manifest, evaluation, and label hashes. Any bound-input change invalidates earlier review or attestation.
7. Complete independent agent review, resolve every disagreement, then obtain human attestation over the exact final manifest and label hashes. Changing any bound input invalidates the attestation.

### Stage 3 - metrics, conflict, and quarantine gate

1. Run the classifier/evaluator with explicit denominators. Mandatory outcome: 100% required corpus coverage, precision `1.0`, recall `1.0`, zero false positives, zero false negatives, zero duplicate labels, and zero stale/missing labels.
2. Enumerate all active v1 pairs that are confirmed false by the reviewed corpus.
3. Record one explicit quarantine branch per pointer: (a) immediate target-bound production containment for a confirmed active false pair that cannot safely wait, (b) atomic v1 retirement through the promotion packet when separate containment is unnecessary, or (c) an approval-hash-bound no-op decision when no quarantine applies.
4. Every apply, release, retirement, or no-op branch requires exact target/corpus hashes, approval, readback, and evidence. Release only when the target, corpus, and decision hashes still match.
5. Resolve cross-pointer ownership/direction for every importable overlap. Unresolved rows stay blocked rather than being promoted optimistically.

### Stage 4 - local controlled migration and runtime proof

1. Generate local v2 candidate rows and a fresh target-bound proposal for one pointer.
2. Obtain human approval for the exact payload hash.
3. Capture a controlled pre-migration persisted session affected by the target pointer, record its ID/epoch, expire or invalidate it, and prove the affected-session count is zero before the write.
4. Run local dry-run, rollback proof, write, and verify-only readback under the global generated-insight epoch/migration lock.
5. Assert exact v1 retirement, exact approved v2 set, backup presence, zero active v1/v2 overlap, zero active quarantined matches, and an unchanged hash/count for unrelated active inventory.
6. Prove the pre-migration session is rejected/expired after the epoch change and cannot expose v1 data; report migration success and stale-session clearance as separate results.
7. Repeat pointer-by-pointer, regenerating the next packet after every write.
8. Run the real local flow through `/api/scan`, a fresh persisted scan session, every `/api/chat-step` page, and `/api/share`; verify the 430x932 browser flow.
9. For every pointer prove a true positive, hostile negative, unrelated positive, and relevant child/parent boundary. Assert unchanged product identity, price, totals, result ordering, and unique-insight display behavior.

### Stage 5 - review and release code

1. Run a comprehensive code review in a fresh `gpt-5.6-sol` `ultra` context across matcher semantics, corpus integrity, migration safety, concurrency, tests, docs, and UI regression risk.
2. Fix every actionable finding.
3. Run a second independent `gpt-5.6-sol` `ultra` follow-up review in another fresh context; repeat until there are no open actionable findings.
4. Run targeted unit/integration tests, the full product-insights suite, full Vitest suite, TypeScript, ESLint, Next production build, and relevant database/concurrency tests. Use a real two-client epoch/lock test when shared migration code changed.
5. Immediately before release, merge/rebase the latest `main` again. If conflict resolution changes any bound semantic/corpus/generator input, invalidate the attestation/payload, regenerate artifacts, repeat review, and rerun all affected tests.
6. Review the final diff against the task plan and `0608468` before commit.
7. Commit with the repository Lore trailers and record the candidate commit and tree hashes. Push only to a branch/ref that T0 proved cannot trigger a Railway production or preview deployment; otherwise keep the candidate local and preserve its commit/tree plus review artifacts until approval. Do not merge or otherwise trigger Railway. Enter the serialized human-review/merge/deploy/migration queue.

### Stage 6 - mandatory human local-acceptance gate

Every T1-T9 batch stops here for explicit human review. This gate is separate from corpus attestation and payload approval: it proves the repaired batch in the real local application backed by the locally migrated database.

1. Freeze the exact release-candidate commit/tree after Stage 5. No code, semantic spec, corpus, config, migration tooling, or test-fixture edit is allowed during the review gate.
2. From a clean recorded local database baseline, run schema migrations and the batch's pointer-by-pointer local controlled migrations using that candidate. Re-run rollback/readback, v1/v2/quarantine/unrelated-inventory assertions, stale-session proof, and all final local tests.
3. Launch the exact candidate against that migrated local database with production-like settings and mocks disabled. Run the local API/session/chat/share/browser proof again and keep the 430x932 local review surface available to the human.
4. Build one batch review pack containing: candidate commit/tree, local DB identity/schema and before/after counts, corpus/attestation/evaluation and migration-packet hashes, test/build summary, known deferrals, proof-manifest hash, and per-pointer links/screenshots for at least one true positive, one hostile negative, one unrelated positive, and every relevant parent/child boundary. Include Unique Insight Display ordering/rendering and unchanged product identity, prices, totals, and receipt ordering.
5. Generate an immutable `local-acceptance/proof-manifests/<proof-id>.json` and `local-acceptance/requests/<request-id>.json` in the T0-proven non-deploy evidence channel. The request binds every item above plus the exact reviewed case IDs, proof-manifest/review-pack hashes, and acceptance-validator version. These objects are not added to or used to amend the frozen application candidate.
6. Present the live local URL/review pack and exact request hash to the human, then stop. Approval must be an explicit response for that hash, such as `approve local gate <request-hash>`; silence, a previous general approval, corpus attestation, or payload approval is not sufficient and cannot be auto-resolved.
7. Capture the response only through the trusted human-decision provenance adapter. For either approval or rejection, write a new immutable `local-acceptance/decisions/<decision-id>.json` binding the stable human actor reference, actor type, normalized response, source system plus thread/message or detached-signature reference/hash, timestamp, and exact request hash. The validator fails closed on agent-authored, unverifiable, or provenance-free decisions.
8. If the human rejects or reports a finding, append the rejection/findings and decision hash to the decision ledger, make no Railway or production change, return to the applicable Stage 1-5 work, rebuild/remigrate from a clean local baseline, and issue new proof/request IDs. Preserve the earlier objects and mark their supersession links; never overwrite them.
9. If approved, run the validator over the exact request, decision, proof manifest, review pack, candidate, and current local state. It must return `human_local_approved` with zero provenance, hash, coverage, or state mismatches. Any change to any request-bound field invalidates the decision and requires new proof/request/decision objects and human review.

### Stage 7 - Railway deployment and production migration

Only the persistent Tn planner task may execute Stage 7 or issue credentials, mutating requests, or session-creating proof traffic. Fast executioners and independent reviewers/verifiers remain read-only.

1. Re-run the local-acceptance validator and verify `human_local_approved` for the exact frozen application candidate commit/tree before any merge, auto-deploy trigger, Railway CLI call, production promotion-payload generation, or production migration. Retrieve approval objects from the non-deploy evidence channel; do not copy them into the candidate tree.
2. Follow the T0-recorded deployment-trigger procedure. If merging to `main` auto-deploys, verify the proposed merge result has the exact approved application tree before merging; if that cannot be guaranteed, keep the deploy hold/manual path and do not merge. A merge commit is allowed only when its tree is byte-identical to the human-approved candidate and the mapping is recorded. Evidence-only files are not an exception. Any tree difference invalidates approval and returns to Stage 6.
3. Resolve the explicit Railway project/environment/service context before every command; do not depend on implicit linking.
4. Deploy the approved tree once with an auditable message containing the batch and local-acceptance hash when using Railway CLI, or record the exact auto-deployment/compatible existing deployment when there is no code delta. Do not deploy merely to create activity.
5. Wait for deployment `SUCCESS`; verify the exact deployed SHA and its approved-tree mapping through `/api/version`, `/api/health`, bounded build/runtime logs, and service metrics.
6. Capture a fresh production baseline. Generate production candidates and proposals from production state; never reuse local packets. Even when no Railway deploy was needed, the batch-level local human approval remains mandatory before this production work.
7. Create and record a controlled pre-migration affected session, then expire/invalidate it. Require the production affected-session count to reach zero, including real sessions, before migration; do not force promotion through active sessions.
8. Obtain human approval for each exact production payload hash.
9. For one pointer at a time run production dry-run, rollback proof, atomic write, and verify-only readback under the global lock. Regenerate the next pointer's conflict evidence and packet afterward.
10. After each write, prove the recorded pre-migration session is expired/rejected and cannot expose v1 data. Record stale-session clearance separately from database migration completion.
11. On any mismatch, fail closed: stop the batch, preserve the backup/evidence, rollback or disable the affected pointer as defined by the packet, and leave the task open.

### Stage 8 - production proof and closeout

1. Run fresh production `/api/scan`, session, all chat pages, `/api/share`, and 430x932 browser proof for every pointer's positive and hostile-negative boundary.
2. Verify logs/metrics after proof traffic and confirm no matcher, migration, session, or rendering errors.
3. Record exact branch, approved application commit/tree, any byte-identical merge mapping, `main` ancestry, Railway deployment ID/status/SHA, production DB identity, backup ID, corpus/attestation/packet/local-acceptance hashes, v1/v2 counts, quarantine state, hashed/redacted pre-migration session reference plus epoch, separate stale-session-clearance result, API responses, and browser evidence. Keep the raw session ID only in the ignored operational root.
4. Send the redacted/hash-bound production evidence to a fresh read-only 5.6 verifier task. It returns an approve/reject verdict without production credentials or new proof traffic; the persistent planner resolves any finding.
5. Update `docs/STATUS.md`, `docs/data/INDEX.md`, this plan's task status, and the batch evidence README through the T0-proven non-deploy evidence ref. Carry the summary into a later human-approved application candidate; never trigger an extra unreviewed Railway deployment merely to merge evidence.
6. A task is complete only when all its terms are production-v2 and proven and the independent verifier approves. If one term is blocked, the batch remains open or this plan is explicitly revised; do not call a partly promoted batch complete.

## Task cards

T1-T9 inherit the universal contract. T0 is the separate bootstrap gate described above. Each card lists only additional focus and dependencies.

### T0 - bootstrap and live-state reconciliation

- Branch: current non-`main` planning/generalization branch, frozen as immutable baseline B; evidence uses separate non-deploy ref E; closeout C is the one-fixed-file child of B.
- Terms: none.
- Dependency: none.
- Required focus: reviewed/pushed B and C commit/tree hashes, E checkpoint hashes, B-E-C validation, `0608468` ancestry, all eight schemas/validators/provenance foundation, exact planner/executioner model calibration, every Railway production/preview deployment trigger and hold path, and completed fish production/migration/session/browser readback.
- Evidence: `docs/data/insight-pointer-semantic-v2-batches-2026-07-13/task-00-bootstrap/README.md`.
- Exit rule: B, E, and C are pushed but not merged or deployed; C is independently pinned, has exactly parent B and only its canonical per-task checkpoint-file addition, and seals exact B/E pins; the E/C pushes demonstrably create no Railway deployment; T1 branches from exact C.

### T1 - bounded containment calibration

- Branch: `codex/inside-category-v2-t1-containment`
- Terms: `ice_cream`, `frozen_schnitzel`, `pretzels`, `grapes`, `canola_oil`
- Dependency: completed T0; T1 branches from exact immutable closeout C and records B/C commit/tree plus E checkpoint hashes; none of T2-T9.
- Extra ownership: all one-time prerequisites above and the first complete non-fish promotion integration.
- Required hostile boundaries: exact-token versus inside-word Hebrew matches for every term; `grapes` versus broader fruit language; frozen modifier required for `frozen_schnitzel`; product/type modifiers that distinguish ice cream and canola oil from neighboring categories.
- Evidence: `docs/data/insight-pointer-semantic-v2-batches-2026-07-13/task-01-containment/README.md` and its per-pointer directories.
- Exit evidence: prove the generic path is no longer fish-named or fish-defaulted and capture a reusable reviewed task template.

### T2 - split-field mechanics

- Branch: `codex/inside-category-v2-t2-split-fields`
- Terms: `body_wash`, `toothpaste`, `laundry_powder`, `dishwasher_detergent`, `shampoo`
- Dependency: T1 production closeout.
- Required focus: 23 split-field cases, especially the 10 toothpaste, 7 dishwasher-detergent, and 4 laundry-powder cases. Establish when identity and context may coexist across canonical/alias fields without allowing source text to create truth.
- Evidence: `docs/data/insight-pointer-semantic-v2-batches-2026-07-13/task-02-split-fields/README.md` and its per-pointer directories.
- Handoff: publish the reviewed field-composition rule summary before T4 corpus finalization.

### T3 - personal-care exposure and density

- Branch: `codex/inside-category-v2-t3-personal-care`
- Terms: `deodorant`, `wet_wipes`, `diapers`
- Dependency: T1 production closeout.
- Required focus: high-exposure deodorant, source-dependent diapers with 69% review density, and adult/baby/cosmetic/household wipe boundaries.
- Evidence: `docs/data/insight-pointer-semantic-v2-batches-2026-07-13/task-03-personal-care/README.md` and its per-pointer directories.
- Required proof: hostile personal-care neighbors must not steal or duplicate one another's insights.

### T4 - beverage and context boundaries

- Branch: `codex/inside-category-v2-t4-beverages`
- Terms: `carbonated_drinks`, `white_wine`, `oat_drink`, `soy_drink`
- Dependencies: T1 and the T2 split-field rule handoff.
- Required focus: carbonated-drink overlap set, white-wine color/type context, and plant drink versus ingredient/product-name ambiguity.
- Evidence: `docs/data/insight-pointer-semantic-v2-batches-2026-07-13/task-04-beverages/README.md` and its per-pointer directories.
- Required proof: beverage parent/child and red/white or oat/soy hostile counterparts remain correctly separated, including deferred medium-signal pointers.

### T5 - chilled overlap boundaries

- Branch: `codex/inside-category-v2-t5-chilled`
- Terms: `chocolate_milk`, `cream`, `cottage_cheese`, `hummus`
- Dependency: T1 production closeout.
- Required focus: 139 overlaps and nine containment cases; chilled dairy/non-dairy neighbors; `chocolate_milk` as a proven child of the later broad chocolate task.
- Evidence: `docs/data/insight-pointer-semantic-v2-batches-2026-07-13/task-05-chilled/README.md` and its per-pointer directories.
- Handoff: freeze the final `chocolate_milk` hostile fixture and production evidence for T8.

### T6 - pantry staples

- Branch: `codex/inside-category-v2-t6-pantry`
- Terms: `coffee`, `flour`, `breakfast_cereal`, `tuna`, `mayonnaise`
- Dependency: T1 production closeout.
- Required focus: short-token containment, product/form variants, and the `breakfast_cereal` exact boundary that most closely exercises the original `דג` versus `דגנים` failure shape.
- Evidence: `docs/data/insight-pointer-semantic-v2-batches-2026-07-13/task-06-pantry/README.md` and its per-pointer directories.
- Required proof: broad pantry language and brand/source aliases cannot create a category match.

### T7 - broad vegetables

- Branch: `codex/inside-category-v2-t7-vegetables`
- Terms: `vegetables`
- Dependency: T1-T6 production state and freshly recomputed conflicts.
- Required focus: 2,875 candidates, 11 containment cases, parent-versus-specific-vegetable policy, and complete category coverage despite the low heuristic queue density.
- Evidence: `docs/data/insight-pointer-semantic-v2-batches-2026-07-13/task-07-vegetables/README.md` and its `vegetables/` directory.
- Exit rule: do not use the 9% queue density to sample away the remaining corpus; complete coverage and reviewed unchanged-source families still apply.

### T8 - broad chocolate

- Branch: `codex/inside-category-v2-t8-chocolate`
- Terms: `chocolate`
- Dependency: T5 production closeout and its `chocolate_milk` fixture.
- Required focus: 1,708 candidates, 459 queue rows, 217 source dependencies, 106 overlaps, and product-versus-flavor/ingredient/context boundaries.
- Evidence: `docs/data/insight-pointer-semantic-v2-batches-2026-07-13/task-08-chocolate/README.md` and its `chocolate/` directory.
- Required proof: `chocolate_milk` retains its reviewed behavior and broad chocolate does not claim it unless the explicit policy says both insights are compatible.

### T9 - broad fruits

- Branch: `codex/inside-category-v2-t9-fruits`
- Terms: `fruits`
- Dependency: T1 production closeout and its `grapes` fixture; all prior production migrations reflected in fresh conflicts.
- Required focus: 2,985 candidates, 812 queue rows, 153 source dependencies, 469 overlaps, parent-versus-specific-fruit policy, and the largest expected human-review burden.
- Evidence: `docs/data/insight-pointer-semantic-v2-batches-2026-07-13/task-09-fruits/README.md` and its `fruits/` directory.
- Required proof: `grapes` retains its reviewed behavior and broad fruit does not claim unrelated products through substring, flavor, ingredient, or source-only evidence.

### T10 - medium-signal re-audit and human decision

- Branch: a non-deploy evidence task based on the production state after T1-T9.
- Terms: all 22 pointers currently ranked `medium_signal`.
- Dependency: T1-T9 production closeout.
- Required focus: rerun the full 51-term audit against current inputs, explain every rank movement, and present the 22 medium-signal terms for explicit human risk acceptance, reprioritization, or authorization of a new migration plan.
- Evidence: `docs/data/insight-pointer-semantic-v2-batches-2026-07-13/task-10-medium-signal-decision/README.md` plus an immutable signed decision object.
- Exit rule: no medium-signal term is called safe merely because it was not in T1-T9; every term has an explicit current human disposition tied to the refreshed audit hash.

## Artifact layout

Create one logical evidence root. T0-owned schemas live in the non-`main` T0 baseline and first reach `main` only through the approved T1 release. Mutable per-batch instances live only on the T0-proven non-deploy evidence ref even when the paths below mirror repository paths:

```text
docs/data/insight-pointer-semantic-v2-batches-2026-07-13/
  schemas/
    decision-ledger.schema.json
    execution-packet.schema.json
    execution-return.schema.json
    review-verdict.schema.json
    local-acceptance-request.schema.json
    local-acceptance-decision.schema.json
    local-acceptance-proof-manifest.schema.json
    human-decision-envelope.schema.json
  task-00-bootstrap/
    README.md
    evidence-checkpoint.json
    evidence/
      decision-ledger.jsonl
      artifacts/
      human-decisions/<percent-encoded-envelope-id>.json
  task-01-containment/
    README.md
    evidence-checkpoint.json
    evidence/
      decision-ledger.jsonl
      execution-packets/<packet-id>.json
      execution-returns/<packet-id>.json
      reviews/<review-id>.json
      human-decisions/<percent-encoded-envelope-id>.json
      local-acceptance/
        requests/<request-id>.json
        decisions/<decision-id>.json
        proof-manifests/<proof-id>.json
    <pointer-id>/
      corpus/
        README.md
        cases.jsonl
        review-labels.jsonl
        manifest.json
        evaluation.json
        human-attestation.json
      quarantine-manifest.json
  task-02-split-fields/ ...
  task-03-personal-care/ ...
  task-04-beverages/ ...
  task-05-chilled/ ...
  task-06-pantry/ ...
  task-07-vegetables/ ...
  task-08-chocolate/ ...
  task-09-fruits/ ...
  task-10-medium-signal-decision/ ...
```

The eight schemas are versioned and T0-owned. T0 also owns their runtime validators, canonical hashing, supersession validation, append-only parent/ledger validation, and human-decision provenance foundation. Every packet, return, review, local-acceptance request, decision, proof manifest, and human-decision envelope is immutable and hash-bound; corrections create a new ID and the decision ledger records the forward `supersedes` predecessor link rather than rewriting history. Human-decision envelopes live only as direct JSON children of the canonical evidence-root `human-decisions/` subtree, with a reversible percent-encoded envelope ID as the filename. The exact-C verifier parses every envelope before subject filtering, rejects alternate locations/nesting/path-ID mismatches, and derives the full subject-scoped chain from C's pinned E tip; no caller-supplied history map is an approval authority.

Minimum non-secret fields:

- `decision-ledger.jsonl`: schema version, decision ID, batch/pointer, parent decision ID plus exact predecessor artifact hash in `supersedes`, timestamp, base SHA, logical worktree/branch, dispatcher surface, planner model ID/reasoning, input hashes, semantic decision/reference, rationale, packet/review IDs, status, and planner verdict.
- `execution-packets/<packet-id>.json`: schema version, packet ID/hash, parent decision ID, batch/pointer, base SHA/worktree/branch, dispatcher/runtime, required executioner model/reasoning, objective, non-goals, allowed paths, forbidden surfaces, approved semantic-clause reference/hash when applicable, input hashes, exact commands, pass criteria, required return fields, stop/escalate conditions, and status.
- `execution-returns/<packet-id>.json`: schema version, packet ID/hash observed, actual runtime/model/reasoning, base SHA observed, changed paths, diff/artifact hashes, command exit/result hashes or ignored-log references, scope-violation flag, escalation type, uncertainty, result hash, and completion status. It cannot contain a planner verdict.
- `reviews/<review-id>.json`: schema version, reviewed commit/artifact hashes, actual reviewer model/reasoning/runtime, read-only declaration, findings, verdict, and result hash.
- `local-acceptance/requests/<request-id>.json`: schema/validator version, request ID/hash, batch, candidate commit/tree, branch, non-deploy evidence-channel reference, local database identity hash and schema/migration version, clean-baseline reference hash, before/after v1/v2/quarantine/unrelated counts and hashes, corpus/attestation/evaluation hashes, local migration packet/readback hashes, test/build result hashes, proof-manifest and review-pack hashes, exact reviewed case IDs, local URL/surface metadata, deferrals, timestamp, status, and supersession links.
- `local-acceptance/decisions/<decision-id>.json`: schema version, decision ID, exact request ID/hash, human decision (`approved` or `rejected`), stable human actor reference and actor type, normalized source response, source system plus thread/message or detached-signature reference/hash, capture/provenance-adapter version, timestamp, finding references, supersession links, and validator result. The validator must independently verify human provenance and reject arbitrary agent-authored JSON while avoiding secrets or raw session identifiers.
- `local-acceptance/proof-manifests/<proof-id>.json`: schema/validator version, proof ID/hash, exact candidate commit/tree, reviewed runtime commit/environment, local DB/schema/baseline hashes, per-pointer positive/hostile-negative/unrelated/parent-child case IDs, Unique Insight Display and unchanged-product assertions, review-pack hash, redacted artifact references, artifact existence/content hashes, coverage result, timestamp, and supersession links. Its validator enforces every batch pointer and required case class, all referenced hashes, and current request consistency. Raw screenshots, session dumps, logs, database URLs, and runtime credentials remain in the ignored local operational root.

Each planner acceptance/rejection is appended to the decision ledger and references the immutable return/review hash. A README is a human summary, not the continuity source of truth.

The dedicated evidence ref has no server-side branch protection in the current private free GitHub repository. Its validator must retrieve the exact commit/object, verify content hashes and the expected parent/ledger chain, and reject rewrites, deletions, discontinuities, or unavailable objects. Availability failure blocks deployment rather than falling back to an unverified local copy.

Keep target-specific operational artifacts separate from reviewed corpus evidence:

```text
generated/inside-category-semantic-v2/local/<pointer-id>/...
generated/inside-category-semantic-v2/production/<pointer-id>/...
```

T0 must add and verify explicit repository ignore rules for both roots before any task writes them. Generated migration packets, raw local-review screenshots, database URLs/identities, raw pre-migration session IDs, live-session dumps, raw logs, and secrets stay ignored. The local-acceptance manifest/request/decision objects contain only non-secret hashes and redacted references and live in the T0-proven non-deploy evidence channel, never the frozen application candidate. Each batch `README.md` records only non-secret hashes, backup IDs, v1/v2 counts, exact commit/deployment, all three human approval boundaries, readback, and proof summary. A README may include a one-way hash or redacted suffix for a session identifier, never the raw identifier.

## Acceptance criteria

### Plan coverage

- T0 commits and pushes immutable non-`main` baseline B, B-rooted evidence E, and one-file closeout C without merging or deploying them; retrieves and verifies exact B-E-C; records completed fish live state; and proves both operational roots are ignored before T1 starts.
- T0 records `gpt-5.6-sol` with `ultra` reasoning for planner/reviewer work plus the calibrated `gpt-5.6-luna` or `gpt-5.3-codex-spark` executioner, its reasoning setting, calibration packets, executioner returns, and independent planner reproduction/verdict.
- T0 proves an actual dispatch surface for each role and all four calibration cases. Failure of coding scope/test/escalation calibration restricts the fast model to read-only deterministic work.
- Versioned decision-ledger, execution-packet, execution-return, review-verdict, local-acceptance-request, local-acceptance-decision, local-acceptance-proof-manifest, and human-decision-envelope schemas exist with T0-owned validators, canonical hashes, supersession checks, and provenance verification; every T1-T10 task records immutable, hash-bound non-secret artifacts and supersession links.
- T0 proves a durable non-deploy evidence ref: independently supplied exact C loads only its canonical per-task sealed checkpoint file, C has exactly parent B and only that addition, the artifact pins exact B/E commit/tree/content hashes, append-only parent/ledger validation passes, rewrite/deletion/unavailability/arbitrary expectations fail closed, and B/E/C pushes do not trigger Railway production or preview deployment.
- Exactly 29 unique high-signal pointer IDs are assigned: no duplicate, missing, extra, or medium-signal term.
- Batch totals reconcile to 14,698 candidates, 3,124 queue rows, 1,200 source dependencies, 27 split-field cases, 62 containment cases, and 1,077 overlaps.
- T1 precedes T9; T5 precedes T8; T2 field-composition findings precede T4 finalization.
- T10 follows T1-T9 and records an explicit refreshed human disposition for all 22 medium-signal terms; none is implicitly declared safe.

### Per-pointer semantic/corpus gate

- Pointer-specific semantic policy and explicit negatives are reviewed.
- 100% mandatory corpus coverage with explicit denominators.
- Precision `1.0`, recall `1.0`, zero false positives, zero false negatives, zero duplicate labels, and zero stale/missing labels.
- Every heuristic signal, positive, hostile negative, unrelated positive, and required parent/child boundary is reviewed.
- Exact manifest/label hashes have human attestation; any input change invalidates it.
- The corpus README/evaluation reports completion by audit-risk partition and review lane, not only one aggregate score.

### Per-pointer migration gate

- Exact payload hash has human approval for the exact target.
- Dry-run, rollback, write, and verify-only readback succeed locally and in production.
- Target active v1 count is `0`; active v2 rows equal the approved set; active v1/v2 overlap is `0`; active quarantined matches are `0`.
- Backup exists and unrelated active-inventory hash/count is unchanged.
- Production writes are serialized under the global lock; no stale packet is reused.
- A controlled pre-migration session is recorded, cleared before the write, and rejected/expired afterward; database migration and stale-session clearance are reported separately.

### Per-batch human local-acceptance gate

- After all fixes and both code-review passes, the exact frozen release-candidate tree is migrated from a recorded clean local database baseline and re-proven through local API/session/chat/share and 430x932 browser flows with mocks disabled.
- The review pack covers every pointer with at least one true positive, one hostile negative, one unrelated positive, and every relevant parent/child boundary, plus Unique Insight Display ordering/rendering and unchanged product identity, prices, totals, and receipt ordering.
- The immutable request binds candidate commit/tree, non-deploy evidence channel, local database identity/schema/baseline hashes, corpus/attestation/evaluation hashes, local migration/readback hashes, tests/build, proof-manifest/review-pack hashes, exact reviewed case IDs, validator version, and known deferrals.
- The proof-manifest validator enforces all batch pointers, required case classes, evidence existence/content hashes, reviewed runtime commit/environment, and review-pack/request consistency.
- The human explicitly approves or rejects the exact request hash. Every response creates a new immutable decision object with verified stable human actor identity and source-message/signature provenance. Silence, arbitrary agent-authored JSON, an earlier general approval, corpus attestation, or local/production payload approval does not satisfy this gate and cannot be auto-resolved.
- The validator returns `human_local_approved` with zero mismatches before any merge or push that can auto-deploy, Railway production/preview deployment, production promotion-payload generation, or production database migration. Read-only production inventory checks remain allowed for state refresh.
- Rejection records an immutable decision plus findings, leaves Railway and production unchanged, preserves and supersedes the prior objects, and returns the batch to correction, clean local remigration, renewed proof, and new proof/request/decision IDs.
- Any change to any request-bound field invalidates approval. A merge commit is acceptable only when its application tree is byte-identical to the approved tree and that mapping is recorded; approval evidence is retrieved from the non-deploy channel and is never inserted into that tree.

### Per-batch runtime/release gate

- No actionable findings remain after the first and follow-up code reviews.
- Targeted tests, full product-insights tests, full Vitest, TypeScript, ESLint, Next build, and applicable DB/concurrency tests pass freshly.
- `0608468` is in ancestry and unique-insight selection/order/rendering has no regression.
- The exact local-acceptance request is explicitly human-approved, its validator still returns `human_local_approved`, and the deployed/merged tree maps byte-for-byte to the approved tree.
- Railway deployment is `SUCCESS`; `/api/version` reports the exact commit; `/api/health`, bounded logs, and metrics are clean.
- Affected live sessions equal `0` before migration.
- Fresh production scan/session/all-chat/share/browser proof passes for every pointer's positive and hostile-negative cases, with product identity, price, totals, ordering, and insight display unchanged except for the intended category correction.
- Documentation records exact code, deploy, DB, packet, corpus, and proof state.
- Each batch evidence README records the planner/reviewer and executioner model IDs used, execution packet IDs, and planner acceptance/rejection verdicts without including prompts that contain secrets.

## Risks and mitigations

| Risk | Mitigation |
| --- | --- |
| Treating audit rank as a confirmed bug or safety verdict | Require reviewed corpora and defined precision/recall denominators before any decision |
| Small heuristic queue hides broad unchanged/source-family work | Enforce complete candidate coverage and fish-style unchanged sampling |
| Generic tooling remains fish-specific at promotion time | T0 owns generic trust primitives; T1 wires them into attestation/local/payload gates and proves a real non-fish promotion/quarantine integration |
| Source aliases recreate the original substring false positive | Source may corroborate/veto only; canonical semantic evidence remains mandatory |
| Parallel tasks converge on stale shared code or production state | Rebase/merge before final attestation and again before release; invalidate changed hashes; repeat affected review/tests; serialize merge/deploy/migration and refresh packets after every write |
| Broad parent steals a proven child | Finish `grapes` before `fruits` and `chocolate_milk` before `chocolate`; make both hostile fixtures |
| Shared global epoch causes cross-task interference | One production writer; real two-client lock test when migration code changes |
| Local success is mistaken for production completion | Record code, Railway, DB, session, API, and browser states separately |
| A stale or different candidate is shown locally and then deployed | Bind the request to candidate tree, local DB/schema/baseline, migration/readback, cases, and proof hashes; invalidate on any change; require byte-identical merge/deploy mapping |
| A main/release/PR push or merge triggers a Railway production or preview deployment before human review | Railway watches `main`; T0 stays on non-`main`, records every trigger, and proves baseline/evidence-ref pushes do not deploy. Release candidates stay off triggering refs and unmerged until the exact local request is approved |
| Approval evidence changes the tree it approves | Store immutable request/decision/proof objects on the T0-proven non-deploy evidence ref; deploy only the frozen application candidate; evidence files are never a byte-identity exception |
| Evidence ref is rewritten, deleted, or unavailable | Verify exact commit/object/content hashes and an append-only parent/ledger chain; fail closed and block deployment on discontinuity or retrieval failure |
| An agent fabricates or rewrites a human decision | Trusted provenance adapter verifies stable human actor plus source message/signature; approvals and rejections create append-only decision IDs; provenance-free JSON fails closed |
| A fixed filename overwrites prior review history | Use immutable ID-addressed request, decision, and proof paths with explicit supersession links |
| Review pack omits a pointer or case class | Versioned proof-manifest schema validates every batch pointer, required class, artifact existence/hash, runtime candidate/environment, and pack/request hash |
| Local review becomes a rubber stamp | Present a live local URL plus a fixed per-pointer positive/hostile-negative/unrelated/parent-child checklist and explicit deferrals under one immutable request hash |
| A rejected review is treated as approval after fixes | Rejection supersedes the request; corrections require clean remigration, renewed proof, a new request hash, and a new explicit decision |
| Unique Insight Display regresses | Verify `0608468` ancestry and its selection/order/rendering contract in every batch |
| Prompt claims a model that the runtime did not select | T0 proves exact dispatch surfaces/model IDs; every planner task preflights actual model/reasoning; disable mixed routing when selection cannot be proven |
| Fast executioner exceeds its bounded context or invents a semantic decision | One objective/allowed-file packet at a time; 5.6 planner validates every return; 5.6 owns all positives/signals/ambiguity and release operations; any semantic error escalates that work type to planner-only |
| Planner brain becomes a self-review bottleneck | Use fresh independent `gpt-5.6-sol` `ultra` reviewer and verifier contexts; send exact findings back as small correction packets |
| Independent reviewer accidentally becomes a second production operator | Reviewer/verifier tasks are credential-free and read-only; the persistent planner is the single Railway/database/session/browser operator |
| Nine batches create unnecessary redeployments | Deploy once per batch only when code changes; otherwise prove the exact compatible deployment already running |
| Production failure leaves partial state | Pointer-scoped transactions, global lock, backups, rollback proof, fail-closed stop, and task remains open |
| Medium-signal terms are mistaken for low risk or permanent deferral | Run T10 after the high-signal migrations; refresh the full audit and require an explicit human risk-acceptance/prioritization decision for all 22 terms |

## Verification for this plan file

Before using this plan as the execution source of truth:

1. Parse every backticked pointer in the batch table and compare it with the 29 `high_signal` rows in `ranked-pointers.jsonl`.
2. Recalculate all batch and global totals directly from the audit JSONL files.
3. Confirm T0 plus every T1-T10 task includes its required gate/contract and a dependency/branch/evidence destination.
4. Confirm every path to Railway deployment, auto-deploy, merge, or production migration is blocked until the exact hash-bound local-acceptance request validates, including human-provenance, rejection, supersession, and all-bound-field invalidation paths.
5. Confirm approval objects live outside the frozen application tree on a proven non-deploy evidence channel, use immutable ID-addressed paths, and cannot self-invalidate or trigger deployment.
6. Run an independent critic review for missing safety, migration, deployment, local-human-acceptance, test, and Unique Insight Display collision gates.
7. Verify `docs/PLAN_INDEX.md` links this artifact and that the `.omx/plans/` handoff points back here instead of duplicating a divergent plan.
8. Verify T1 starts from exact non-`main` closeout C after the full B-E-C verifier passes, T0 never reaches Railway independently, and T10 covers every refreshed medium-signal pointer.

## Task handoff prompt

Use this compact prompt when opening each T1-T9 Codex task:

> Execute Tn from `docs/plans/inside-category-semantic-v2-high-signal-batches-2026-07-13.md` end to end. Preflight that this planner task is running `gpt-5.6-sol` with `ultra` reasoning through the T0-recorded dispatch surface; stop on mismatch. Rehydrate from the canonical plan, decision ledger, immutable packets/returns/reviews, local-acceptance artifacts, and prior batch evidence. For T1, require the independently recorded exact closeout C, rerun the B-E-C verifier, and branch from exact C; for T2-T9, start from the latest production `main` left by the preceding batch. Record the clean base SHA/tree and refresh actual git/Railway/local-DB/production-DB/session state plus `0608468` ancestry. For bounded implementation/preparation, write one-objective execution packets with relevant paths, hashes, invariants, expected outputs, tests, and stop conditions, then dispatch them through the T0-approved **separate calibrated fast-model task/pool**. Validate every structured return and append the verdict to the decision ledger. Use separate fresh read-only `gpt-5.6-sol` ultra tasks for code review, follow-up review, and final evidence verification. After fixes and reviews, freeze the release-candidate tree, rebuild and migrate a clean local database, rerun the real local API/session/chat/share/browser proof, and write immutable ID-addressed proof/request objects to the validated non-deploy evidence ref—not the candidate tree. Stop for an explicit human response to that exact request hash, capture either approval or rejection through the trusted human-provenance adapter, and write a new immutable decision object. Do not push to a Railway-triggering ref, merge, trigger production/preview auto-deploy, generate a production promotion payload, or mutate production until the validator returns `human_local_approved`; read-only state refresh remains allowed. Rejection or any request-bound change requires correction, clean local remigration, renewed proof, and new proof/request/decision IDs without overwriting history. After approval, this persistent planner alone may use production credentials, deploy the exact approved application tree, migrate, create proof sessions, operate the production browser flow, and close the task. Rebase before attestation and release, invalidate/regenerate changed hashes, and never reuse packets or approvals. Keep raw target/session/packet material only in verified ignored roots. Stop only when every term satisfies all acceptance criteria and independent review/verification approves, or when a human corpus, local-acceptance, payload, or production-authority gate is genuinely required.

T10 uses a read-only variant: rerun and hash the complete audit after T1-T9,
reconcile all 51 rankings with prior evidence, present every current medium-signal
term, and stop for one explicit provenance-verified human disposition per term. T10
does not deploy or migrate a pointer unless a new approved plan is created.
