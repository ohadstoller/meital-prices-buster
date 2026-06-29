import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const webRoot = process.cwd();
const migrationSql = readFileSync(
  path.join(webRoot, "db/migrations/001_phase1a_schema.sql"),
  "utf8",
);
const upcaMigrationSql = readFileSync(
  path.join(webRoot, "db/migrations/002_add_global_upca_barcode_kind.sql"),
  "utf8",
);
const broadMatchingMigrationSql = readFileSync(
  path.join(webRoot, "db/migrations/004_match_keys_promos_effective_prices.sql"),
  "utf8",
);
const inactiveAliasLookupMigrationSql = readFileSync(
  path.join(webRoot, "db/migrations/005_inactive_product_alias_lookup.sql"),
  "utf8",
);
const fourDigitShortCodeMigrationSql = readFileSync(
  path.join(webRoot, "db/migrations/006_allow_four_digit_chain_short_codes.sql"),
  "utf8",
);
const suffixLengthFixMigrationSql = readFileSync(
  path.join(webRoot, "db/migrations/007_fix_chain_short_code_suffix_length_check.sql"),
  "utf8",
);
const storeComparisonExclusionsMigrationSql = readFileSync(
  path.join(webRoot, "db/migrations/008_store_comparison_exclusions.sql"),
  "utf8",
);
const runnerScript = readFileSync(path.join(webRoot, "scripts/db/migrate.mjs"), "utf8");
const verifierScript = readFileSync(path.join(webRoot, "scripts/db/verify-schema.mjs"), "utf8");

const applicationTables = [
  "chains",
  "stores",
  "import_snapshots",
  "staging_price_rows",
  "source_products",
  "canonical_products",
  "product_aliases",
  "store_prices",
  "promotions",
  "product_match_candidates",
  "insights",
  "scan_sessions",
  "analytics_events",
];

const requiredIndexes = [
  "idx_stores_chain",
  "idx_stores_city",
  "idx_import_snapshots_date",
  "idx_import_snapshots_status",
  "idx_staging_import",
  "idx_staging_chain_store",
  "idx_source_products_chain_code",
  "idx_source_products_barcode_kind",
  "idx_source_products_norm_trgm",
  "idx_canonical_products_category",
  "idx_canonical_products_norm_trgm",
  "idx_product_aliases_canonical",
  "uniq_active_alias_source",
  "idx_product_aliases_norm",
  "idx_product_aliases_norm_trgm",
  "idx_store_prices_source_snapshot",
  "idx_store_prices_canonical_snapshot",
  "idx_store_prices_store_snapshot",
  "idx_promotions_canonical",
  "idx_promotions_source",
  "idx_match_candidates_decision",
  "idx_match_candidates_score",
  "idx_insights_canonical",
  "idx_insights_barcode",
  "idx_insights_category",
  "idx_scan_sessions_expires",
  "idx_analytics_events_name",
  "idx_analytics_events_created",
];

function tableDefinition(tableName: string) {
  const match = migrationSql.match(
    new RegExp(`CREATE TABLE ${tableName} \\(([\\s\\S]*?)\\n\\);`, "iu"),
  );

  if (!match?.[1]) {
    throw new Error(`Missing table definition for ${tableName}.`);
  }

  return match[1];
}

