# PRD — OCR Store Context / Private-Code Matching Slice

## Purpose

Improve the fail-closed evidence path for receipt rows that have no global barcode, especially private-code and no-code rows, by extracting and propagating real chain/store context from sanitized receipt metadata. The goal is better offline coverage and clearer blockers, not runtime matching enablement.

## Scope

### In Scope

- Extend the receipt source-context overlay to accept sanitized store context from fixture manifests and compatible future OCR/header metadata when present.
- Keep manifest/header context categorized as receipt source context only, not product identity evidence.
- Rerun the source-context overlay, imported-catalog offline fuzzy report, and private-code runtime-candidate coverage report against the current corpus.
- Fix row-level private-code blocker semantics so missing store context is reported distinctly from missing chain context.
- Add focused tests for:
  - manifest/header store context propagation,
  - privacy-preserving report output,
  - read-only capability flags,
  - missing-store-context blocker semantics.
- Update docs/status/evidence when the gate reality changes.

### Conditional Scope

- Controlled import/evaluator may run only if the refreshed report produces strict candidates that are:
  - source-backed,
  - store-context backed,
  - unambiguous,
  - evaluator-ready,
  - and do not require runtime fuzzy matching.
- Local OCR/browser smoke may run only after safe coverage activates through that controlled gate.

### Out of Scope

- Runtime fuzzy matching.
- Permanent alias activation unless a separate clean evaluator proof exists.
- Manual receipt-code entry as production truth.
- New canonical/source/store-price DB writes unless strict candidates appear and the plan gate explicitly allows it.
- OCR provider changes.
- Broad arbitrary Hebrew receipt support claims.
- Frontend UI changes.
- Railway deploy/auth changes.

## Required Behavior

- All new/updated reports must keep capability flags false for DB writes, runtime matching, fuzzy matching, alias activation, and live proof.
- Store context can narrow offline candidate evidence; it cannot create customer-facing matches by itself.
- If the current corpus/manifest still lacks usable store context or strict candidates, reports must say so directly and keep import/evaluator/browser-smoke gates blocked.
- Row-level private-code decisions must identify missing store context when chain context exists but store context does not.
- Sanitized output must not leak local receipt filenames or raw receipt text.

## Acceptance Criteria

- PRD and test spec exist for the strict batch.
- Targeted report CLI tests pass.
- Refreshed evidence artifacts are generated under `docs/data/`.
- `docs/STATUS.md` reflects the current gate result if it changes.
- No unrelated dirty files are staged or reverted.
- Commit follows the Lore protocol and is pushed if verification passes.

## Handoff to Ralph

Implement the scoped read-only reporting changes first. Then rerun the overlay -> offline fuzzy -> private-code reports. Continue to import/evaluator/browser smoke only if strict candidates appear; otherwise document that the gate remains blocked.

## Follow-up Decision - 2026-06-20

The private-code store-context decision produced `0` selected-store contexts and
`0` evaluator-ready private-code rows. The follow-up proof-store widening
decision keeps private-code runtime matching blocked for the current corpus
because the active demo receipt fixture is marked as `Hazi Hinam`, so its
private/non-global receipt codes are not Shufersal or Rami Levy source codes.

Next implementation should choose one safe path:

- supported Shufersal/Rami Levy selected-store receipt context;
- explicit supported-chain proof-store widening with official source rows,
  import/evaluator proof, and smoke evidence;
- separate chain onboarding for the real receipt source chain; or
- guarded name/package matching for unsupported-chain receipts with private
  codes ignored.

## Follow-up Implementation - 2026-06-20

Runtime exact source-code matching now enforces that follow-up decision:

- global EAN-13 / UPC-A codes remain globally matchable;
- `chain_private` codes exact-match only when the receipt chain is supported and
  matches the catalog row chain;
- unsupported-chain private codes are ignored as exact source truth and can
  proceed only through the guarded runtime name/package candidate path when its
  explicit flags are enabled.

This implementation did not write DB rows, activate aliases, enable broad
fuzzy matching, or promote live proof.

## Follow-up Unsupported-Code Name Candidate Prep - 2026-06-20

The unsupported/private-code path now has a separate read-only evaluator-prep
artifact:

- unsupported/private receipt codes are still ignored as source truth;
- valid global-code rows are excluded from name fallback;
- OCR name/package text can surface review-only candidates for later evaluator
  guardrails.

