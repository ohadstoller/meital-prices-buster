# Selected-Store Receipt Context Intake - 2026-06-20

This slice adds a read-only validator for selected-store receipt-context
candidate inputs. It exists to make the current private-code/no-code blocker
actionable without turning receipt codes, product names, or OCR output into
production truth.

## Current Result

- Status: `blocked_waiting_for_candidate_inputs`
- Requested collection entries: `14`
- Candidate inputs provided: `0`
- Valid candidate inputs: `0`
- Invalid candidate inputs: `0`
- Missing candidate inputs: `14`

Machine-readable evidence:

- [`selected-store-receipt-context-intake-2026-06-20.json`](./selected-store-receipt-context-intake-2026-06-20.json)

## Accepted Inputs

For each requested `entry_ref`, the validator accepts only one of these
selected-store context forms:

- `external_store_id` plus matching `store_ref` for the same selected proof
  store.
- `sanitized_header_text` containing a selected-store ID or selected-store
  address phrase. The report validates this text but never echoes the raw text.

Unsupported fields such as filenames, source URLs, product names, source codes,
or manual product-truth notes fail closed.

When both explicit manifest store fields and sanitized header text are provided,
each evidence form must independently point to the same selected proof store.
Conflicts fail closed. Candidate-input file paths and unrequested candidate
entry refs are redacted in output.

## What This Does Not Do

- Does not edit the receipt source manifest.
- Does not write DB rows.
- Does not activate aliases.
- Does not enable runtime candidate matching or fuzzy matching.
- Does not use private receipt codes as product identity evidence.
- Does not claim arbitrary Hebrew receipt support.
- Does not promote live proof.

## Next Gate

The next unblock is a separate sanitized manifest update, or an accepted
candidate-input file, that proves selected-store context for the requested
receipt entries. After that, rerun the selected-store context collection report,
then rerun the source-context overlay/private-code candidate reports.
