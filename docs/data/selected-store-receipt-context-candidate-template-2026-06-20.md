# Selected-Store Receipt Context Candidate Template - 2026-06-20

This slice adds a read-only candidate-input template for the selected-store
receipt-context unblock path. It turns the intake report's missing rows into
copy-safe, redacted candidate shapes.

## Current Result

- Status: `template_ready_candidate_inputs_still_required`
- Candidate template rows: `14`
- Missing candidate rows used: `14`
- Total intake template rows: `14`

Machine-readable evidence:

- [`selected-store-receipt-context-candidate-template-2026-06-20.json`](./selected-store-receipt-context-candidate-template-2026-06-20.json)

## Template Shape

Each row includes two accepted candidate shapes:

- `explicit_manifest_store`: `entry_ref`, `external_store_id`, and `store_ref`
  for the selected proof store.
- `sanitized_manifest_header`: `entry_ref` and
  `REDACTED_SELECTED_STORE_HEADER_TEXT` placeholder.

The template does not include receipt filenames, source URLs, raw OCR/header
text, product names, source codes, or product-truth notes.

## What This Does Not Do

- Does not create actual candidate inputs.
- Does not edit the receipt source manifest.
- Does not write DB rows.
- Does not activate aliases.
- Does not enable runtime candidate matching or fuzzy matching.
- Does not use receipt codes as product identity evidence.
- Does not claim arbitrary Hebrew receipt support.
- Does not promote live proof.

## Next Gate

Actual selected-store context evidence is still required. Once a candidate-input
file is created from this template, run the intake validator and manifest patch
preview before any manifest update or private-code/source-context rerun.
