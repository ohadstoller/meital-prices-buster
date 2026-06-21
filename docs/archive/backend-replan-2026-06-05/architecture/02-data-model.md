# 02 — Data Model

**Parent:** [00-overview.md](./00-overview.md)

---

## Database

PostgreSQL on Railway. Single database instance, co-located with the Next.js app service.

---

## Schema

### Table: `chains`

Supermarket chain metadata. ~32 rows.

```sql
CREATE TABLE chains (
  id            SERIAL PRIMARY KEY,
  name          VARCHAR(100) NOT NULL UNIQUE,  -- English/transliterated name (e.g., "shufersal")
  hebrew_name   VARCHAR(100),                  -- Display name (e.g., "שופרסל")
  chain_code    VARCHAR(50) UNIQUE             -- Gov.il chain identifier
);
```

### Table: `stores`

Individual store locations. ~2,300 rows.

```sql
CREATE TABLE stores (
  id                SERIAL PRIMARY KEY,
  chain_id          INTEGER NOT NULL REFERENCES chains(id),
  external_store_id VARCHAR(50) NOT NULL,       -- Chain's own store ID (normalized, no zero-padding)
  name              VARCHAR(255),               -- Store name (e.g., "שופרסל דיל רמת גן")
  address           VARCHAR(500),
  city              VARCHAR(100),
  store_type        VARCHAR(100),               -- e.g., "דיל", "שלי", "BIG"
  UNIQUE(chain_id, external_store_id)
);

CREATE INDEX idx_stores_chain ON stores(chain_id);
CREATE INDEX idx_stores_city ON stores(city);
```

### Table: `products`

Product catalog. ~150,000 rows. Products are matched across chains by barcode (`item_code`).

```sql
CREATE TABLE products (
  id                   SERIAL PRIMARY KEY,
  item_code            VARCHAR(50) NOT NULL UNIQUE,  -- EAN-13 barcode (Israeli prefix: 729)
  item_name            VARCHAR(500),                 -- Hebrew product name
  manufacturer_name    VARCHAR(255),
  manufacturer_country VARCHAR(10),
  quantity             DECIMAL(10,3),
  unit_of_measure      VARCHAR(50),                  -- e.g., "ק״ג", "ליטר", "יחידה"
  is_weighted          BOOLEAN DEFAULT FALSE,
  updated_at           TIMESTAMP DEFAULT NOW()
);

-- B-tree index for exact barcode lookups (primary matching path)
CREATE INDEX idx_products_item_code ON products(item_code);

-- GIN trigram index for fuzzy name matching (fallback path)
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX idx_products_item_name_trgm ON products USING GIN (item_name gin_trgm_ops);
```

### Table: `store_prices`

Price records per product per store. ~13.4 million rows for the full dataset.

```sql
CREATE TABLE store_prices (
  id                SERIAL PRIMARY KEY,
  store_id          INTEGER NOT NULL REFERENCES stores(id),
  product_id        INTEGER NOT NULL REFERENCES products(id),
  price             DECIMAL(10,2),               -- Shelf price in NIS
  unit_price        DECIMAL(10,2),               -- Price per unit (kg/liter)
  price_update_date DATE,                        -- When the chain last changed this price
  snapshot_date     DATE NOT NULL,               -- When we imported this data
  source            VARCHAR(20) NOT NULL,         -- 'kaggle' | 'portal' | 'manual'
  imported_at       TIMESTAMP DEFAULT NOW(),
  UNIQUE(store_id, product_id, snapshot_date)
);

CREATE INDEX idx_store_prices_product ON store_prices(product_id);
CREATE INDEX idx_store_prices_store ON store_prices(store_id);
CREATE INDEX idx_store_prices_snapshot ON store_prices(snapshot_date);
-- Composite index for the primary query pattern: "find all prices for product X in the latest snapshot"
CREATE INDEX idx_store_prices_product_snapshot ON store_prices(product_id, snapshot_date);
```

### Table: `promotions`

Promotional deals. Size varies by snapshot.

