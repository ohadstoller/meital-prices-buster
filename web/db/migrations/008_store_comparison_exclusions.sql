CREATE TABLE IF NOT EXISTS store_comparison_exclusions (
  id          BIGSERIAL PRIMARY KEY,
  store_id    INTEGER NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  reason      VARCHAR(80) NOT NULL CHECK (reason IN ('tax_free_eilat')),
  active      BOOLEAN NOT NULL DEFAULT true,
  evidence    JSONB NOT NULL DEFAULT '{}'::jsonb,
  reviewed_by VARCHAR(120) NOT NULL,
  reviewed_at TIMESTAMPTZ NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(store_id, reason)
);

CREATE INDEX IF NOT EXISTS idx_store_comparison_exclusions_store_active
  ON store_comparison_exclusions(store_id, active)
  WHERE active = true;

CREATE INDEX IF NOT EXISTS idx_store_comparison_exclusions_reason_active
  ON store_comparison_exclusions(reason, active)
  WHERE active = true;
