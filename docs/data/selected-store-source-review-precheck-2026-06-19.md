# Selected-Store Source-Review Precheck

Date: 2026-06-19

Input decision rows: [`selected-store-source-review-decision-inputs-2026-06-19.json`](./selected-store-source-review-decision-inputs-2026-06-19.json)

Machine-readable report: [`selected-store-source-review-precheck-2026-06-19.json`](./selected-store-source-review-precheck-2026-06-19.json)

## Result

This is a technical precheck only. It does not record human/source-review decisions and does not approve any import.

Counts:

- total candidates: `14`
- pending decision rows: `14`
- human may consider A with evidence: `8`
- keep pending / need human or external evidence: `6`
- likely reject: `0`
- approved decision rows: `0`
- import-eligible rows now: `0`

## Precheck Buckets

`human_may_consider_a_with_evidence`:

- `7290019014706` - נוזל רצפות פרש וויט / פרש ווייט
- `7290019014782` - מרסס אקונומיקה
- `7290019274315` - קוקהנומיקה לבנדר
- `7290111342738` - לילי לח קידס 4
- `7290119371617` - יטבתה פרו קפה 350 מ"ל
- `7622202262593` - שוקולד חלב + אגוזים / מילקה עם...
- `7622202265648` - מילקה שוקולד לבן 90 גרם
- `7622202268298` - מילקה שוקולד חלב 90 גרם

`keep_pending_need_human_or_external_evidence`:

- `7290000197463` - האגיס פרידום דריי 4+
- `7290000197548` - האגיס פרידום דריי מידה 5
- `7290000197678` - האגיס פרידום דריי מידה 6
- `7290104504228` - דובונים 5*20 / חטיף תפוחי אדמה
- `7290111346538` - האגיס פרידום דריי 5+ 28 יחידות
- `7290112006011` - פיניש קפסולות / מדיח

## Safety

The precheck report keeps every row pending with `selected_review_option: null` and `may_import_now: false`.

No canonical products, source products, aliases, store prices, price refreshes, fuzzy matching, evaluator promotion, OCR proof, Railway state, or live proof are changed.

## Next Gate

A human/source reviewer still has to select an explicit review option in a future machine-readable decision artifact. Only approved rows can move to a later controlled import/evaluator slice.
