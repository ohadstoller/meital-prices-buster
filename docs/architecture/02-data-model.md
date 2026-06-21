# 02 — Data Model

**Parent:** [00-overview.md](./00-overview.md)
**Status:** Active after backend replan, 2026-06-05

---

## Database Strategy

PostgreSQL on Railway remains the database. The schema now separates raw source product records from canonical product identity.

The old plan treated one `products.item_code` as globally unique. That is archived at [`../archive/backend-replan-2026-06-05/`](../archive/backend-replan-2026-06-05/) and is no longer the active backend model.

Required Postgres extensions:

```sql
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS pgcrypto; -- for gen_random_uuid()
```

## Core Concepts

| Concept | Table | Meaning |
|---|---|---|
| Chain | `chains` | Supermarket chain metadata |
| Store | `stores` | Individual branch/location |
| Source product | `source_products` | Product row exactly as a chain/source publishes it |
| Canonical product | `canonical_products` | Meital's comparable product identity |
| Alias | `product_aliases` | Accepted mapping from source/receipt name/code to a canonical product |
| Price | `store_prices` | Store price for a source product in a snapshot |
| Match candidate | `product_match_candidates` | Offline review/audit output for possible aliases |

The runtime app compares prices only after a receipt item resolves to an accepted canonical product. If identity is uncertain, return unmatched.

## Schema

### `chains`