The current sanitized-header run found `1` review-only name/package candidate:
`גל כביסה פרסיל 2.5 ליטר` from receipt code `3834413`, pointing at catalog
candidate barcode `7290016509786`. It remains blocked with `0` evaluator-ready
rows. The next implementation lane is positive/near-miss/ambiguity guardrail
coverage for this candidate class before any runtime candidate path can move.

## Follow-up Unsupported-Code Name Candidate Evaluator - 2026-06-20

The unsupported/private-code name-candidate path now has read-only guardrail
coverage:

- `docs/data/unsupported-code-name-candidate-evaluator-sanitized-header-hints-2026-06-20.json`
  evaluates the single Persil candidate with `6` cases;
- no-code and chain-private-code positives select the intended candidate;
- three adjacent near-miss variants and one valid-global-code fallback case
  block correctly;
- guardrail counts are `0` false positives, `0` wrong-canonical matches, and
  `0` false negatives.

This does not enable runtime candidate matching by itself. The follow-up local
filtered-only API smoke in
`docs/data/local-filtered-only-unsupported-code-name-smoke-2026-06-20.json`
proves the Persil candidate can be recognized and still withheld as
`matched_runtime_candidate_not_cheaper` when it is not strictly cheaper. That
smoke does not write DB rows, activate aliases, make runtime candidates
default-on, prove a browser zero-cheaper UI, or promote Railway/live proof.

The follow-up browser smoke in
`docs/data/local-browser-filtered-only-unsupported-code-name-smoke-2026-06-20.json`
now proves the local upload UI can stop safely at `/chat` with a zero-cheaper
state for the same fixture. It still does not promote runtime candidates to
default-on behavior, activate aliases, enable broad fuzzy matching, or claim
Railway/live proof.

## Follow-up Sanitized OCR Header Hints - 2026-06-20

The API/corpus path now emits only fixed sanitized OCR header hints for
supported chains, such as `rami_levy chain_only` or `shufersal chain_only`, and
the overlay consumes those hints as receipt source context only. The refreshed
local corpus produced `10` OCR-header-derived chain-only contexts and `0`
selected-store contexts. Private/no-code rows therefore still have no
store-level evidence, and the refreshed reports keep controlled import,
runtime candidate enablement, alias activation, broad fuzzy matching, and
live-proof promotion blocked.

## Follow-up Next Required Data Reporting - 2026-06-20

The private-code coverage report now emits explicit `next_required_data` at the
row and report levels. The current evidence has `22` private/non-global receipt
rows, `22` same-corpus offline fuzzy rows, `22` rows with chain context, and
`0` rows with selected-store context.

The primary unlock is therefore `selected_store_receipt_context`, with the safe
next action `collect_selected_store_receipt_or_manifest_context`. This artifact
does not permit DB writes, alias activation, runtime matching, fuzzy matching,
manual private-code truth entry, or broad Hebrew receipt support.

Selected-store context outranks evaluator-packet prep for private codes. If an
upstream private-code candidate looks reviewable but lacks selected-store
context, the next required input remains selected-store receipt context, not
alias/evaluator promotion work.

## Follow-up Selected-Store Context Collection - 2026-06-20

The receipt manifest now has a read-only selected-store context collection
report. Current evidence has `18` manifest entries, `14` supported Shufersal or
Rami Levy entries, `0` selected-store-ready entries, and `14` supported entries
missing selected-store context.

The safe unlock remains sanitized receipt source context only: matching
`external_store_id` plus `store_ref`, or sanitized header text containing a
selected-store ID or selected-store address phrase. The report does not write
the manifest, write DB rows, use private receipt codes as product truth,
activate aliases, enable runtime/fuzzy matching, or promote live proof.

## Follow-up Selected-Store Context Intake Validator - 2026-06-20

The next safe branch adds a read-only intake validator for future selected-store
context candidate inputs. It consumes the selected-store context collection
report and an optional candidate-input file, then validates whether each
candidate entry proves only receipt source context.

Accepted candidate evidence is intentionally narrow:

- Matching `external_store_id` plus `store_ref` for the selected proof store.
- `sanitized_header_text` containing selected-store ID/address evidence; raw
  text is validated but not echoed in the output.

The validator rejects unsupported fields that could smuggle product truth, such
as filenames, source URLs, source codes, product names, or manual identity notes.
If a candidate provides both explicit manifest store fields and sanitized header
text, both evidence forms must independently point to the same selected proof
store. Candidate-input paths and unrequested candidate refs are redacted in
output.
It does not write the receipt manifest, write DB rows, activate aliases, enable
runtime/fuzzy matching, use private receipt codes as product truth, or promote
live proof.

