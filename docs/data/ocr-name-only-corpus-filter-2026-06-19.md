# OCR Name-Only Corpus Filter - 2026-06-19

## Outcome

The local OCR corpus harness now preserves sanitized no-code parsed rows when
`--include-parsed-rows` is used, instead of silently dropping them from
diagnostics. This is diagnostic-only evidence; all corpus proof flags remain
false.

The opt-in OCR name-only parser was also tightened so low-signal OCR fragments
do not feed runtime matching:

- name-only rows remain disabled by default;
- name-only rows still require `OCR_NAME_ONLY_RUNTIME_FEED_ENABLED=true`,
  `RUNTIME_CANDIDATE_MATCHING_ENABLED=true`, and
  `RUNTIME_CANDIDATE_GUARDRAIL_ACCEPTED=true`;
- payment/header/service/unit-fragment rows are rejected;
- rows need a minimum line total and at least two Hebrew product-signal tokens.

## Evidence

- Filtered local corpus coverage:
  [`ocr-name-only-runtime-feed-corpus-coverage-after-filter-2026-06-19.json`](./ocr-name-only-runtime-feed-corpus-coverage-after-filter-2026-06-19.json)

The filtered run used the ignored local receipt fixture folder against the local
mock-off API with Google Vision enabled:

- images uploaded: `23`
- scans with accepted code/name OCR intake: `12`
- scans with no accepted OCR product lines: `11`
- matched cheaper products: `3`
- unmatched rows: `39`
- parsed rows with code: `39`
- parsed rows without code: `3`
- matched rows without code: `0`
- unmatched rows without code: `3`

The three remaining no-code rows are product-looking Hebrew rows for
`שניצל דק טרי פרימיום קג`, but they remain unmatched with `missing_code`.
Therefore this slice improves parser safety and observability, but it does not
yet prove runtime-name matching from a photo upload.

## Boundaries

- No DB writes.
- No alias activation.
- No fuzzy matching activation.
- No canonical/source/store-price promotion.
- No broad arbitrary-receipt support claim.
- Corpus output is sanitized: no raw OCR text, receipt paths, receipt filenames,
  or secrets.

## Next Gate

The next useful backend/OCR slice is one of:

1. source coverage for the three remaining no-code `שניצל דק טרי פרימיום קג`
   rows, if official catalog evidence can safely identify them; or
2. more labeled OCR fixtures/ground truth so no-code row extraction can be
   benchmarked before enabling it outside controlled local tests.

Runtime-name photo matching remains unproven until at least one OCR fixture
emits a no-code/low-code row that the source-backed runtime scorer matches with
0 false positives and smoke evidence.

## Source Coverage Follow-Up

The first read-only source-coverage probe is documented in
[`ocr-name-only-source-coverage-probe-2026-06-19.md`](./ocr-name-only-source-coverage-probe-2026-06-19.md)
and
[`ocr-name-only-source-coverage-probe-2026-06-19.json`](./ocr-name-only-source-coverage-probe-2026-06-19.json).
It keeps the three no-code schnitzel rows blocked: staging has plausible
fresh/by-weight schnitzel rows, but no barcode-compatible imported source truth
or deterministic cross-chain identity evidence.
