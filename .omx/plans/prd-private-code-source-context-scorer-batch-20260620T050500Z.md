# PRD: Private-Code Source-Context Scorer Batch

## Goal

Improve the private-code evidence path without enabling runtime fuzzy matching or writing product truth.

The batch should let offline reports distinguish between:

- private receipt codes with no chain/store context, which must stay blocked;
- private receipt codes with explicit matching chain/store context, which may become review-only name candidates;
- private-vs-private code conflicts in matching context, which must stay blocked.

## Scope

- Model optional receipt source context in the imported-catalog fuzzy report.
- Preserve source context in report output so follow-up coverage reports can explain why private-code rows remain blocked.
- Improve the offline scorer so a private receipt code does not conflict with a global catalog barcode when chain/store context matches.
- Rerun fresh offline fuzzy and private-code coverage evidence.
- Decide whether controlled import/evaluator can run from the rerun.

## Non-Goals

- No DB writes.
- No canonical/source truth import.
- No alias activation.
- No runtime fuzzy matching.
- No runtime candidate matching enablement.
- No OCR/browser release-gate rerun unless strict candidates appear.
- No visual/manual inference of store context from receipt images as production evidence.

## Acceptance

- Targeted scorer and report tests prove private-code context behavior.
- Fresh reports keep every capability flag false.
- Controlled import/evaluator runs only if the fresh private-code report produces strict, source-backed candidates.
- `docs/STATUS.md` and data evidence document the actual gate result.
