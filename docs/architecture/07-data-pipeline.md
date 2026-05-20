# 07 — Data Pipeline

**Parent:** [00-overview.md](./00-overview.md)

---

## Overview

The price database is a **one-time static snapshot** imported manually in week 3. No scheduled scraping, no live updates. The import is a Node script run locally (or via Railway CLI) against the Railway Postgres instance.

---

## Data Sources

### 1. Government Portal (Primary reference)

**URL:** `https://www.gov.il/he/pages/cpfta_prices_regulations`

This is the Price Transparency Law (2015) regulation page. It links to each chain's individual data publication portal. All 32 chains are legally required to publish daily price files in XML format.

### 2. Chain-Specific Portals

| Chain | Portal URL | Format | Notes |
|-------|-----------|--------|-------|
| Shufersal | `https://prices.shufersal.co.il/` | GZ → XML | Best documented. Portal HTML is RTL-ordered. |
| Rami Levy | Chain-specific URL (from gov.il directory) | GZ → XML | Similar XML schema to Shufersal. |
| Victory | Chain-specific URL | GZ → XML | |
| Osher Ad | Chain-specific URL | GZ → XML | |
| Yochananof | Chain-specific URL | GZ → XML | |
| Tiv Taam | Chain-specific URL | GZ → XML | |
| Other 26 chains | From gov.il directory | GZ → XML | Deferred — import top 6 first, add others if time permits. |

### 3. Kaggle Dataset (Alternative source)

**URL:** `https://www.kaggle.com/datasets/erlichsefi/israeli-supermarkets-2024`

- Daily-versioned CSV snapshots of all Israeli chains
- ~1.2 GB per version
- Columns: lowercase, no underscores (`storeid`, `itemcode`, `itemprice`, etc.)
- Covers all 32 chains in a single download
- Maintained by Erlich Sefi (community contributor)

**Trade-off: Portal XML vs. Kaggle CSV:**

| Aspect | Portal XML | Kaggle CSV |
|--------|-----------|------------|
| Freshness | Same-day | Daily (but version may lag 1-2 days) |
| Coverage | Per-chain (must scrape 32 portals) | All chains in one download |
| Format | XML (well-structured, validated) | CSV (lowercase columns, quirky formatting) |
| Reliability | Official, mandated by law | Community-maintained, may stop at any time |
| Effort | Higher (scrape each portal) | Lower (single download) |

**Recommendation:** Start with Kaggle CSV (faster to import, all chains at once). Fall back to portal XML if Kaggle data is stale or has quality issues.

**Freshness threshold:** If the Kaggle dataset version is more than 7 days old (based on the `snapshot_date` in the most recent price records), prefer the live portal XML for that chain. The import script should check the Kaggle dataset's last-modified date before importing and log a warning if it exceeds 7 days. For chains where Kaggle data is stale, download fresh XML from the chain's portal instead.

---

## Import Script

### Location

```
scripts/
  import-prices.ts     # Main import script
  load-insights.ts     # Insight bank loader
  seed-fixtures.ts     # Seed data for frontend mocks
```

### `scripts/import-prices.ts`

One-shot import script. Run manually in week 3, not scheduled.

**Steps:**

1. **Download** Kaggle dataset (or portal XML files)
2. **Parse** CSV/XML files per chain:
   - Store files: extract `store_id`, `store_name`, `city`, `address`, `store_type`
   - Price files: extract `item_code`, `item_name`, `manufacturer`, `price`, `unit_price`
   - Promo files: extract `item_code`, `promo_description`, `discounted_price`, `start_date`, `end_date`
3. **Normalize** across chains:
   - Column names: map chain-specific column names to unified schema
   - Encoding: handle UTF-8 and Windows-1255 (common in older chain exports)
   - Store IDs: strip zero-padding (`001` -> `1`)
   - Continuation rows: propagate `store_id` from previous row when empty
   - Barcode validation: verify EAN-13 checksum digit
4. **Upsert** to Postgres:
   - Chains: `INSERT ... ON CONFLICT (name) DO UPDATE`
   - Stores: `INSERT ... ON CONFLICT (chain_id, external_store_id) DO UPDATE`
   - Products: `INSERT ... ON CONFLICT (item_code) DO UPDATE`
   - Store prices: `INSERT ... ON CONFLICT (store_id, product_id, snapshot_date) DO UPDATE`
   - Promotions: `INSERT ... ON CONFLICT (store_id, product_id, snapshot_date, promo_description) DO UPDATE`
