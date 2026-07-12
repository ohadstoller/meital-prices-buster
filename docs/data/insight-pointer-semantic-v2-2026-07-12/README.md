# Semantic Pointer v2 Pilot: Frozen Fish

Status: Phase-0 local containment is implemented and verified against the local
operating database. The semantic-v2 classifier, frozen corpus/evaluator,
hash-bound quarantine-release gate, target-bound promotion-packet builder, atomic
v1-to-v2 promoter/rollback, session epoch, and live-smoke tooling are implemented
locally. They have not promoted any v2 row: the exact 1,412-case corpus is still
agent-reviewed only, human attestation is absent, and `promotionReady=false`.

Production was inspected read-only during this work: `frozen_fish` still had the
1,186 active v1 rows, zero active v2 rows, and the four known false-positive rows
active. No production deploy or database write has been performed from this branch.
The fish pilot must complete its local and production gates before this matcher is
applied to another Inside Category pointer.

## Incident and root cause

The reported product is canonical product `25989`,
`פריכיות טעימות 3 דגנים 135`. A truncated source alias contained `דג`, so the
legacy frozen-fish pointer treated the letters inside or beside the cereal term as
positive fish evidence. That source-family result was then promoted to the canonical
product, and approved category copy became an active exact-canonical insight row.

Three missing boundaries made that possible:

1. Legacy discovery was lexical and broad; it did not require an exact fish token and
   a frozen-state fact on the canonical product name.
2. Canonical truth, original source aliases, and derived normalized text were not
   independently classified with source-conflict dominance.
3. Copy approval could reach the legacy import packet without a per-pointer,
   per-canonical semantic decision or quarantine gate.

The existing exact-canonical runtime matcher did not create this mismatch. It showed
the already-wrong canonical insight exactly as stored.

## Implemented pilot contract

Only `frozen_fish` uses semantic v2 in this pilot. The other pointers remain on the
legacy path until they receive their own reviewed specs and corpora.

- Fish identity and frozen state must match exact tokens, exact phrases, or explicit
  variants in the canonical name. `דג` does not match `דגנים`.
- Reviewed exact species variants include salmon spellings, sea bass, silver salmon,
  sole, and trout. Concatenated state words and the ambiguous `קפ` abbreviation stay
  review-only instead of opening a generic prefix or substring rule.
- Canonical evidence is authoritative. A source alias may corroborate or veto, but it
  cannot rescue a canonical name that lacks fish identity or frozen state.
- Every original source alias for the canonical product is evaluated independently.
  Derived normalized names are trace-only.
- Source chain ID, source product ID, source item code, source family, raw name, and
  normalized trace are bound into deterministic SHA-256 evidence.
- Explicit negative clauses cover cereal/grain, poultry, pet food, sauce/soup,
  prepared fish, tuna/canned fish, fresh/smoked/preserved/chilled fish, and
  flavor-only products.
- The durable quarantine identity is the exact pair
  `(pointerId, canonicalProductId)`. Review due dates never auto-release a pair.
- Generated semantic rows use the `generated:v2:exact_product:` namespace. The
  legacy bulk importer remains v1-only and write-frozen; v2 activation is available
  only through the separate pointer-scoped promoter after a human-attested corpus,
  current database/session snapshot, target-bound proposal, and exact payload
  approval produce a valid packet.
- Different pointers claiming the same canonical product are blocked instead of
  using first-wins selection.

The committed quarantine manifest is
[`quarantine-manifest.json`](./quarantine-manifest.json). Regenerated JSON/JSONL audit
artifacts belong under `generated/` and are intentionally ignored.

## Read-only semantic evidence

The final proof ran against local database
`meital_combined_top10_local_20260629` without writing database rows. Generated audit
artifacts are under `generated/` and remain intentionally ignored.

| Measure | Result |
| --- | ---: |
| Catalog evidence rows | 131,110 |
| Frozen-fish semantic decisions | 1,412 |
| Eligible canonical products | 106 |
| Review-required canonical products | 572 |
| Blocked canonical products | 734 |
| V2 rows importable | 0 |
| V2 rows blocked by missing promotion gates | 106 |