```sql
CREATE TABLE promotions (
  id                SERIAL PRIMARY KEY,
  store_id          INTEGER NOT NULL REFERENCES stores(id),
  product_id        INTEGER NOT NULL REFERENCES products(id),
  promo_description VARCHAR(500),
  discount_type     VARCHAR(50),                  -- e.g., "percentage", "bundle", "fixed"
  discounted_price  DECIMAL(10,2),                -- Note: often a bundle price, NOT per-item
  min_qty           INTEGER DEFAULT 1,
  start_date        DATE,
  end_date          DATE,
  snapshot_date     DATE NOT NULL,
  source            VARCHAR(20) NOT NULL,
  imported_at       TIMESTAMP DEFAULT NOW(),
  UNIQUE(store_id, product_id, snapshot_date, promo_description)
);

CREATE INDEX idx_promotions_product ON promotions(product_id);
```

### Table: `insights`

Client-provided editorial content. ~50 rows.

```sql
CREATE TABLE insights (
  id                SERIAL PRIMARY KEY,
  product_barcode   VARCHAR(50),                  -- Matches products.item_code (nullable for category-only insights)
  product_name      VARCHAR(500),                 -- Fallback match key if barcode not provided
  category          VARCHAR(100) NOT NULL,         -- e.g., "dairy", "toiletries", "imported goods"
  insight_text      TEXT NOT NULL,                 -- Hebrew editorial commentary (client-written)
  reason_category   VARCHAR(100),                 -- e.g., "import monopoly", "Standards Institute", "retail markup"
  created_at        TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_insights_barcode ON insights(product_barcode);
CREATE INDEX idx_insights_category ON insights(category);
```

### Table: `analytics_events`

Server-side analytics event log. Serves two purposes: (1) primary server-side event store for backend-triggered events (scan durations, error codes, match rates) that don't pass through the browser, and (2) backup for Umami client-side events in case the Umami instance is down or the tracking script is blocked by ad blockers.

**Retention:** Rows older than 90 days are deleted by the same `/api/health` cleanup hook used for `scan_sessions`. This keeps the table small (~30K rows max at expected traffic) and avoids unbounded growth.

```sql
CREATE TABLE analytics_events (
  id          SERIAL PRIMARY KEY,
  event_name  VARCHAR(100) NOT NULL,              -- e.g., "scan_started", "scan_completed", "share_cta_clicked"
  properties  JSONB DEFAULT '{}',                 -- Flexible properties (error_code, chain_name, product_count, etc.)
  created_at  TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_analytics_events_name ON analytics_events(event_name);
CREATE INDEX idx_analytics_events_created ON analytics_events(created_at);
```

### Table: `scan_sessions`

Ephemeral scan session state for chat pagination. Enables stateless API (session ID in request).

```sql
CREATE TABLE scan_sessions (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  chain_name      VARCHAR(100),
  store_name      VARCHAR(255),
  total_paid      DECIMAL(10,2),
  fair_total      DECIMAL(10,2),
  frayer_tax      DECIMAL(10,2),
  matched_products JSONB NOT NULL DEFAULT '[]',    -- Array of matched product results
  current_page    INTEGER DEFAULT 0,
  created_at      TIMESTAMP DEFAULT NOW(),
  expires_at      TIMESTAMP DEFAULT (NOW() + INTERVAL '30 minutes')
);

CREATE INDEX idx_scan_sessions_expires ON scan_sessions(expires_at);
```

> **Note:** `scan_sessions` rows are cleaned up by a periodic query (`DELETE FROM scan_sessions WHERE expires_at < NOW()`) triggered by the health check endpoint. No cron job needed — the health check runs every few minutes via Railway's health monitoring.

---

## Fuzzy Matching Trade-off Matrix

| Approach | Location | Speed (150K products) | Hebrew Handling | Memory | Setup Complexity |
|----------|----------|----------------------|----------------|--------|-----------------|
| **pg_trgm** (recommended) | In-DB (Postgres) | <50ms with GIN index | Good — trigrams work character-level, language-agnostic | 0 (in DB) | `CREATE EXTENSION` + GIN index |
| fuzzystrmatch / Levenshtein | In-DB (Postgres) | ~100-200ms (no index acceleration) | Fair — edit distance, doesn't weight character transpositions well | 0 (in DB) | Built-in, no extension needed |
| fuse.js | In-Node | ~50-100ms (depends on data size) | Good — configurable scoring | ~30MB (full product list in memory) | npm install + load data on startup |
| fuzzysort | In-Node | ~20-50ms (optimized for autocomplete) | Good — fast substring matching | ~30MB | npm install + load data on startup |

