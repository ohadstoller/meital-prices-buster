CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS schema_migrations (
  id         TEXT PRIMARY KEY,
  checksum   CHAR(64) NOT NULL,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE chains (
  id          SERIAL PRIMARY KEY,
  name        VARCHAR(100) NOT NULL UNIQUE,
  hebrew_name VARCHAR(100),
  chain_code  VARCHAR(50) UNIQUE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE stores (
  id                SERIAL PRIMARY KEY,
  chain_id          INTEGER NOT NULL REFERENCES chains(id),
  external_store_id VARCHAR(50) NOT NULL,
  name              VARCHAR(255),
  address           VARCHAR(500),
  city              VARCHAR(100),
  store_type        VARCHAR(100),
  raw               JSONB NOT NULL DEFAULT '{}',
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(chain_id, external_store_id)
);

CREATE INDEX idx_stores_chain ON stores(chain_id);
CREATE INDEX idx_stores_city ON stores(city);

CREATE TABLE import_snapshots (
  id              BIGSERIAL PRIMARY KEY,
  source          VARCHAR(40) NOT NULL CHECK (source IN ('kaggle', 'openisraeli_parser', 'portal', 'manual')),
  snapshot_date   DATE NOT NULL,
  started_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at    TIMESTAMPTZ,
  status          VARCHAR(30) NOT NULL DEFAULT 'running'
                  CHECK (status IN ('running', 'completed', 'failed', 'degraded')),
  chains          TEXT[] NOT NULL DEFAULT '{}',
  row_counts      JSONB NOT NULL DEFAULT '{}',
  warnings        JSONB NOT NULL DEFAULT '[]',
  source_metadata JSONB NOT NULL DEFAULT '{}'
);

CREATE INDEX idx_import_snapshots_date ON import_snapshots(snapshot_date);
CREATE INDEX idx_import_snapshots_status ON import_snapshots(status);

CREATE TABLE staging_price_rows (
  id                 BIGSERIAL PRIMARY KEY,
  import_snapshot_id BIGINT NOT NULL REFERENCES import_snapshots(id),
  source_file        TEXT,
  chain_key          TEXT NOT NULL,
  chain_code         TEXT,
  store_code         TEXT,
  item_code          TEXT,
  item_name          TEXT,
  manufacturer_name  TEXT,
  item_price         NUMERIC(10,2) CHECK (item_price IS NULL OR item_price >= 0),
  unit_price         NUMERIC(10,2) CHECK (unit_price IS NULL OR unit_price >= 0),
  quantity_value     NUMERIC(10,3) CHECK (quantity_value IS NULL OR quantity_value > 0),
  quantity_unit      TEXT,
  price_update_date  DATE,
  raw                JSONB NOT NULL DEFAULT '{}',
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_staging_import ON staging_price_rows(import_snapshot_id);
CREATE INDEX idx_staging_chain_store ON staging_price_rows(chain_key, store_code);

CREATE TABLE source_products (
  id                  BIGSERIAL PRIMARY KEY,
  chain_id            INTEGER NOT NULL REFERENCES chains(id),
  source_item_code    TEXT NOT NULL,
  source_item_name    TEXT NOT NULL,
  normalized_name     TEXT NOT NULL,
  manufacturer_name   TEXT,
  brand               TEXT,
  category            TEXT,
  quantity_value      NUMERIC(10,3) CHECK (quantity_value IS NULL OR quantity_value > 0),
  quantity_unit       TEXT,
  unit_of_measure     TEXT,
  pack_count          INTEGER CHECK (pack_count IS NULL OR pack_count > 0),
  barcode_kind        VARCHAR(30) NOT NULL DEFAULT 'unknown'
                      CHECK (barcode_kind IN ('global_ean13', 'chain_private', 'weighted_internal', 'invalid', 'unknown')),
  is_weighted         BOOLEAN NOT NULL DEFAULT false,
  first_snapshot_date DATE,
  last_snapshot_date  DATE,
  raw                 JSONB NOT NULL DEFAULT '{}',
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(chain_id, source_item_code)
);

CREATE INDEX idx_source_products_chain_code
  ON source_products(chain_id, source_item_code);

CREATE INDEX idx_source_products_barcode_kind
  ON source_products(barcode_kind);

CREATE TABLE canonical_products (
  id                BIGSERIAL PRIMARY KEY,
  canonical_name    TEXT NOT NULL,
  normalized_name   TEXT NOT NULL,
  brand             TEXT,
  manufacturer_name TEXT,
  category          TEXT,
  quantity_value    NUMERIC(10,3) CHECK (quantity_value IS NULL OR quantity_value > 0),
  quantity_unit     TEXT,
  pack_count        INTEGER CHECK (pack_count IS NULL OR pack_count > 0),
  review_status     VARCHAR(30) NOT NULL DEFAULT 'auto'
                    CHECK (review_status IN ('auto', 'manual', 'needs_review', 'deprecated')),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_canonical_products_category ON canonical_products(category);

CREATE TABLE product_aliases (
  id                    BIGSERIAL PRIMARY KEY,
  canonical_product_id  BIGINT NOT NULL REFERENCES canonical_products(id),
  source_product_id     BIGINT REFERENCES source_products(id),
  alias_name            TEXT NOT NULL,
  normalized_alias      TEXT NOT NULL,
  alias_type            VARCHAR(30) NOT NULL
                        CHECK (alias_type IN ('source_name', 'receipt_name', 'manual', 'barcode')),
  alias_creation_method VARCHAR(40) NOT NULL
                        CHECK (alias_creation_method IN ('barcode_global', 'exact_normalized', 'offline_score', 'manual_review')),
  confidence            NUMERIC(5,4) NOT NULL CHECK (confidence >= 0 AND confidence <= 1),
  active                BOOLEAN NOT NULL DEFAULT true,
  reasons               JSONB NOT NULL DEFAULT '{}',
  reviewed_at           TIMESTAMPTZ,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_product_aliases_canonical
  ON product_aliases(canonical_product_id);

CREATE UNIQUE INDEX uniq_active_alias_source
  ON product_aliases(source_product_id)
  WHERE active = true AND source_product_id IS NOT NULL;

CREATE INDEX idx_product_aliases_norm
  ON product_aliases(normalized_alias)
  WHERE active;

CREATE INDEX idx_source_products_norm_trgm
  ON source_products USING GIN (normalized_name gin_trgm_ops);

CREATE INDEX idx_product_aliases_norm_trgm
  ON product_aliases USING GIN (normalized_alias gin_trgm_ops)
  WHERE active;

CREATE INDEX idx_canonical_products_norm_trgm
  ON canonical_products USING GIN (normalized_name gin_trgm_ops);

CREATE TABLE store_prices (
  id                   BIGSERIAL PRIMARY KEY,
  store_id             INTEGER NOT NULL REFERENCES stores(id),
  source_product_id    BIGINT NOT NULL REFERENCES source_products(id),
  canonical_product_id BIGINT REFERENCES canonical_products(id),
  import_snapshot_id   BIGINT REFERENCES import_snapshots(id),
  price                NUMERIC(10,2) CHECK (price IS NULL OR price >= 0),
  unit_price           NUMERIC(10,2) CHECK (unit_price IS NULL OR unit_price >= 0),
  price_update_date    DATE,
  snapshot_date        DATE NOT NULL,
  source               VARCHAR(40) NOT NULL CHECK (source IN ('kaggle', 'openisraeli_parser', 'portal', 'manual')),
  imported_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(store_id, source_product_id, snapshot_date)
);

CREATE INDEX idx_store_prices_source_snapshot
  ON store_prices(source_product_id, snapshot_date);

CREATE INDEX idx_store_prices_canonical_snapshot
  ON store_prices(canonical_product_id, snapshot_date);

CREATE INDEX idx_store_prices_store_snapshot
  ON store_prices(store_id, snapshot_date);

CREATE TABLE promotions (
  id                   BIGSERIAL PRIMARY KEY,
  store_id             INTEGER NOT NULL REFERENCES stores(id),
  source_product_id    BIGINT REFERENCES source_products(id),
  canonical_product_id BIGINT REFERENCES canonical_products(id),
  promo_description    TEXT,
  discount_type        VARCHAR(50),
  discounted_price     NUMERIC(10,2) CHECK (discounted_price IS NULL OR discounted_price >= 0),
  min_qty              INTEGER DEFAULT 1 CHECK (min_qty > 0),
  start_date           DATE,
  end_date             DATE,
  snapshot_date        DATE NOT NULL,
  source               VARCHAR(40) NOT NULL CHECK (source IN ('kaggle', 'openisraeli_parser', 'portal', 'manual')),
  raw                  JSONB NOT NULL DEFAULT '{}',
  imported_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_promotions_canonical ON promotions(canonical_product_id);
CREATE INDEX idx_promotions_source ON promotions(source_product_id);

CREATE TABLE product_match_candidates (
  id                      BIGSERIAL PRIMARY KEY,
  left_source_product_id  BIGINT REFERENCES source_products(id),
  right_source_product_id BIGINT REFERENCES source_products(id),
  canonical_product_id    BIGINT REFERENCES canonical_products(id),
  score                   NUMERIC(5,4) NOT NULL CHECK (score >= 0 AND score <= 1),
  decision                VARCHAR(30) NOT NULL DEFAULT 'pending'
                          CHECK (decision IN ('pending', 'accepted', 'rejected', 'needs_manual_review')),
  reasons                 JSONB NOT NULL DEFAULT '{}',
  created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
  reviewed_at             TIMESTAMPTZ
);

CREATE INDEX idx_match_candidates_decision ON product_match_candidates(decision);
CREATE INDEX idx_match_candidates_score ON product_match_candidates(score DESC);

CREATE TABLE insights (
  id                   BIGSERIAL PRIMARY KEY,
  canonical_product_id BIGINT REFERENCES canonical_products(id),
  product_barcode      VARCHAR(50),
  product_name         TEXT,
  category             VARCHAR(100) NOT NULL,
  insight_text         TEXT NOT NULL,
  reason_category      VARCHAR(100),
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_insights_canonical ON insights(canonical_product_id);
CREATE INDEX idx_insights_barcode ON insights(product_barcode);
CREATE INDEX idx_insights_category ON insights(category);

CREATE TABLE scan_sessions (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  chain_name           VARCHAR(100),
  store_name           VARCHAR(255),
  snapshot_date        DATE,
  receipt_paid_total   NUMERIC(10,2) CHECK (receipt_paid_total IS NULL OR receipt_paid_total >= 0),
  matched_paid_total   NUMERIC(10,2) CHECK (matched_paid_total IS NULL OR matched_paid_total >= 0),
  unmatched_paid_total NUMERIC(10,2) CHECK (unmatched_paid_total IS NULL OR unmatched_paid_total >= 0),
  fair_total           NUMERIC(10,2) CHECK (fair_total IS NULL OR fair_total >= 0),
  frayer_tax           NUMERIC(10,2),
  matched_products     JSONB NOT NULL DEFAULT '[]',
  unmatched_summary    JSONB NOT NULL DEFAULT '{}',
  current_page         INTEGER DEFAULT 0 CHECK (current_page >= 0),
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at           TIMESTAMPTZ NOT NULL DEFAULT (now() + INTERVAL '30 minutes')
);

CREATE INDEX idx_scan_sessions_expires ON scan_sessions(expires_at);

CREATE TABLE analytics_events (
  id         BIGSERIAL PRIMARY KEY,
  event_name VARCHAR(100) NOT NULL,
  properties JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_analytics_events_name ON analytics_events(event_name);
CREATE INDEX idx_analytics_events_created ON analytics_events(created_at);
