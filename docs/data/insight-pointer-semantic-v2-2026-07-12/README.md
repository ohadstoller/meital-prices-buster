# Semantic Pointer v2 Pilot: Frozen Fish

Status: complete in production. The semantic-v2 classifier, frozen
corpus/evaluator, hash-bound quarantine-release gate, target-bound promotion packet,
atomic v1-to-v2 promoter/rollback, session epoch, and live-smoke tooling have passed
their fish-pilot gates. Production now has `0` active `frozen_fish` v1 rows, `106`
active v2 rows, `0` active v1/v2 overlap, and `0` unexpired affected sessions.
Candidate rows match the approved packet, unrelated active inventory is unchanged,
and the bound artifacts remain stable.

The current Railway deployment is
`1e6c9931-0584-45b0-ac86-ca1d721cb015` at commit
`c60163df7299d6d8f97da0f9a8831e9337105306`, a descendant of the Unique Insight
Display work. Backup table
`insights_semantic_v2_backup_20260713t111810791z_5ae64570` contains `1,187` rows;
its hash is retained in the promotion report rather than repeated here. The fresh
production database verification ran in `--verify-only` mode and performed no write.
Fresh six-product API/session/chat/share and 430x932 browser proof also passed.

This completion applies only to `frozen_fish`. No other Inside Category pointer has
been migrated: the remaining `51` pointers are still on v1 and require the
generalized batch plan, their own reviewed evidence, and their own controlled
migration gates.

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

## Historical pre-promotion semantic evidence

The following frozen corpus proof ran against local database
`meital_combined_top10_local_20260629` without writing database rows. Generated audit
artifacts are under `generated/` and remain intentionally ignored. The `importable`
and `blocked by missing promotion gates` counts below describe that earlier
pre-promotion snapshot, not current production.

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
that every non-eligible legacy row is false. All 1,412 corpus cases are now labeled and
covered by the exact human corpus attestation; cases labeled `reject` or `ambiguous`
remain intentionally non-importable. Frozen tuna fillets, concatenated state text, and
abbreviated state text remain outside the approved v2 import set under that reviewed
policy. Any policy change requires a new corpus review and attestation.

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
  empty. The complete regression and committed-code API/browser proof cover its
  presentation, session, chat-step, ordering, and real browser behavior because the
  scan route is behaviorally coupled.

## Historical committed-code and production pre-migration proof

- Branch and `main` both contain reviewed commit
  `d1ce0b1f19c7244e8ef66d7674181baec3951ecc`; it is a direct descendant of Unique
  Insight Display commit `0608468c52f4459c46325e2b65f1c71c900e9650`.
- Railway deployment `b27993d9-3f7f-423a-902a-c9b522fdcf64` succeeded with image
  digest `sha256:448283900c4cba4673769797501f38c9576f55c8d05e72416a21ae7721ee22eb`.
  Public `/api/version` reported the exact commit on `main`; `/api/health` reported
  the production database reachable with schema and seed ready.
- The fresh committed local baseline passed scan, persisted session, all six chat
  pages, and PNG share with file hash
  `sha256:60c79ff8a63eb9ef1a499c1b02b6c40389e4c59b71f72288b71fd04fa4fb1d48`.
  A 430x932 in-app browser replay showed all six products, exactly one fish insight
  and one chocolate insight, and zero console warnings/errors. The four hostile
  products had no fish insight.
- The production legacy-v1 baseline passed the same API/session/share contract and
  is bound to the exact commit, Railway service identity, and file hash
  `sha256:fcf192c2d61d3a23929b7ea3cd6cf8245dea307afb5d99103c1f056e75b2d5f7`.
  It intentionally proves the pre-migration defect: the four hostile products still
  carry the repeated fish insight in production. Its share PNG hash is
  `sha256:f0f6000a455bc5041b2a3e2c664504e051424182b85be2c6568cc2ff6ce54041`.
- At that checkpoint this evidence did not approve or apply the v1-to-v2 data packet;
  the later approved migration therefore captured fresh baselines because scan
  sessions and target inventory are time-bound.

The bullets above preserve the pre-migration checkpoint. They are superseded for
current-state questions by the completed production promotion and readback below.

## Completed production migration and proof

- Railway deployment `1e6c9931-0584-45b0-ac86-ca1d721cb015` remains live at exact
  commit `c60163df7299d6d8f97da0f9a8831e9337105306`.
- Production verify-only readback reports `0` active `frozen_fish` v1 rows, `106`
  active v2 rows, `0` active v1/v2 canonical overlap, and `0` unexpired affected
  sessions.
- Candidate rows match the target-bound packet, unrelated active inventory is
  unchanged, and every bound artifact is stable under the database lock.
- Persisted backup table
  `insights_semantic_v2_backup_20260713t111810791z_5ae64570` contains `1,187` rows.
  The fresh verification command used `--verify-only` and made no write.
- Fresh production scan, persisted session, all chat pages, and PNG share proof
  passed for the controlled six-product set. Only frozen whole tilapia and the
  unrelated chocolate control have insights; frozen chicken, salmon cat food, fish
  seasoning, and three-grain cereal do not have the fish insight.
- A 430x932 browser replay reached the final summary with all six products, exactly
  two insight paragraphs, and zero console warnings/errors.

## Current safety boundary

- The fish production pointer is fully v2: `0` active v1 rows and `106` active v2
  rows. The persisted 1,187-row production backup is retained for rollback evidence.
- The runtime product/price matcher, presentation, pagination, ordering, and chat UI
  remain unchanged by the data promotion. The scan route holds a transaction-bound
  insight epoch through session persistence and fails closed instead of using the
  unversioned sheet fallback.
- Future semantic-v2 activations remain fail-closed and the legacy generated-pointer
  importer remains write-frozen. The dedicated promoter still requires exact corpus,
  approval, packet, session, lock, backup, and readback evidence for every target.
- Copy approval and semantic approval remain separate.
- `frozen_fish` is the only migrated pointer. The other 51 Inside Category pointers
  remain v1 and cannot inherit the fish decision or payload.

## Closed fish gates and remaining rollout prerequisites

1. Completed: `human:ohadstoller` approved the complete `1,412/1,412` corpus at the
   canonical tracked `corpus/human-attestation.json` path, binding the exact cases,
   corpus, hostile-corpus, and case-ID hashes. This is corpus approval only; it does
   not approve a local or production database payload.
2. Completed: the reviewed code is committed, pushed, deployed at an exact Git SHA,
   and verified without changing a Unique Insight Display file.
3. Completed: local target-bound proposal, payload review, dry-run, rollback proof,
   atomic migration, backup/readback, and zero-unrelated-diff gates passed.
4. Completed: fresh local and production scan/session/chat/share plus 430x932 browser
   proof passed for the true fish, chocolate control, and all four hostile products.
5. Completed: the production packet was applied under the session/lock gates and the
   verify-only readback proves `0` v1, `106` v2, `0` overlap, `0` affected sessions,
   stable artifacts, matching candidates, and unchanged unrelated inventory.
6. Remaining rollout work is not a fish gate. T0 must finish the generalized schemas,
   validators, hashing/supersession, human-provenance foundation, model calibration,
   follow-up review, immutable non-`main` baseline push, and non-deploy evidence-ref
   proof before T1 begins. Every later pointer still requires its own human-reviewed
   corpus, controlled migration, deployment, and runtime proof.
