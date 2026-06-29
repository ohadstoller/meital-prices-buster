ALTER TABLE insights
  ADD COLUMN IF NOT EXISTS source_key TEXT,
  ADD COLUMN IF NOT EXISTS normalized_product_name TEXT,
  ADD COLUMN IF NOT EXISTS active BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS match_scope VARCHAR(30) NOT NULL DEFAULT 'exact_or_broad'
    CHECK (match_scope IN ('exact_only', 'exact_or_broad')),
  ADD COLUMN IF NOT EXISTS metadata JSONB NOT NULL DEFAULT '{}';

UPDATE insights
SET normalized_product_name = product_name
WHERE normalized_product_name IS NULL
  AND product_name IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uniq_insights_source_key
  ON insights(source_key)
  WHERE source_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_insights_active
  ON insights(active);

CREATE INDEX IF NOT EXISTS idx_insights_normalized_product_name
  ON insights USING GIN (normalized_product_name gin_trgm_ops)
  WHERE active = true;