The 106 eligible names contained none of the audited hostile terms for cereal,
prepared/ground/processed fish, roe, pet food, sauce, tuna, fresh/smoked/chilled fish,
salted fish, or flavor-only products. Catalog review also caught and blocked a salted,
ready-to-eat trout row before this final count.

Canonical `25989` is now classified as:

- aggregate: `blocked`;
- canonical result: `contradiction`;
- negative clause: `cereal_or_grain`;
- source aggregate: `conflict`;
- exact-pair quarantine: active;
- source chains represented: `3`, `40`, `53`, `59`, and `77`.

The July 9 legacy packet contains 1,186 `frozen_fish` rows, while this v2 proof marks
only 106 current catalog canonicals eligible. This is a precision warning, not a claim
that every non-eligible legacy row is false; the review-required set still needs human
labels before promotion. Frozen tuna fillets, concatenated state text, and abbreviated
state text deliberately remain non-importable pending that policy/corpus review.

The hardened legacy importer verification over all 22,169 current rows accepted
22,165, blocked the four exact quarantined pairs, and reported 22,165 matching active
rows with zero missing, stale, mismatched, overlapping, or active-quarantined rows.
It performed zero writes. A matching release record cannot reactivate a v1 row;
release is operational only in the scoped v2 proposal/promotion path after the
canonical-name, source-set, classifier/spec, and hostile-corpus hashes are recomputed
and match an explicit human release record. Generated-pointer `--write` remains
explicitly frozen.

## Phase-0 local containment

The dedicated local-only containment command targeted exactly these active legacy
rows and no others:

- `frozen_fish:10113` — frozen chicken;
- `frozen_fish:11389` — fish seasoning;
- `frozen_fish:20175` — salmon cat food;
- `frozen_fish:25989` — three-grain cereal cakes.

The dry run found insight IDs `4106`, `5816`, `7705`, and `18250`. It bound that set to
target hash
`sha256:a96dc9678c236849d669818d2781459aafc54dc9453c55a711aeb0589a3674ee`
and the 22,500-row unrelated inventory to
`sha256:0c9ca85d10853c5b76fd93fabe0d5a3d7fbc1ae86d6bc724d1751a15b15bfd60`.

Rollback proof deactivated all four rows inside a serializable transaction, verified
zero active quarantined pairs, restored the original target and unrelated-inventory
hashes, and confirmed that the temporary backup did not persist. The subsequent local
write created backup table
`insights_semantic_q_backup_20260712t165225224z_72e3636f2f1c`, deactivated exactly
the same four IDs, and stamped operation ID
`8f626ba1-886f-48fc-bfe9-31e024d07171`. Post-commit readback proved:

- all four backup rows remain active in the backup snapshot;
- all four operating rows are inactive and carry the containment operation ID;
- active quarantined pair count is zero;
- the unrelated-inventory hash is unchanged;
- a subsequent `--verify-only` run passes.

## Phase-0 local end-to-end evidence

The controlled six-barcode receipt is explicit demo evidence, not OCR or live-price
proof. Before containment, frozen fish, frozen chicken, salmon cat food, fish seasoning,
and three-grain cereal cakes all received the same fish insight. The existing
unique-insight display behavior still showed that repeated copy only once while
preserving all five product cards.

After containment, the identical receipt produced six matched barcode products with
the same names, paid prices, fair prices, and ordering:

| Product | Result after containment |
| --- | --- |
| Frozen whole tilapia | Fish insight retained |
| Chocolate | Independent chocolate insight retained |
| Frozen chicken | Product retained; fish insight absent |
| Salmon cat food | Product retained; fish insight absent |
| Fish seasoning | Product retained; fish insight absent |
| Three-grain cereal cakes | Product retained; fish insight absent |