```sql
CREATE TABLE chains (
  id            SERIAL PRIMARY KEY,
  name          VARCHAR(100) NOT NULL UNIQUE,
  hebrew_name   VARCHAR(100),
  chain_code    VARCHAR(50) UNIQUE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

### `stores`

```sql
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
```

### `import_snapshots`

Tracks each import run and gives prices a durable freshness source.

```sql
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
```

### `staging_price_rows`

Temporary/auditable normalized staging from Kaggle/OpenIsraeli parser output. This table may be truncated per import after source tables are loaded, but during development it is useful for debugging.

```sql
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
```

### `source_products`

Every chain/source product is scoped to its chain. `source_item_code` is not assumed to be global.

```sql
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
```

`barcode_kind` values:

- `global_ean13`: valid global EAN-13; can be considered for cross-chain canonical identity.
- `chain_private`: chain/private-label code; scoped to chain.
- `weighted_internal`: usually prefix/internal/weighted item; scoped and conservative.
- `invalid`: failed validation.
- `unknown`: not classified yet.

### `canonical_products`

The canonical layer is the product identity Meital trusts for comparison.

```sql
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
```

`review_status` values:

- `auto`: created/linked automatically under strict rules.
- `manual`: manually reviewed.
- `needs_review`: not safe for production comparison.
- `deprecated`: no longer active.

### `product_aliases`

Aliases are the runtime lookup surface. A source product can map to at most one active canonical product.

```sql
CREATE TABLE product_aliases (
  id                   BIGSERIAL PRIMARY KEY,
  canonical_product_id BIGINT NOT NULL REFERENCES canonical_products(id),
  source_product_id    BIGINT REFERENCES source_products(id),
  alias_name           TEXT NOT NULL,
  normalized_alias     TEXT NOT NULL,
  alias_type           VARCHAR(30) NOT NULL
                       CHECK (alias_type IN ('source_name', 'receipt_name', 'manual', 'barcode')),
  alias_creation_method VARCHAR(40) NOT NULL
                        CHECK (alias_creation_method IN ('barcode_global', 'exact_normalized', 'offline_score', 'manual_review')),
  confidence           NUMERIC(5,4) NOT NULL CHECK (confidence >= 0 AND confidence <= 1),
  active               BOOLEAN NOT NULL DEFAULT true,
  reasons              JSONB NOT NULL DEFAULT '{}',
  reviewed_at          TIMESTAMPTZ,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_product_aliases_canonical
  ON product_aliases(canonical_product_id);

CREATE UNIQUE INDEX uniq_active_alias_source
  ON product_aliases(source_product_id)
  WHERE active = true AND source_product_id IS NOT NULL;

CREATE INDEX idx_product_aliases_norm
  ON product_aliases(normalized_alias)
  WHERE active;
```

`alias_type` values:

- `source_name`
- `receipt_name`
- `manual`
- `barcode`

`alias_creation_method` values:

- `barcode_global`
- `exact_normalized`
- `offline_score`
- `manual_review`

`alias_creation_method` is provenance: how the alias was created or accepted. The API exposes runtime match paths separately as `runtimeMatchMethod`.

### Trigram Indexes

`pg_trgm` is still the default candidate-generation tool. It is not the final decision function.

```sql
CREATE INDEX idx_source_products_norm_trgm
  ON source_products USING GIN (normalized_name gin_trgm_ops);

CREATE INDEX idx_product_aliases_norm_trgm
  ON product_aliases USING GIN (normalized_alias gin_trgm_ops)
  WHERE active;

CREATE INDEX idx_canonical_products_norm_trgm
  ON canonical_products USING GIN (normalized_name gin_trgm_ops);
```

### `store_prices`

Prices are tied to source products. `canonical_product_id` is denormalized for fast runtime comparison after accepted matching.

```sql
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
```

Canonical denormalization invariant:

- `store_prices.canonical_product_id` is derived/cache data, not the product identity source of truth;
- authoritative identity remains `source_products` -> active `product_aliases` -> `canonical_products`;
- after each import or alias review batch, recompute `store_prices.canonical_product_id` from the currently active `product_aliases` for the related `source_product_id`;
- if an alias is deactivated, conflicted, or waiting for review, clear the affected denormalized canonical links;
- before runtime fair-price queries depend on denormalized canonical links, run an import/review update or consistency verifier;
- runtime fair-price queries must ignore rows whose canonical link is missing.

### `promotions`

Promotions stay separate until bundle semantics are parsed safely.

```sql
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
```

V1 can use base shelf prices for fair-price comparison and add single-item promotions only when unambiguous. Bundle promotions are stored but not automatically folded into fair price until verified.

### `product_match_candidates`

Offline/audit table for candidate matches and review decisions.

```sql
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
```

`decision` values:

- `pending`
- `accepted`
- `rejected`
- `needs_manual_review`

### `insights`

Client editorial content may target canonical products, barcodes, or categories.

```sql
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
```

Insight display requires either accepted canonical match or explicit category fallback.

### `scan_sessions`

Ephemeral scan session state for chat/share pagination.

```sql
CREATE TABLE scan_sessions (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  chain_name        VARCHAR(100),
  store_name        VARCHAR(255),
  snapshot_date     DATE,
  receipt_paid_total NUMERIC(10,2) CHECK (receipt_paid_total IS NULL OR receipt_paid_total >= 0),
  matched_paid_total NUMERIC(10,2) CHECK (matched_paid_total IS NULL OR matched_paid_total >= 0),
  unmatched_paid_total NUMERIC(10,2) CHECK (unmatched_paid_total IS NULL OR unmatched_paid_total >= 0),
  fair_total        NUMERIC(10,2) CHECK (fair_total IS NULL OR fair_total >= 0),
  frayer_tax        NUMERIC(10,2),
  matched_products  JSONB NOT NULL DEFAULT '[]',
  unmatched_summary JSONB NOT NULL DEFAULT '{}',
  current_page      INTEGER DEFAULT 0 CHECK (current_page >= 0),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at        TIMESTAMPTZ NOT NULL DEFAULT (now() + INTERVAL '30 minutes')
);

CREATE INDEX idx_scan_sessions_expires ON scan_sessions(expires_at);
```

Session access invariant:

- `receipt_paid_total` is the OCR/extracted total across all receipt lines.
- `matched_paid_total`, `fair_total`, and `frayer_tax` are matched-only comparison totals.
- `unmatched_paid_total` is reported separately and must not inflate `frayer_tax`.
- every read of `scan_sessions` for chat/share must filter `expires_at > now()`;
- expired sessions must return `SESSION_LOST` and be purged by request-path cleanup or a scheduled job.

### `analytics_events`

Server-side event backup for events that do not pass through the browser.

```sql
CREATE TABLE analytics_events (
  id          BIGSERIAL PRIMARY KEY,
  event_name  VARCHAR(100) NOT NULL,
  properties  JSONB DEFAULT '{}',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_analytics_events_name ON analytics_events(event_name);
CREATE INDEX idx_analytics_events_created ON analytics_events(created_at);
```

## Normalization Contract

Build one shared normalizer and use it during import, offline matching, and runtime receipt matching.

Normalize:

- Unicode form and Hebrew/ASCII quote variants.
- Dashes/underscores to spaces.
- Separator punctuation.
- Repeated whitespace.
- Percent spelling variants (`%`, `אחוז`).
- Unit variants (`מ"ל`, `מל`, `ml`; `גרם`, `ג'`, `g`; `ק"ג`, `קילו`, `kg`).
- Latin case.

Preserve:

- numeric values,
- fat/alcohol percentages,
- quantity and unit,
- brand/manufacturer,
- flavor/scent/type,
- pack count,
- category-relevant variants such as kosher/passover where applicable.

## Matching Semantics

### Candidate Generation

Generate candidates by:

- valid global barcode exact lookup,
- exact normalized alias lookup,
- chain-scoped source code lookup,
- `pg_trgm` candidate search over active aliases and source names,
- blocking by category, brand/manufacturer, unit, quantity, chain, and weighted/internal status.

### Scoring And Gates

Auto-accept only if:

- no hard gate fails,
- score clears the strict threshold,
- ambiguity is low,
- reasons are recorded.

Hard reject or review if:

- known quantity/unit conflicts,
- known brand conflicts,
- product variants conflict,
- candidate scores are too close,
- barcode is private/internal and chain context does not support the match.

### Hungarian / Linear Assignment

Hungarian assignment is allowed only offline inside small blocks, for example source products from one chain/category against canonical candidates. It must include dummy unmatched options or post-threshold rejection. It must not force global matches and must not run in the receipt request path.

## Key Query Patterns

### Runtime Alias Exact Match

```sql
SELECT
  canonical_product_id,
  max(confidence) AS confidence,
  array_agg(id ORDER BY confidence DESC) AS alias_ids
FROM product_aliases
WHERE active = true
  AND normalized_alias = $1
GROUP BY canonical_product_id
ORDER BY confidence DESC;
```

Accept exact alias lookup only when the active normalized alias resolves to one canonical product after receipt context gates. If multiple canonical products remain, return unmatched and create/reuse an offline review candidate.

Duplicate active `normalized_alias` rows are allowed for audit/source coverage, but they are not runtime proof of identity. Runtime matching must treat duplicates as ambiguous unless source product, chain context, barcode provenance, or manual review gates reduce them to exactly one safe canonical product.

### Runtime Fuzzy Candidate Lookup

```sql
SELECT
  pa.canonical_product_id,
  pa.alias_name,
  pa.alias_creation_method,
  pa.confidence,
  similarity(pa.normalized_alias, $1) AS sim
FROM product_aliases pa
WHERE pa.active = true
  AND pa.normalized_alias % $1
ORDER BY sim DESC, pa.confidence DESC
LIMIT 10;
```

The application then applies hard gates and ambiguity rules before accepting a match. If two or more candidates remain plausible after gates, return unmatched. Do not use `LIMIT 1` or top-score ordering as the final identity decision.

### Cheapest Accepted Canonical Price

```sql
SELECT
  c.hebrew_name AS chain_name,
  s.name AS store_name,
  s.city,
  MIN(sp.price) AS cheapest_price
FROM store_prices sp
JOIN stores s ON s.id = sp.store_id
JOIN chains c ON c.id = s.chain_id
WHERE sp.canonical_product_id = $1
  AND sp.snapshot_date = $2
  AND sp.price IS NOT NULL
GROUP BY c.hebrew_name, s.name, s.city
ORDER BY cheapest_price ASC
LIMIT 10;
```

### Active Scan Session Read

```sql
SELECT *
FROM scan_sessions
WHERE id = $1
  AND expires_at > now();
```

Do not read a session by ID alone. If this query returns no row, the API returns `SESSION_LOST`.

## Acceptance Criteria

- [ ] Migrations create all active tables and indexes.
- [ ] `pg_trgm` and `pgcrypto` extensions are enabled.
- [ ] Migration apply/reset runs are serialized with a Postgres advisory lock.
- [ ] Test reset uses `TEST_DATABASE_URL` only and never falls back to `DATABASE_URL`.
- [ ] Migration and verification scripts use verified TLS by default when DB SSL is enabled; insecure TLS is explicit opt-in only for local/private test databases.
- [ ] Enum-like fields are enforced with `CHECK` constraints or Postgres enum types.
- [ ] Confidence scores are constrained to `[0, 1]`, and prices/quantities cannot be negative.
- [ ] `source_products.source_item_code` is unique only within chain.
- [ ] Valid global EAN-13 products can become canonical seeds.
- [ ] Private-label/internal/weighted products remain chain-scoped unless reviewed.
- [ ] Exact alias lookup returns in <10 ms.
- [ ] Duplicate active exact aliases resolve to unmatched unless context gates reduce them to exactly one canonical identity.
- [ ] Fuzzy candidate lookup returns in <50 ms for target dataset size.
- [ ] Runtime receipt matching for 20 lines completes in <200 ms excluding OCR.
- [ ] Auto-match false-positive rate is <= 1-2% on a 100-200 item gold set.
- [ ] Unmatched products never receive fake fair prices.
- [ ] Expired `scan_sessions` are unreadable and return `SESSION_LOST`.
- [ ] Bundle promotions are not used as single-item fair prices unless parsed safely.