5. **Build indexes** (if dropped before import for speed):
   - `CREATE EXTENSION IF NOT EXISTS pg_trgm;`
   - `CREATE INDEX ... ON products USING GIN (item_name gin_trgm_ops);`
6. **Report** import statistics:
   - Chains imported: count
   - Stores imported: count
   - Products imported: count
   - Price records imported: count
   - Promo records imported: count
   - Duration: total time
   - Errors: count + sample of failed rows

### Performance Optimization

For 13.4M price records:

- **Batch inserts:** 1000 rows per `INSERT` statement (parameterized)
- **Disable indexes during import:** Drop non-critical indexes, import, rebuild. Reduces insert time by ~50%.
- **Use COPY command:** For Kaggle CSV, `COPY ... FROM STDIN` is 5-10x faster than individual INSERTs. Requires pre-processing CSV to match schema column order.
- **Connection pooling:** Single connection (import is sequential, not concurrent).
- **Expected duration:** 2-4 hours for full dataset. Top 6 chains: ~1-2 hours.

---

## Normalization Across 32 Chains

### Column Name Variations

| Unified Column | Shufersal (Portal XML) | Kaggle CSV | Other Chains |
|---------------|----------------------|------------|-------------|
| `item_code` | `ItemCode` | `itemcode` | `barcode`, `product_code` |
| `item_name` | `ItemName` | `itemname` | `product_name`, `item_desc` |
| `price` | `ItemPrice` | `itemprice` | `unit_price`, `shelf_price` |
| `store_id` | `StoreId` | `storeid` | `store_number`, `branch_id` |
| `chain_name` | (from filename) | (from filename) | (from directory or filename) |

The import script uses a per-chain column mapping configuration:

```typescript
const CHAIN_MAPPINGS: Record<string, ColumnMapping> = {
  shufersal: { itemCode: 'itemcode', itemName: 'itemname', price: 'itemprice', storeId: 'storeid' },
  ramilevi:  { itemCode: 'itemcode', itemName: 'itemname', price: 'itemprice', storeId: 'storeid' },
  // ... per-chain overrides where columns differ
};
```

### Encoding Handling

```typescript
// Detect and convert encoding
function normalizeEncoding(buffer: Buffer): string {
  // Check for UTF-8 BOM
  if (buffer[0] === 0xEF && buffer[1] === 0xBB && buffer[2] === 0xBF) {
    return buffer.toString('utf-8');
  }
  // Try UTF-8 first, fall back to Windows-1255 (Hebrew legacy encoding)
  try {
    const text = buffer.toString('utf-8');
    if (text.includes('�')) throw new Error('Invalid UTF-8');
    return text;
  } catch {
    return iconv.decode(buffer, 'windows-1255');
  }
}
```

### Zero-Padded Store IDs

```typescript
// Normalize: "001" -> "1", "042" -> "42"
function normalizeStoreId(id: string): string {
  return String(parseInt(id, 10));
}
```

### Continuation Rows

Kaggle CSV uses "continuation rows" where an empty `storeid` means the product belongs to the same store as the previous row:

```typescript
let currentStoreId = '';
for (const row of csvRows) {
  if (row.storeid && row.storeid.trim() !== '') {
    currentStoreId = normalizeStoreId(row.storeid);
  }
  // Use currentStoreId for this row
}
```

---

## EAN-13 Barcode Handling

### Validation

```typescript
function isValidEAN13(code: string): boolean {
  if (code.length !== 13 || !/^\d{13}$/.test(code)) return false;
  const digits = code.split('').map(Number);
  const checksum = digits.slice(0, 12).reduce((sum, d, i) =>
    sum + d * (i % 2 === 0 ? 1 : 3), 0);
  return (10 - (checksum % 10)) % 10 === digits[12];
}
```

### Israeli Products

Israeli products use the `729` prefix (GS1 country code for Israel). Private-label products (store brands) use chain-specific barcodes that may not follow EAN-13:

| Barcode Type | Example | Cross-chain? |
|-------------|---------|-------------|
| Standard EAN-13 (`729...`) | `7290000123456` | Yes — same barcode at all chains |
| Private label (Shufersal) | `7290172900XXX` | No — Shufersal-specific |
| Private label (Rami Levy) | Chain-specific prefix | No — Rami Levy-specific |
| Internal codes | `2XXXXXXXXXXXX` | No — store-specific weighted items |

**Handling:** Private-label products are matched by `chain_id + item_code` composite lookup. Standard EAN-13 products are matched by `item_code` alone across all chains. Internal codes (prefix `2`) are flagged as unrecognized.

---

## Insight Bank Loader

### `scripts/load-insights.ts`

