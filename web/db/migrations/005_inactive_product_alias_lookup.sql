-- Speed up strict barcode/private-code joins that intentionally keep aliases inactive
-- until evaluator evidence promotes them.
CREATE INDEX IF NOT EXISTS idx_product_aliases_inactive_norm_type_method
  ON product_aliases(normalized_alias, alias_type, alias_creation_method)
  WHERE active = false;
