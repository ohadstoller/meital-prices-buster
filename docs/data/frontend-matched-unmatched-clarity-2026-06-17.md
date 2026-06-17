# Frontend Matched/Unmatched Clarity - 2026-06-17

## Scope

Small frontend copy hardening for the deployed controlled OCR path where many OCR rows are intentionally unmatched.

## Decision

Keep the current chat flow, but make the intro summary card explicit when financial totals are computed from matched rows only.

Before this slice, the intro message already said how many receipt rows were matched, but the summary card still used broad copy such as `קבלה זו` and `שילמת בפועל`. That could make a user think unmatched OCR rows were included in the price comparison.

## Implemented Copy Boundary

When unmatched rows exist:

- The card kicker changes from `מס הפראייר · קבלה זו` to `מס הפראייר · שורות שהתאמתי`.
- The paid total label changes from `שילמת בפועל` to `שילמת בשורות שהתאמתי`.
- A note states that unmatched rows were not included in the calculation.

This is a UI clarity change only. It does not change OCR, parsing, matching, store-price lookup, share rendering, or capability flags.

## Verification

```bash
pnpm --dir web exec vitest run src/components/__tests__/SummaryCard.test.tsx --pool=forks --maxWorkers=1
```

Result: `1` test file passed, `2` tests passed.
