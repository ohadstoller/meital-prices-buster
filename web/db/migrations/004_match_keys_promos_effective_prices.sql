ALTER TABLE source_products
  ADD COLUMN IF NOT EXISTS match_key TEXT,
  ADD COLUMN IF NOT EXISTS match_tokens JSONB NOT NULL DEFAULT '[]';

ALTER TABLE canonical_products
  ADD COLUMN IF NOT EXISTS match_key TEXT,
  ADD COLUMN IF NOT EXISTS match_tokens JSONB NOT NULL DEFAULT '[]';

CREATE INDEX IF NOT EXISTS idx_source_products_match_key
  ON source_products(match_key)
  WHERE match_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_source_products_match_tokens_gin
  ON source_products USING GIN (match_tokens jsonb_path_ops);

CREATE INDEX IF NOT EXISTS idx_canonical_products_match_key
  ON canonical_products(match_key)
  WHERE match_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_canonical_products_match_tokens_gin
  ON canonical_products USING GIN (match_tokens jsonb_path_ops);

ALTER TABLE chain_short_code_candidates
  ADD COLUMN IF NOT EXISTS import_snapshot_id BIGINT REFERENCES import_snapshots(id);

DO $$
DECLARE
  old_constraint_name TEXT;
BEGIN
  SELECT constraint_meta.conname
    INTO old_constraint_name
  FROM pg_constraint AS constraint_meta
  WHERE constraint_meta.conrelid = 'public.chain_short_code_candidates'::regclass
    AND constraint_meta.contype = 'u'
    AND pg_get_constraintdef(constraint_meta.oid) = 'UNIQUE (chain_key, short_code, source_product_id)'
  LIMIT 1;

  IF old_constraint_name IS NOT NULL THEN
    EXECUTE format(
      'ALTER TABLE chain_short_code_candidates DROP CONSTRAINT %I',
      old_constraint_name
    );
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.chain_short_code_candidates'::regclass
      AND conname = 'chain_short_code_candidates_chain_key_short_code_global_ite_key'
  ) THEN
    ALTER TABLE chain_short_code_candidates
      ADD CONSTRAINT chain_short_code_candidates_chain_key_short_code_global_ite_key
      UNIQUE (chain_key, short_code, global_item_code, source_product_id);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.chain_short_code_candidates'::regclass
      AND conname = 'chain_short_code_candidates_import_snapshot_id_fkey'
  ) THEN
    ALTER TABLE chain_short_code_candidates
      ADD CONSTRAINT chain_short_code_candidates_import_snapshot_id_fkey
      FOREIGN KEY (import_snapshot_id) REFERENCES import_snapshots(id);
  END IF;
END $$;

ALTER TABLE chain_short_code_candidates
  ALTER COLUMN candidate_status SET DEFAULT 'needs_review';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.chain_short_code_candidates'::regclass
      AND conname = 'chain_short_code_candidates_short_code_check'
  ) THEN
    ALTER TABLE chain_short_code_candidates
      ADD CONSTRAINT chain_short_code_candidates_short_code_check
      CHECK (short_code ~ '^[0-9]{5,7}$');
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.chain_short_code_candidates'::regclass
      AND conname = 'chain_short_code_candidates_global_item_code_check'
  ) THEN
    ALTER TABLE chain_short_code_candidates
      ADD CONSTRAINT chain_short_code_candidates_global_item_code_check
      CHECK (global_item_code ~ '^[0-9]{8,14}$');
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.chain_short_code_candidates'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%suffix_length%'
      AND pg_get_constraintdef(oid) ILIKE '%length(short_code)%'
      AND pg_get_constraintdef(oid) ILIKE '%<= 7%'
  ) THEN
    DECLARE
      old_suffix_constraint_name TEXT;
    BEGIN
      SELECT constraint_meta.conname
        INTO old_suffix_constraint_name
      FROM pg_constraint AS constraint_meta
      WHERE constraint_meta.conrelid = 'public.chain_short_code_candidates'::regclass
        AND constraint_meta.contype = 'c'
        AND pg_get_constraintdef(constraint_meta.oid) ILIKE '%suffix_length%'
      LIMIT 1;

      IF old_suffix_constraint_name IS NOT NULL THEN
        EXECUTE format(
          'ALTER TABLE chain_short_code_candidates DROP CONSTRAINT %I',
          old_suffix_constraint_name
        );
      END IF;
    END;

    ALTER TABLE chain_short_code_candidates
      ADD CONSTRAINT chain_short_code_candidates_check
      CHECK (suffix_length BETWEEN 5 AND 7 AND suffix_length = length(short_code));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_chain_short_code_candidates_source
  ON chain_short_code_candidates(source_product_id);

CREATE INDEX IF NOT EXISTS idx_chain_short_code_candidates_global_code
  ON chain_short_code_candidates(chain_key, global_item_code);

CREATE UNIQUE INDEX IF NOT EXISTS uniq_active_chain_short_code_candidate
  ON chain_short_code_candidates(chain_key, short_code)
  WHERE candidate_status = 'active_runtime';

