# Local Browser Filtered-Only Unsupported-Code Name Smoke - 2026-06-20

## Purpose

Prove the browser upload flow can display a safe zero-cheaper state for an OCR
receipt whose guarded runtime-name candidate is recognized but not cheaper.

This extends the API-only evidence in
`docs/data/local-filtered-only-unsupported-code-name-smoke-2026-06-20.md`.

## Evidence

- Machine-readable output:
  `docs/data/local-browser-filtered-only-unsupported-code-name-smoke-2026-06-20.json`
- Receipt fixture:
  `receipts/receipt-online-grocery-20260614-03-shufersal-85900812314-page1-redacted.jpg`
- Local base URL: `http://127.0.0.1:3016`
- Local database: `postgresql:///meital_runtime_candidate_e2e_20260619_2008`
- Google Vision OCR execution: enabled for this local smoke
- Runtime candidate flags: enabled explicitly for this smoke

## Result

- status: `passed`
- matched cheaper products: `0`
- unmatched/filtered rows: `2`
- unmatched reasons:
  - `matched_runtime_candidate_not_cheaper`: `1`
  - `missing_code`: `1`
- browser mode: `receipt_upload_filtered_only_zero_cheaper`
- browser final path: `/chat`
- share PNG API generation: passed

## UI Contract

When there are zero customer-facing cheaper products, the chat intro now says:

`טוב, עברתי על הקבלה שהעלאת. לא מצאתי ראיה בטוחה למחיר זול יותר, אז אני לא מציגה חיסכון.`

The summary card uses the zero-cheaper state:

- `סיכום הקבלה · אין ראיה זולה בטוחה`
- `לא מצאתי חיסכון בטוח`
- `{N} שורות נקראו, אבל אף שורה לא הוכיחה מחיר זול יותר.`

The browser smoke stops at this safe `/chat` state. It does not reveal product
cards or claim a share-ready customer-facing savings story when no cheaper
evidence exists.

## Boundaries

This smoke does not:

- write DB truth rows;
- activate aliases;
- enable broad fuzzy matching;
- make runtime candidate matching default-on;
- claim arbitrary Hebrew receipt support;
- promote Railway/live proof.
