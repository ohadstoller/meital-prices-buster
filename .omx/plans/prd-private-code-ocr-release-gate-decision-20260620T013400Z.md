# PRD — Private-Code OCR Release-Gate Decision

## Objective

Record whether the private-code/name batch has enough new safe coverage to justify OCR/API/browser release-gate rerun.

## Acceptance

- If no new safe coverage exists, explicitly block the release-gate rerun.
- Do not reuse an unchanged browser smoke as proof of new matching ability.
- Keep arbitrary Hebrew receipt support, fuzzy matching, and runtime candidate enablement blocked.