Loads the client-provided insight bank (~50 rows) from a CSV or JSON file.

**Template format (provided to client):**

```csv
product_name,barcode,category,insight_text,reason_category
"קורנפלקס תלמה 750ג׳","7290000123456","imported goods","למה זה ככה? כי בישראל יש יבואן בלעדי...","מונופול ייבוא"
```

**Fields:**

| Field | Required | Description |
|-------|----------|-------------|
| `product_name` | Yes | Hebrew product name for display |
| `barcode` | No | EAN-13 barcode. If provided, insight is matched by barcode. If not, matched by product name similarity. |
| `category` | Yes | Product category (e.g., "dairy", "toiletries") |
| `insight_text` | Yes | Hebrew editorial commentary (Meital voice, written by client) |
| `reason_category` | Yes | Classification (e.g., "import monopoly", "Standards Institute") |

**Import process:**

1. Read CSV/JSON file
2. Validate: all required fields present, non-empty
3. Upsert to `insights` table: `INSERT ... ON CONFLICT (product_barcode) DO UPDATE`
4. Report: rows imported, rows skipped (validation errors)

---

## Seed Data for Frontend Mocks (Week 1-2)

### `scripts/seed-fixtures.ts`

Generates a small fixture dataset for MSW mocks during weeks 1-2 (before the real import).

**Fixture size:**

| Entity | Count | Notes |
|--------|-------|-------|
| Chains | 4 | Shufersal, Rami Levy, Victory, Osher Ad |
| Stores | 8 | 2 per chain (different cities) |
| Products | 20 | Mix of dairy, produce, toiletries, imported goods |
| Prices | 100 | ~5 price records per product (across 4 chains + multiple stores) |
| Insights | 10 | 10 products have editorial insights |

**Output:** JSON fixture files in `src/mocks/fixtures/` that MSW handlers load:

```
src/mocks/fixtures/
  scan-happy.json         # 14/20 products matched, 5 with insights
  scan-large.json         # All 20 products matched, 10 with insights
  scan-no-products.json   # Empty products array
  products.json           # Full product list for reference
  chains.json             # Chain metadata
```

The fixture data uses realistic Hebrew product names and prices from publicly available Shufersal price lists. Products chosen to cover:

- Common items (milk, bread, eggs) — no insights
- Imported items (cereal, olive oil, shampoo) — with insights about import monopolies
- Private-label items — matched by chain-specific barcode
- OCR-degraded names — for testing fuzzy match display

---

## Quirks Reference

From `price-analysis-trends/README.md` and development experience:

| Quirk | Impact | Handling |
|-------|--------|----------|
| Kaggle CSV columns are lowercase without underscores | Parser must map `itemcode` -> `item_code` | Column mapping config per chain |
| Continuation rows (empty `storeid`) | Missing store assignment if not handled | Propagate `currentStoreId` forward |
| Store ID zero-padding | `001` in price file vs `1` in store file -> join failure | `parseInt()` normalization |
| Portal HTML is RTL ordered | Download link is `td[0]`, filename is `td[6]` | RTL-aware selector (for portal scraper only) |
| Promo `discountedprice` is bundle/deal price | Cannot be used as effective per-item price | Store promo data separately, use base price for comparison |
| Windows-1255 encoding | Hebrew characters appear as garbage | Encoding detection + `iconv-lite` fallback |
| `price_update_date` vs `snapshot_date` | `price_update_date` = when chain changed price; `snapshot_date` = when we imported | Use `snapshot_date` for our queries; `price_update_date` for trend analysis (Phase 2) |

---

## Acceptance Criteria

- [ ] Full scrape + import completes within 4 hours (6 chains) or 8 hours (32 chains)
- [ ] Row counts within 5% of expected:
  - Chains: 6 (or 32)
  - Stores: ~800 (6 chains) or ~2,300 (32 chains)
  - Products: ~100,000 (6 chains) or ~150,000 (32 chains)
  - Prices: ~8M (6 chains) or ~13.4M (32 chains)
- [ ] Sample price queries return correct cheapest store for 10 known barcodes (manually verified)
- [ ] EAN-13 checksum validation catches invalid barcodes
- [ ] Windows-1255 encoded files are correctly decoded
- [ ] Continuation rows are correctly assigned to the right store
- [ ] Zero-padded store IDs are normalized (`001` -> `1`)
- [ ] Insight bank loads all ~50 rows with correct barcode/category matching
- [ ] Seed fixtures (20 products) generate valid JSON for MSW mocks
- [ ] Import script can be re-run idempotently (upsert, not duplicate)