## Follow-up Manifest Patch Preview - 2026-06-20

The selected-store context path now includes a read-only manifest patch preview
stage. It consumes a selected-store context intake report and emits only the
sanitized manifest update operations that would be reviewed later:

- explicit store context previews `external_store_id` and `store_ref` updates;
- sanitized header context previews a placeholder requiring the reviewed
  redacted value from the candidate-input file;
- invalid or partial intake reports remain blocked;
- the preview boundary revalidates valid-row counts, explicit-store field
  completeness, selected-store target agreement, and sanitized-header placeholder
  shape.

This stage does not write the receipt manifest, write DB rows, activate aliases,
enable runtime/fuzzy matching, use receipt codes as product truth, or promote
live proof.

## Follow-up Candidate-Input Template - 2026-06-20

The selected-store context path now includes a read-only candidate-input
template report. It consumes the intake report's missing rows and emits
copy-safe candidate shapes:

- explicit selected-store context with `entry_ref`, `external_store_id`, and
  `store_ref`;
- sanitized-header context with `entry_ref` and a redacted placeholder.

The template does not create actual candidate inputs, edit the receipt manifest,
write DB rows, activate aliases, enable runtime/fuzzy matching, use receipt
codes as product truth, or promote live proof.

## Follow-up Receipt Corpus Match-Rate Gate - 2026-06-20

The receipt corpus now has a diagnostic match-rate gate so the MVP can answer
whether the local example receipts match the majority of parsed products, not
only whether they produce cheaper findings.

The gate consumes the sanitized OCR corpus report and counts both
customer-facing cheaper rows and matched-but-not-cheaper rows as located
products. It keeps all capability flags false and does not enable runtime
candidate matching, broad fuzzy matching, alias activation, DB writes, receipt
rows as product truth, arbitrary Hebrew receipt support, or live proof.

Current baseline: `42` accepted parsed product rows, `9` rows counted as
located/matched, `4` customer-facing cheaper rows, `5` matched-but-not-cheaper
rows, and `33` truly unmatched rows. The current `21.43%` match rate is below
the diagnostic `60%` MVP majority target.

## Follow-up MVP Coverage Action Aggregation - 2026-06-21

The match-rate gate now feeds a read-only action aggregation so the next work is
ranked by rows it can safely unlock. The aggregation combines:

- the receipt-corpus match-rate gate;
- the source-coverage report;
- the offline fuzzy/name candidate report;
- the unsupported/private-name candidate report.

Current result: the corpus still needs `17` additional located rows to reach the
diagnostic `60%` majority target. Strict exact-code source coverage currently
has `0` import candidates. Current-corpus name-candidate scoring now refreshes
against all `42` parsed rows using conservative prefilters: `259,725` pairs
considered, `249,630` prefiltered, and `10,095` scored. Same-chain catalog
context is required for both private-code and missing-code rows with OCR/header
chain context. The unsupported-code/name evaluator now passes `6` guardrail
cases for the single Persil review-only candidate with `0` false positives and
`0` wrong-canonical matches. The next safe product work is local OCR/API/browser
smoke with runtime candidate flags for that single candidate; broad fuzzy
matching remains disabled.

This aggregation remains diagnostic only. It does not write DB rows, activate
aliases, enable runtime candidate matching, enable broad fuzzy matching, promote
live proof, or claim arbitrary Hebrew receipt support.

## Follow-up Local Current-Corpus Browser Smokes - 2026-06-21

The current-corpus local browser release checks now produce sanitized row-level
scan evidence:

- the main demo receipt passes with `3` customer-facing cheaper findings and
  `4` matched-but-not-cheaper rows, so that receipt has `7` safely located rows
  while only cheaper rows become product cards;
- the targeted Persil private-code/name candidate passes the zero-cheaper
  browser path with `matched_runtime_candidate_not_cheaper=1` and
  `missing_code=1`, proving the guarded runtime-candidate path can recognize
  that row and still withhold it from customer-facing findings when it is not
  cheaper.

This does not move the full corpus majority gate. Runtime candidates remain
explicit-flag only, broad fuzzy matching remains disabled, and the next product
work is still improving guarded private-code/no-code scorer coverage or exact
source coverage until additional corpus rows can be safely located.
