CREATE TABLE IF NOT EXISTS chain_short_code_candidates (
  id                   BIGSERIAL PRIMARY KEY,
  chain_key            TEXT NOT NULL,
  short_code           TEXT NOT NULL,
  global_item_code     TEXT NOT NULL,
  canonical_product_id BIGINT NOT NULL REFERENCES canonical_products(id),
  source_product_id    BIGINT NOT NULL REFERENCES source_products(id),
  suffix_length        INTEGER NOT NULL CHECK (suffix_length BETWEEN 5 AND 13),
  candidate_status     VARCHAR(30) NOT NULL
                       CHECK (candidate_status IN ('active_runtime', 'needs_review', 'blocked_ambiguous')),
  blockers             JSONB NOT NULL DEFAULT '[]',
  evidence             JSONB NOT NULL DEFAULT '{}',
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(chain_key, short_code, source_product_id)
);

CREATE INDEX IF NOT EXISTS idx_chain_short_code_candidates_lookup
  ON chain_short_code_candidates(chain_key, short_code, candidate_status);

CREATE INDEX IF NOT EXISTS idx_chain_short_code_candidates_source
  ON chain_short_code_candidates(source_product_id);

CREATE INDEX IF NOT EXISTS idx_chain_short_code_candidates_canonical
  ON chain_short_code_candidates(canonical_product_id);
