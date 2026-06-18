# OCR Strict Acceptance Decision - 2026-06-18

## Accepted

Google Vision plus the conservative Hebrew receipt parser is accepted for the controlled MVP runtime feed only when it extracts a product code and line price from the same receipt line.

The accepted feed is narrow: exact source-code/global-barcode rows may enter the existing exact-code runtime matcher.

## Not Accepted

This does not mean OCR works for every Hebrew receipt. It does not make OCR text source evidence, does not import products, does not activate aliases, does not enable fuzzy matching, and does not promote broad live proof.

## Evidence

The latest OCR metrics report shows 10 benchmark receipts, 36 labeled product lines, product-line precision `1`, product-line recall `1`, exact source-code extraction `1`, exact item-price extraction `1`, receipt-total detection `1`, and parser row-pairing false positives `0`.

## Runtime Boundary

API responses may now report `ocr_benchmark_accepted_exact_code_price_lines_only` for Google Vision OCR image intake. The response must still include blockers for exact-code-only OCR, broad live-proof coverage, active aliases, and fuzzy matching.

