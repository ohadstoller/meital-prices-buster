# Context — Private-Code Name Candidate Quality

The latest private-code runtime coverage report found that all private/non-global OCR rows remain blocked, with the main hard gates being missing chain context, low token overlap, and ambiguous ties.

This slice is limited to safe text normalization quality improvements:

- strip leading receipt deal/coupon labels,
- normalize the narrow `כב.` laundry abbreviation,
- normalize `גר` as grams,
- prove private-code candidates remain blocked without source context.

No import, DB truth write, alias activation, fuzzy matching, runtime matching enablement, OCR release gate, or live-proof promotion is allowed from this slice.
