# PRD: Private-Code Runtime Candidate Coverage

## Problem

The broader corpus source inspection found `19` private/non-global receipt-code candidates. These cannot be imported as catalog truth, but they are the next place where runtime name/package scoring might eventually improve OCR coverage. The project needs a first-class report that joins those rows to the offline fuzzy imported-catalog candidate evidence and keeps all capability gates closed.

## Scope

- Add a read-only CLI report that filters `blocked_private_or_non_global_code` rows from `receipt-corpus-broader-source-evidence`.
- Join each receipt row to the offline fuzzy imported-catalog report by `receipt_id:row_id:code`.
- Summarize missing offline rows, blocked candidates, review-only candidates, private-code hard gates, ambiguous ties, and token-overlap blockers.
- Preserve `receipt_line_total`, `receipt_quantity`, and `receipt_unit_price`.
- Emit capability flags that explicitly keep DB writes, alias activation, runtime candidate matching, fuzzy matching, and live-proof promotion false.
- Document the resulting evidence and next task.

## Out Of Scope

- No DB imports or writes.
- No active alias promotion.
- No runtime flag enablement.
- No fuzzy matching activation.
- No canonical/source/store-price truth expansion.
- No OCR/parser behavior changes.
- No live smoke rerun.

## Acceptance

- CLI exits successfully on current evidence and emits parseable JSON.
- Tests prove blocked private-code candidates remain non-runtime and non-writable.
- Tests prove review-only private-code candidates still require a later evaluator gate.
- Tests prove writable/runtime-capable upstream reports are rejected.
- `docs/STATUS.md` names the next active lane accurately.
