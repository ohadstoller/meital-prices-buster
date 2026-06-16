ALTER TABLE source_products
  DROP CONSTRAINT IF EXISTS source_products_barcode_kind_check;

ALTER TABLE source_products
  ADD CONSTRAINT source_products_barcode_kind_check
  CHECK (barcode_kind IN (
    'global_ean13',
    'global_upca',
    'chain_private',
    'weighted_internal',
    'invalid',
    'unknown'
  ));