The persisted scan session and all six `/api/chat-step` pages matched that state.
`/api/share` returned a PNG, and `/api/health` reported the local database reachable
with schema and seed ready. The mobile browser flow at 430x932 reached the final receipt
summary with all six products, exactly two insight paragraphs (fish and chocolate), and
zero browser warnings or errors.

## Verification state

- The initial review and first independent follow-up findings were fixed, including
  canonical overlap, exhaustive row ownership, rollback session exposure, and the
  in-flight scan/promotion race.
- The real two-connection PostgreSQL epoch regression passes: an older scan commits
  before promotion opens its serializable snapshot, and a newer scan remains blocked
  until post-commit verification releases the session lock.
- Scan insight reads are now DB-epoch-only and fail closed to no editorial insight on
  an empty/erroring DB read; the public sheet is not consulted inside `/api/scan`.
- Both final independent reviews returned `CLEAR` with no actionable P0-P3
  findings. The architecture pass additionally checked 20 provenance/ownership
  variants, malformed-row rollback behavior, adjacent pointer IDs, exhaustive
  active-row quarantine inventory, v2-only stale sessions, and smoke ordering.
- The complete Vitest regression passed: `231` files and `1,556` tests passed, with
  one database integration test skipped by the default environment. That real
  two-client PostgreSQL integration then passed separately (`1/1`) against the
  local operating database. TypeScript, ESLint, the production Next.js build, and
  `git diff --check` passed. ESLint reported only the pre-existing generated
  `public/mockServiceWorker.js` warning; several existing React tests emitted
  non-failing `act(...)` warnings.
- The phase-0 API and 430x932 browser proof above is not a substitute for post-v2
  migration proof.
- The changed-file intersection with unique-insight display commit `0608468` is
  empty. The final regression still must cover its presentation, session, chat-step,
  ordering, and real browser behavior because the scan route is behaviorally coupled.

## Current safety boundary

- Exactly four legacy insight rows were deactivated in the explicitly named local
  operating database. Their verified backup is retained in that same local database.
- Production database state was queried read-only but not changed. No code from this
  branch has been deployed.
- The runtime product/price matcher, presentation, pagination, ordering, and chat UI
  are unchanged. The local scan route now holds a transaction-bound insight epoch
  through session persistence and fails closed instead of using the unversioned sheet
  fallback.
- Semantic v2 activation remains fail-closed and the legacy generated-pointer
  importer remains write-frozen. The dedicated promoter cannot run without the exact
  human corpus attestation and a separately reviewed target-bound payload approval.
- Copy approval and semantic approval remain separate.
- Presence-only promotion strings are insufficient: current inventory,
  hostile-corpus, conflict-index, quarantine, and packet evidence must be validated by
  the future scoped importer before v2 can write.

## Remaining gates before local or production promotion

1. A human must review and attest all `1,412/1,412` cases at the canonical tracked
   `corpus/human-attestation.json` path, binding the exact cases, corpus, hostile
   corpus, and case-ID hashes. Agent review cannot satisfy this gate.
2. Commit and push the reviewed code. The two independent reviews and full
   regression/type/lint/build verification are complete, and the changed-file
   intersection with the Unique Insight Display commit is empty.
3. Against the local operating DB, prepare a zero-live-session target-bound proposal,
   review its exact payload hash, finalize the packet, run dry-run and rollback proof,
   apply the atomic write, and verify its backup/readback and zero unrelated diff.
4. Capture fresh local scan/session/chat-step/share and 430x932 browser evidence for
   the true fish, chocolate control, and all hostile products. Identity, prices,
   totals, ordering, and unique-insight display must remain unchanged; only the
   intended fish insight removals may differ.
5. Deploy the dual-namespace code, verify the exact production commit, capture the
   legacy production baseline, wait for affected sessions to expire, then prepare and
   separately approve the production-bound payload. Apply and verify production only
   after every current hash and session gate still matches.
6. Run fresh public API/session/share/browser proof and report new-scan migration
   separately from stale-session exposure. Only after the affected session count is
   zero is the fish pilot complete; only then may another Inside Category term enter
   the same one-pointer-at-a-time process.