### Recommendation: pg_trgm

**Why pg_trgm over alternatives:**

1. **No memory overhead.** Product data stays in Postgres. Node process stays lean (~128MB). Loading 150K product names into Node memory adds ~30MB and requires a cache invalidation strategy.

2. **GIN index.** The `gin_trgm_ops` index enables sub-50ms similarity searches across 150K rows. Without the index, trigram similarity requires a full table scan.

3. **Tunable threshold.** `SET pg_trgm.similarity_threshold = 0.3;` (or use `similarity(a, b) > 0.3` in WHERE). The threshold can be adjusted without code changes — just a DB config.

4. **Language-agnostic.** Trigrams operate on character sequences, not linguistic rules. Hebrew OCR errors (missing characters, transpositions, truncation) produce trigram sets that still partially overlap with the correct product name.

5. **Proven at scale.** pg_trgm powers search-as-you-type on sites with millions of rows. 150K is trivial.

**Starting threshold: 0.3-0.5.** Will be tuned on real OCR output in week 3:
- Too low (<0.2): false positives (wrong product matches)
- Too high (>0.6): false negatives (unrecognized products)
- Target: maximize true matches while keeping false-positive rate <5% on a 20-product test set with hand-graded matches

### Why NOT embeddings (pgvector)

Embeddings are the theoretically superior approach for semantic matching (handles synonyms, abbreviations, OCR corruption). But for this project:

1. Requires an embedding model (OpenAI `text-embedding-3-small` or a local model).
2. Requires a one-time generation pipeline for 150K product embeddings.
3. Requires pgvector extension and a vector index (IVFFlat or HNSW).
4. The primary matching path is barcode-based (exact match, covers ~80% of products). The fuzzy fallback handles the remaining ~20% where OCR couldn't read the barcode. pg_trgm is sufficient for this 20% use case.

If unrecognized product rate exceeds 20% on real receipts, embeddings are the Phase 2 upgrade path.

---

## Migration Strategy

**Tool: node-pg-migrate**

**Why node-pg-migrate over alternatives:**

- **Over Prisma Migrate:** Prisma adds an ORM layer we don't need. Raw SQL queries with `pg` client are simpler for this project's query patterns (aggregations, similarity joins). Prisma's migration tool requires the full Prisma schema.
- **Over raw SQL files:** node-pg-migrate provides up/down migration tracking, a CLI for creating/running migrations, and a migration lock to prevent concurrent runs.
- **Over Drizzle:** Good option, but node-pg-migrate is more mature and the team (Ohad) has experience with raw SQL.

### Migration Files

```
migrations/
  001_initial_schema.sql     # chains, stores, products, store_prices, promotions
  002_add_insights.sql       # insights table
  003_add_scan_sessions.sql  # scan_sessions table
  004_add_analytics.sql      # analytics_events table
  005_add_trigram.sql        # CREATE EXTENSION pg_trgm + GIN index
```

---

## Expected Dataset Size

| Table | Rows | Estimated Size | Index Size |
|-------|------|---------------|------------|
| chains | 32 | <1 KB | <1 KB |
| stores | ~2,300 | ~500 KB | ~200 KB |
| products | ~150,000 | ~75 MB | B-tree: ~15 MB, GIN trigram: ~45 MB |
| store_prices | ~13,400,000 | ~2.1 GB | ~500 MB (3 indexes) |
| promotions | ~500,000 | ~200 MB | ~50 MB |
| insights | ~50 | <100 KB | <1 KB |
| scan_sessions | <1,000 (ephemeral) | <1 MB | <1 KB |
| analytics_events | ~10,000/month | ~5 MB/month | ~1 MB/month |
| **Total** | | **~2.7 GB data + ~600 MB indexes** | |

Railway Pro plan supports up to 50 GB. The full dataset fits comfortably with room for growth.

If starting with top 6 chains only (Shufersal, Rami Levy, Victory, Osher Ad, Yochananof, Tiv Taam), the dataset shrinks to ~1.5 GB.

---

## Key Query Patterns

### 1. Barcode lookup (primary match)

```sql
-- Find cheapest price for a product across all chains (latest snapshot)
SELECT s.name AS store_name, c.hebrew_name AS chain_name, sp.price, sp.unit_price
FROM store_prices sp
JOIN stores s ON s.id = sp.store_id
JOIN chains c ON c.id = s.chain_id
WHERE sp.product_id = (SELECT id FROM products WHERE item_code = $1)
  AND sp.snapshot_date = $2
ORDER BY sp.price ASC
LIMIT 10;
```