describe("Phase 1a database migration", () => {
  it("creates the required extensions, ledger, and active application tables", () => {
    expect(migrationSql).toMatch(/CREATE EXTENSION IF NOT EXISTS pg_trgm;/iu);
    expect(migrationSql).toMatch(/CREATE EXTENSION IF NOT EXISTS pgcrypto;/iu);
    expect(migrationSql).toMatch(/CREATE TABLE IF NOT EXISTS schema_migrations/iu);

    for (const table of applicationTables) {
      expect(migrationSql).toMatch(new RegExp(`CREATE TABLE ${table} \\(`, "iu"));
    }
  });

  it("keeps source product identity chain-scoped", () => {
    const sourceProductsTable = tableDefinition("source_products");

    expect(sourceProductsTable).toMatch(/UNIQUE\(chain_id,\s*source_item_code\)/iu);
    expect(sourceProductsTable).not.toMatch(/UNIQUE\s*\(\s*source_item_code\s*\)/iu);
    expect(migrationSql).not.toMatch(/\bCREATE TABLE\s+products\b/iu);
    expect(migrationSql).not.toMatch(/\bproducts\.item_code\b/iu);
  });

  it("creates the required constraint and trigram index surface", () => {
    for (const indexName of requiredIndexes) {
      expect(migrationSql).toMatch(new RegExp(`\\b${indexName}\\b`, "iu"));
    }

    expect(migrationSql).toMatch(
      /CREATE UNIQUE INDEX uniq_active_alias_source[\s\S]*ON product_aliases\(source_product_id\)[\s\S]*WHERE active = true AND source_product_id IS NOT NULL;/iu,
    );
    expect(migrationSql).toMatch(/USING GIN \(normalized_name gin_trgm_ops\)/iu);
    expect(migrationSql).toMatch(/USING GIN \(normalized_alias gin_trgm_ops\)/iu);
  });

  it("enforces conservative numeric and enum-like checks in SQL", () => {
    expect(tableDefinition("product_aliases")).toMatch(
      /confidence\s+NUMERIC\(5,4\)\s+NOT NULL CHECK \(confidence >= 0 AND confidence <= 1\)/iu,
    );
    expect(tableDefinition("source_products")).toMatch(
      /quantity_value\s+NUMERIC\(10,3\) CHECK \(quantity_value IS NULL OR quantity_value > 0\)/iu,
    );
    expect(tableDefinition("source_products")).toMatch(
      /pack_count\s+INTEGER CHECK \(pack_count IS NULL OR pack_count > 0\)/iu,
    );
    expect(tableDefinition("staging_price_rows")).toMatch(
      /item_price\s+NUMERIC\(10,2\) CHECK \(item_price IS NULL OR item_price >= 0\)/iu,
    );
    expect(tableDefinition("store_prices")).toMatch(
      /price\s+NUMERIC\(10,2\) CHECK \(price IS NULL OR price >= 0\)/iu,
    );
    expect(tableDefinition("product_match_candidates")).toMatch(
      /decision\s+VARCHAR\(30\) NOT NULL DEFAULT 'pending'\s+CHECK \(decision IN \('pending', 'accepted', 'rejected', 'needs_manual_review'\)\)/iu,
    );
  });

  it("defines expiring scan sessions backed by pgcrypto UUIDs", () => {
    const scanSessionsTable = tableDefinition("scan_sessions");

    expect(scanSessionsTable).toMatch(/id\s+UUID PRIMARY KEY DEFAULT gen_random_uuid\(\)/iu);
    expect(scanSessionsTable).toMatch(
      /expires_at\s+TIMESTAMPTZ NOT NULL DEFAULT \(now\(\) \+ INTERVAL '30 minutes'\)/iu,
    );
    expect(migrationSql).toMatch(/CREATE INDEX idx_scan_sessions_expires ON scan_sessions\(expires_at\);/iu);
  });

  it("wires auditable migration and verification tooling", () => {
    expect(runnerScript).toContain('createHash("sha256")');
    expect(runnerScript).toContain('const LEDGER_TABLE = "schema_migrations"');
    expect(runnerScript).toContain("Duplicate migration id");
    expect(runnerScript).toContain("different checksum");
    expect(runnerScript).toContain("ALLOW_DB_RESET");
    expect(runnerScript).toContain("testOnly");
    expect(runnerScript).toContain("pg_advisory_lock");
    expect(runnerScript).toContain("pg_advisory_unlock");
    expect(runnerScript).toContain('await client.query("BEGIN")');
    expect(runnerScript).toContain('await client.query("COMMIT")');
    expect(runnerScript).toContain('await client.query("ROLLBACK")');
    expect(runnerScript).not.toContain("GRANT ALL ON SCHEMA public TO public");
    expect(runnerScript).toMatch(/testOnly \? process\.env\.TEST_DATABASE_URL : process\.env\.TEST_DATABASE_URL \?\? process\.env\.DATABASE_URL/u);

    expect(verifierScript).toContain("verifyExtensions");
    expect(verifierScript).toContain("verifyConstraints");
    expect(verifierScript).toContain("002_add_global_upca_barcode_kind");
    expect(verifierScript).toContain("004_match_keys_promos_effective_prices");
    expect(verifierScript).toContain("005_inactive_product_alias_lookup");
    expect(verifierScript).toContain("006_allow_four_digit_chain_short_codes");
    expect(verifierScript).toContain("007_fix_chain_short_code_suffix_length_check");
    expect(verifierScript).toContain("008_store_comparison_exclusions");
    expect(verifierScript).toContain("884912129512");
    expect(verifierScript).toContain("global_upca");
    expect(verifierScript).toContain("gin_trgm_ops");
    expect(verifierScript).toContain("uniq_active_alias_source");
    expect(verifierScript).toContain("idx_product_aliases_inactive_norm_type_method");
    expect(runnerScript).toContain("DATABASE_SSL_INSECURE");
    expect(verifierScript).toContain("DATABASE_SSL_INSECURE");
    expect(runnerScript).toContain("rejectUnauthorized: !insecure");
    expect(verifierScript).toContain("rejectUnauthorized: !insecure");
  });

  it("keeps the UPC-A barcode-kind migration conservative and additive", () => {
    expect(upcaMigrationSql).toMatch(
      /ALTER TABLE source_products\s+DROP CONSTRAINT IF EXISTS source_products_barcode_kind_check;/iu,
    );
    expect(upcaMigrationSql).toMatch(
      /ALTER TABLE source_products\s+ADD CONSTRAINT source_products_barcode_kind_check/iu,
    );

    for (const barcodeKind of [
      "global_ean13",
      "global_upca",
      "chain_private",
      "weighted_internal",
      "invalid",
      "unknown",
    ]) {
      expect(upcaMigrationSql).toContain(`'${barcodeKind}'`);
    }

    expect(upcaMigrationSql).not.toMatch(/\bINSERT\b/iu);
    expect(upcaMigrationSql).not.toMatch(/\bUPDATE\b/iu);
    expect(upcaMigrationSql).not.toMatch(/\bDELETE\b/iu);
  });

  it("keeps broad matching and promo pricing schema additive", () => {
    expect(broadMatchingMigrationSql).toMatch(/ALTER TABLE source_products\s+ADD COLUMN IF NOT EXISTS match_key TEXT/iu);
    expect(broadMatchingMigrationSql).toMatch(/ALTER TABLE canonical_products\s+ADD COLUMN IF NOT EXISTS match_key TEXT/iu);
    expect(broadMatchingMigrationSql).toMatch(/CREATE TABLE IF NOT EXISTS staging_promo_rows/iu);
    expect(broadMatchingMigrationSql).toMatch(/CREATE TABLE IF NOT EXISTS effective_store_prices/iu);
    expect(broadMatchingMigrationSql).toContain("idx_source_products_match_key");
    expect(broadMatchingMigrationSql).toContain("idx_source_products_match_tokens_gin");
    expect(broadMatchingMigrationSql).toContain("idx_effective_store_prices_source");
    expect(broadMatchingMigrationSql).toContain("uniq_active_chain_short_code_candidate");
    expect(broadMatchingMigrationSql).toContain("ADD COLUMN IF NOT EXISTS import_snapshot_id");
    expect(broadMatchingMigrationSql).not.toMatch(/\bDROP TABLE\b/iu);
    expect(broadMatchingMigrationSql).not.toMatch(/\bDELETE FROM\b/iu);
  });

  it("indexes inactive aliases used by safe exact-code import joins", () => {
    expect(inactiveAliasLookupMigrationSql).toMatch(
      /CREATE INDEX IF NOT EXISTS idx_product_aliases_inactive_norm_type_method/iu,
    );
    expect(inactiveAliasLookupMigrationSql).toMatch(
      /ON product_aliases\(normalized_alias,\s*alias_type,\s*alias_creation_method\)/iu,
    );
    expect(inactiveAliasLookupMigrationSql).toMatch(/WHERE active = false/iu);
    expect(inactiveAliasLookupMigrationSql).not.toMatch(/\bUPDATE\b|\bDELETE\b|\bDROP\b/iu);
  });

  it("allows guarded four-digit chain short-code candidates", () => {
    expect(fourDigitShortCodeMigrationSql).toMatch(
      /CHECK \(short_code ~ '\^\[0-9\]\{4,7\}\$'\)/iu,
    );
    expect(fourDigitShortCodeMigrationSql).toMatch(
      /CHECK \(suffix_length BETWEEN 4 AND 7 AND suffix_length = length\(short_code\)\)/iu,
    );
    expect(fourDigitShortCodeMigrationSql).not.toMatch(/\bDROP TABLE\b/iu);
    expect(fourDigitShortCodeMigrationSql).not.toMatch(/\bDELETE FROM\b/iu);
  });

  it("replaces the legacy suffix-length check for four-digit short codes", () => {
    expect(suffixLengthFixMigrationSql).toMatch(/DROP CONSTRAINT %I/iu);
    expect(suffixLengthFixMigrationSql).toMatch(
      /CHECK \(suffix_length BETWEEN 4 AND 7 AND suffix_length = length\(short_code\)\)/iu,
    );
    expect(suffixLengthFixMigrationSql).not.toMatch(/\bDROP TABLE\b/iu);
    expect(suffixLengthFixMigrationSql).not.toMatch(/\bDELETE FROM\b/iu);
  });

  it("keeps store comparison exclusions additive and auditable", () => {
    expect(storeComparisonExclusionsMigrationSql).toMatch(
      /CREATE TABLE IF NOT EXISTS store_comparison_exclusions/iu,
    );
    expect(storeComparisonExclusionsMigrationSql).toMatch(
      /store_id\s+INTEGER NOT NULL REFERENCES stores\(id\) ON DELETE CASCADE/iu,
    );
    expect(storeComparisonExclusionsMigrationSql).toMatch(
      /reason\s+VARCHAR\(80\) NOT NULL CHECK \(reason IN \('tax_free_eilat'\)\)/iu,
    );
    expect(storeComparisonExclusionsMigrationSql).toMatch(
      /evidence\s+JSONB NOT NULL DEFAULT '\{\}'::jsonb/iu,
    );
    expect(storeComparisonExclusionsMigrationSql).toMatch(
      /UNIQUE\(store_id,\s*reason\)/iu,
    );
    expect(storeComparisonExclusionsMigrationSql).toContain(
      "idx_store_comparison_exclusions_store_active",
    );
    expect(storeComparisonExclusionsMigrationSql).toContain(
      "idx_store_comparison_exclusions_reason_active",
    );
    expect(storeComparisonExclusionsMigrationSql).not.toMatch(/\bDROP TABLE\b/iu);
    expect(storeComparisonExclusionsMigrationSql).not.toMatch(/\bDELETE FROM\b/iu);
  });
});
