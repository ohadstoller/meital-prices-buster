# Runtime Contained-Package Name Candidate Evidence — 2026-06-21

## Scope

This slice adds a narrow, guarded runtime-candidate path for no-code OCR rows
where the receipt name is a prefix-contained product/package name and the
catalog candidate only adds trailing source detail such as a brand.

The concrete proved row is:

- receipt OCR row: `שעועית לבנה 1ק'ג`
- source-backed catalog row: `שעועית לבנה 1 ק"ג סוגת`
- match evidence kind: `runtime_candidate`

This is not broad fuzzy matching. It does not activate aliases, write DB truth,
import new catalog rows, or claim arbitrary Hebrew receipt support.

## Guardrails

The contained-package runtime profile is available only when all of these hold:

- no existing blocker is present;
- the receipt row has no usable source code;
- the receipt token sequence is a prefix of the catalog token sequence;
- token containment is exact;
- token Jaccard is at least `0.65`;
- package evidence agrees exactly;
- the score is at least `0.5`;
- ambiguity gates still run through the normal runtime selector.

The offline report mirrors this as a review-only diagnostic promotion with the
blocker `source_independent_contained_package_review_only`. Capability flags
remain false in the offline evidence.

## Evidence

- Offline fuzzy imported-catalog evidence:
  [`offline-fuzzy-imported-catalog-contained-package-2026-06-21.json`](./offline-fuzzy-imported-catalog-contained-package-2026-06-21.json)
  reports `2` review candidates, `9` weak candidates, and `9,740` blocked
  pairs. All write/alias/runtime/fuzzy/live capability flags remain false.
- Unsupported-code/name evaluator evidence:
  [`unsupported-code-name-candidate-evaluator-contained-package-2026-06-21.json`](./unsupported-code-name-candidate-evaluator-contained-package-2026-06-21.json)
  reports `guardrail_passed`, `3` true-positive matches, `8` true-negative
  blocks, `0` false positives, and `0` wrong-canonical matches.
- Private/source-independent evaluator evidence:
  [`private-code-source-independent-evaluator-contained-package-2026-06-21.json`](./private-code-source-independent-evaluator-contained-package-2026-06-21.json)
  keeps runtime enablement blocked until smoke evidence while preserving `0`
  false positives and `0` wrong-canonical matches.
- Local OCR/API/browser smoke:
  [`local-contained-package-browser-smoke-2026-06-21.json`](./local-contained-package-browser-smoke-2026-06-21.json)
  passes against the local full-catalog DB path with mocks off, Google Vision
  OCR execution, guarded runtime-candidate flags enabled, and share generation.
  The smoke finds `1` product and leaves `1` row unmatched for the targeted
  receipt image. The matched product is the guarded runtime candidate above.

## Current Gate

This is a useful step toward majority receipt coverage because it proves a
no-code OCR row can be located from official catalog/source evidence without a
barcode. It still does not finish the MVP corpus-majority goal.

The aligned after-deposit-filter corpus remains at `41` accepted parsed product
rows, `9` rows counted as located before this targeted smoke, and `16`
additional located rows needed for the diagnostic `60%` majority target. A
fresh full-corpus coverage rerun is still required before claiming the corpus
match-rate moved.

Remaining blocked:

- broad/default fuzzy matching;
- alias activation from this evidence;
- DB writes/imports from this evidence;
- arbitrary Hebrew receipt support;
- full local example-corpus majority claim;
- Railway/live promotion for this specific slice.