**Expected latency:** <5ms (B-tree index on `products.item_code`, composite index on `store_prices(product_id, snapshot_date)`).

### 2. Fuzzy name match (fallback)

```sql
-- Find products with similar names to OCR output
SELECT id, item_code, item_name, similarity(item_name, $1) AS sim
FROM products
WHERE item_name % $1    -- Uses GIN trigram index, respects pg_trgm.similarity_threshold
ORDER BY sim DESC
LIMIT 5;
```

**Expected latency:** <50ms with GIN index across 150K products.

### 3. Full receipt comparison (batch)

```sql
-- Given a list of product IDs, find cheapest prices across all chains
SELECT p.item_code, p.item_name, c.hebrew_name AS chain_name, s.city,
       MIN(sp.price) AS cheapest_price
FROM store_prices sp
JOIN stores s ON s.id = sp.store_id
JOIN chains c ON c.id = s.chain_id
JOIN products p ON p.id = sp.product_id
WHERE sp.product_id = ANY($1::int[])
  AND sp.snapshot_date = $2
GROUP BY p.item_code, p.item_name, c.hebrew_name, s.city
ORDER BY p.item_code, cheapest_price ASC;
```

**Expected latency:** <200ms for a 14-product receipt (the OCR call at 1-2s is the bottleneck, not the DB).

### 4. Effective price with promotion integration

Per spec section 2.3, the effective price is `MIN(base price, promo price)`. The comparison query joins with the `promotions` table to find the cheapest effective price:

```sql
-- Find cheapest effective price for a product across all chains (latest snapshot)
-- Considers both base shelf price and active promotional prices
SELECT s.name AS store_name, c.hebrew_name AS chain_name,
       LEAST(sp.price, COALESCE(promo.discounted_price, sp.price)) AS effective_price
FROM store_prices sp
JOIN stores s ON s.id = sp.store_id
JOIN chains c ON c.id = s.chain_id
LEFT JOIN promotions promo
  ON promo.store_id = sp.store_id
  AND promo.product_id = sp.product_id
  AND promo.snapshot_date = sp.snapshot_date
  AND promo.min_qty = 1                              -- Only single-item promos
  AND promo.start_date <= CURRENT_DATE
  AND (promo.end_date IS NULL OR promo.end_date >= CURRENT_DATE)
WHERE sp.product_id = (SELECT id FROM products WHERE item_code = $1)
  AND sp.snapshot_date = $2
ORDER BY effective_price ASC
LIMIT 10;
```

**Legacy quirk — bundle pricing:** The `promotions.discounted_price` field is often a bundle price (e.g., "3 for 20 NIS"), not a per-item price. When `discount_type = 'bundle'` and `min_qty > 1`, the per-item effective price is `discounted_price / min_qty`. The query above filters `min_qty = 1` to avoid this complexity in v1.

**Flag for week 3 implementation:** The bundle-price-to-per-item conversion needs careful handling during the import and query layers. This is a known data quality issue from the legacy project. During week 3, validate promo data for the top 6 chains and decide whether to:
1. Exclude bundle promos entirely (simplest, loses some savings data)
2. Compute per-item price for bundles where `min_qty` is known and `discount_type = 'bundle'`

---

## Acceptance Criteria

- [ ] All tables created via migrations, runnable with `npx node-pg-migrate up`
- [ ] `pg_trgm` extension enabled and GIN index on `products.item_name` exists
- [ ] Barcode lookup returns results in <5ms (benchmarked with `EXPLAIN ANALYZE`)
- [ ] Fuzzy name match returns results in <50ms across 150K products
- [ ] Full receipt comparison (14 products) completes in <200ms
- [ ] `scan_sessions` cleanup query works (`DELETE WHERE expires_at < NOW()`)
- [ ] Seed data (20 products, 4 chains, 100 prices, 10 insights) loads successfully
- [ ] Fuzzy matching false-positive rate <5% on a 20-product test set with hand-graded matches
- [ ] Schema matches legacy `price-analysis-trends` schema for `chains`, `stores`, `products`, `store_prices`, `promotions` (column names, types, constraints)