CREATE TABLE IF NOT EXISTS staging_promo_rows (
  id                         BIGSERIAL PRIMARY KEY,
  import_snapshot_id         BIGINT NOT NULL REFERENCES import_snapshots(id),
  source_file                TEXT,
  chain_key                  TEXT NOT NULL,
  chain_code                 TEXT,
  sub_chain_code             TEXT,
  store_code                 TEXT,
  promotion_id               TEXT,
  promotion_description      TEXT,
  promotion_update_time      TIMESTAMPTZ,
  start_date                 DATE,
  end_date                   DATE,
  group_id                   TEXT,
  item_code                  TEXT,
  item_type                  TEXT,
  reward_type                TEXT,
  discount_type              TEXT,
  discount_rate              NUMERIC(10,3),
  discounted_price           NUMERIC(10,2) CHECK (discounted_price IS NULL OR discounted_price >= 0),
  discounted_price_per_mida  NUMERIC(10,2) CHECK (discounted_price_per_mida IS NULL OR discounted_price_per_mida >= 0),
  min_qty                    NUMERIC(10,3) CHECK (min_qty IS NULL OR min_qty > 0),
  max_qty                    NUMERIC(10,3) CHECK (max_qty IS NULL OR max_qty > 0),
  min_purchase_amount        NUMERIC(10,2) CHECK (min_purchase_amount IS NULL OR min_purchase_amount >= 0),
  min_no_of_item_offered     NUMERIC(10,3) CHECK (min_no_of_item_offered IS NULL OR min_no_of_item_offered >= 0),
  club_id                    TEXT,
  is_coupon                  BOOLEAN NOT NULL DEFAULT false,
  is_weighted                BOOLEAN NOT NULL DEFAULT false,
  safety_status              VARCHAR(30) NOT NULL DEFAULT 'unclassified'
                             CHECK (safety_status IN ('unclassified', 'safe_effective_price', 'needs_review', 'blocked_ambiguous')),
  safety_reasons             JSONB NOT NULL DEFAULT '[]',
  safe_promo_unit_price      NUMERIC(10,2) CHECK (safe_promo_unit_price IS NULL OR safe_promo_unit_price >= 0),
  safe_promo_min_qty         NUMERIC(10,3) CHECK (safe_promo_min_qty IS NULL OR safe_promo_min_qty > 0),
  raw                        JSONB NOT NULL DEFAULT '{}',
  created_at                 TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_staging_promo_import
  ON staging_promo_rows(import_snapshot_id);

CREATE INDEX IF NOT EXISTS idx_staging_promo_chain_store_item
  ON staging_promo_rows(chain_key, store_code, item_code);

CREATE INDEX IF NOT EXISTS idx_staging_promo_active_dates
  ON staging_promo_rows(start_date, end_date);

CREATE INDEX IF NOT EXISTS idx_staging_promo_promotion_id
  ON staging_promo_rows(promotion_id);

CREATE INDEX IF NOT EXISTS idx_staging_promo_status
  ON staging_promo_rows(safety_status);

CREATE TABLE IF NOT EXISTS effective_store_prices (
  id                       BIGSERIAL PRIMARY KEY,
  store_price_id           BIGINT NOT NULL REFERENCES store_prices(id) ON DELETE CASCADE,
  store_id                 INTEGER NOT NULL REFERENCES stores(id),
  source_product_id        BIGINT NOT NULL REFERENCES source_products(id),
  canonical_product_id     BIGINT REFERENCES canonical_products(id),
  price_import_snapshot_id BIGINT REFERENCES import_snapshots(id),
  promo_import_snapshot_id BIGINT REFERENCES import_snapshots(id),
  promo_staging_row_id     BIGINT REFERENCES staging_promo_rows(id),
  snapshot_date            DATE NOT NULL,
  regular_price            NUMERIC(10,2) NOT NULL CHECK (regular_price >= 0),
  safe_promo_unit_price    NUMERIC(10,2) CHECK (safe_promo_unit_price IS NULL OR safe_promo_unit_price >= 0),
  safe_promo_min_qty       NUMERIC(10,3) CHECK (safe_promo_min_qty IS NULL OR safe_promo_min_qty > 0),
  effective_price          NUMERIC(10,2) NOT NULL CHECK (effective_price >= 0),
  effective_price_source   VARCHAR(30) NOT NULL CHECK (effective_price_source IN ('regular_price', 'safe_promo')),
  promo_status             VARCHAR(30) NOT NULL
                           CHECK (promo_status IN ('regular_price', 'safe_effective_price', 'needs_review', 'blocked_ambiguous')),
  reasons                  JSONB NOT NULL DEFAULT '{}',
  created_at               TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at               TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (store_price_id, promo_import_snapshot_id)
);

CREATE INDEX IF NOT EXISTS idx_effective_store_prices_source
  ON effective_store_prices(source_product_id, effective_price);

CREATE INDEX IF NOT EXISTS idx_effective_store_prices_canonical
  ON effective_store_prices(canonical_product_id, effective_price);

CREATE INDEX IF NOT EXISTS idx_effective_store_prices_store_snapshot
  ON effective_store_prices(store_id, snapshot_date);

CREATE INDEX IF NOT EXISTS idx_effective_store_prices_promo_status
  ON effective_store_prices(promo_status);

CREATE INDEX IF NOT EXISTS idx_effective_store_prices_promo_row
  ON effective_store_prices(promo_staging_row_id)
  WHERE promo_staging_row_id IS NOT NULL;
