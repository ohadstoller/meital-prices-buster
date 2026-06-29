import pg from "pg";

const { Client } = pg;

const APPLICATION_TABLES = [
  "chains",
  "stores",
  "store_comparison_exclusions",
  "import_snapshots",
  "staging_price_rows",
  "staging_promo_rows",
  "source_products",
  "canonical_products",
  "product_aliases",
  "store_prices",
  "effective_store_prices",
  "promotions",
  "chain_short_code_candidates",
  "product_match_candidates",
  "insights",
  "scan_sessions",
  "analytics_events",
];

const REQUIRED_INDEXES = [
  "idx_stores_chain",
  "idx_stores_city",
  "idx_store_comparison_exclusions_store_active",
  "idx_store_comparison_exclusions_reason_active",
  "idx_import_snapshots_date",
  "idx_import_snapshots_status",
  "idx_staging_import",
  "idx_staging_chain_store",
  "idx_source_products_chain_code",
  "idx_source_products_barcode_kind",
  "idx_source_products_match_key",
  "idx_source_products_match_tokens_gin",
  "idx_source_products_norm_trgm",
  "idx_canonical_products_category",
  "idx_canonical_products_match_key",
  "idx_canonical_products_match_tokens_gin",
  "idx_canonical_products_norm_trgm",
  "idx_product_aliases_canonical",
  "uniq_active_alias_source",
  "idx_product_aliases_norm",
  "idx_product_aliases_norm_trgm",
  "idx_product_aliases_inactive_norm_type_method",
  "idx_store_prices_source_snapshot",
  "idx_store_prices_canonical_snapshot",
  "idx_store_prices_store_snapshot",
  "idx_effective_store_prices_source",
  "idx_effective_store_prices_canonical",
  "idx_effective_store_prices_store_snapshot",
  "idx_effective_store_prices_promo_status",
  "idx_effective_store_prices_promo_row",
  "idx_promotions_canonical",
  "idx_promotions_source",
  "idx_staging_promo_import",
  "idx_staging_promo_chain_store_item",
  "idx_staging_promo_active_dates",
  "idx_staging_promo_promotion_id",
  "idx_staging_promo_status",
  "idx_chain_short_code_candidates_lookup",
  "idx_chain_short_code_candidates_source",
  "idx_chain_short_code_candidates_canonical",
  "idx_chain_short_code_candidates_global_code",
  "uniq_active_chain_short_code_candidate",
  "idx_match_candidates_decision",
  "idx_match_candidates_score",
  "idx_insights_canonical",
  "idx_insights_barcode",
  "idx_insights_category",
  "uniq_insights_source_key",
  "idx_insights_active",
  "idx_insights_normalized_product_name",
  "idx_scan_sessions_expires",
  "idx_analytics_events_name",
  "idx_analytics_events_created",
];

const REQUIRED_MIGRATIONS = [
  "001_phase1a_schema",
  "002_add_global_upca_barcode_kind",
  "003_chain_short_code_candidates",
  "004_match_keys_promos_effective_prices",
  "005_inactive_product_alias_lookup",
  "006_allow_four_digit_chain_short_codes",
  "007_fix_chain_short_code_suffix_length_check",
  "008_store_comparison_exclusions",
  "009_insight_import_metadata",
];

function databaseUrl() {
  const url = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL;
  if (!url) {
    throw new Error("Set TEST_DATABASE_URL or DATABASE_URL before verifying the database schema.");
  }
  return url;
}

function pgSslConfig() {
  const sslMode = process.env.PGSSLMODE;
  const insecure = process.env.DATABASE_SSL_INSECURE === "true";
  const sslRequested =
    insecure ||
    process.env.DATABASE_SSL === "true" ||
    sslMode === "require" ||
    sslMode === "verify-ca" ||
    sslMode === "verify-full";

  if (!sslRequested) {
    return undefined;
  }

  const ca = process.env.DATABASE_SSL_CA?.replace(/\\n/gu, "\n");
  return {
    ...(ca ? { ca } : {}),
    rejectUnauthorized: !insecure,
  };
}

function createClient() {
  return new Client({
    connectionString: databaseUrl(),
    ssl: pgSslConfig(),
  });
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

async function queryValue(client, sql, params = []) {
  const result = await client.query(sql, params);
  return result.rows[0] ? Object.values(result.rows[0])[0] : undefined;
}

async function verifyExtensions(client) {
  for (const extension of ["pg_trgm", "pgcrypto"]) {
    const exists = await queryValue(
      client,
      "SELECT EXISTS (SELECT 1 FROM pg_extension WHERE extname = $1)",
      [extension],
    );
    assert(exists, `Missing extension: ${extension}`);
  }
}

async function verifyTables(client) {
  for (const table of ["schema_migrations", ...APPLICATION_TABLES]) {
    const exists = await queryValue(client, "SELECT to_regclass($1) IS NOT NULL", [`public.${table}`]);
    assert(exists, `Missing table: ${table}`);
  }
}

async function verifyIndexes(client) {
  const result = await client.query(
    "SELECT indexname, indexdef FROM pg_indexes WHERE schemaname = 'public'",
  );
  const indexes = new Map(result.rows.map((row) => [row.indexname, row.indexdef]));

  for (const index of REQUIRED_INDEXES) {
    assert(indexes.has(index), `Missing index: ${index}`);
  }

  for (const index of [
    "idx_source_products_norm_trgm",
    "idx_product_aliases_norm_trgm",
    "idx_canonical_products_norm_trgm",
    "idx_insights_normalized_product_name",
  ]) {
    const indexDefinition = String(indexes.get(index) ?? "").toLowerCase();
    assert(
      indexDefinition.includes("using gin") && indexDefinition.includes("gin_trgm_ops"),
      `${index} must use GIN trigram indexing.`,
    );
  }

  const activeAliasIndex = await client.query(`
    SELECT
      index_meta.indisunique AS is_unique,
      pg_get_expr(index_meta.indpred, index_meta.indrelid) AS predicate
    FROM pg_index index_meta
    JOIN pg_class index_class ON index_class.oid = index_meta.indexrelid
    JOIN pg_namespace index_namespace ON index_namespace.oid = index_class.relnamespace
    WHERE index_namespace.nspname = 'public'
      AND index_class.relname = 'uniq_active_alias_source'
  `);

  assert(activeAliasIndex.rowCount === 1, "uniq_active_alias_source index metadata must exist.");
  const partialPredicate = String(activeAliasIndex.rows[0].predicate ?? "")
    .replace(/\s+/gu, " ")
    .toLowerCase();
  assert(
    activeAliasIndex.rows[0].is_unique === true &&
      partialPredicate.includes("source_product_id is not null") &&
      (partialPredicate.includes("active = true") || partialPredicate.includes("active")),
    "uniq_active_alias_source must be a partial index on active source aliases.",
  );
}

async function verifyLedger(client) {
  const result = await client.query(
    "SELECT id, checksum, applied_at FROM schema_migrations WHERE id = ANY($1::text[])",
    [REQUIRED_MIGRATIONS],
  );
  const rowsById = new Map(result.rows.map((row) => [row.id, row]));

  for (const migrationId of REQUIRED_MIGRATIONS) {
    const row = rowsById.get(migrationId);
    assert(row, `schema_migrations must contain ${migrationId}.`);
    assert(row.checksum.length === 64, `${migrationId} checksum must be sha256 length.`);
    assert(row.applied_at, `${migrationId} applied_at must be recorded.`);
  }
}

async function expectViolation(client, label, sql, params = [], allowedCodes = ["23505", "23514"]) {
  const savepoint = `verify_sp_${expectViolation.counter++}`;
  await client.query(`SAVEPOINT ${savepoint}`);
  let error = null;

  try {
    await client.query(sql, params);
  } catch (caught) {
    error = caught;
  }

  await client.query(`ROLLBACK TO SAVEPOINT ${savepoint}`);
  await client.query(`RELEASE SAVEPOINT ${savepoint}`);

  assert(error, `${label}: expected a constraint violation.`);
  assert(
    allowedCodes.includes(error.code),
    `${label}: expected one of ${allowedCodes.join(", ")}, got ${error.code ?? "unknown"}.`,
  );
}
expectViolation.counter = 1;

async function verifyConstraints(client) {
  await client.query("BEGIN");
  try {
    const chainA = await queryValue(
      client,
      "INSERT INTO chains (name, hebrew_name, chain_code) VALUES ('verify-chain-a', 'רשת א', 'verify-a') RETURNING id",
    );
    const chainB = await queryValue(
      client,
      "INSERT INTO chains (name, hebrew_name, chain_code) VALUES ('verify-chain-b', 'רשת ב', 'verify-b') RETURNING id",
    );
    const storeA = await queryValue(
      client,
      "INSERT INTO stores (chain_id, external_store_id, city) VALUES ($1, 'store-a', 'Tel Aviv') RETURNING id",
      [chainA],
    );
    const snapshot = await queryValue(
      client,
      "INSERT INTO import_snapshots (source, snapshot_date, status) VALUES ('manual', CURRENT_DATE, 'completed') RETURNING id",
    );

    const sourceA = await queryValue(
      client,
      `INSERT INTO source_products
        (chain_id, source_item_code, source_item_name, normalized_name, barcode_kind, quantity_value, pack_count)
       VALUES ($1, 'same-code', 'חלב תנובה 3%', 'חלב תנובה 3%', 'global_ean13', 1, 1)
       RETURNING id`,
      [chainA],
    );
    await client.query(
      `INSERT INTO source_products
        (chain_id, source_item_code, source_item_name, normalized_name, barcode_kind)
       VALUES ($1, 'same-code', 'חלב תנובה 3%', 'חלב תנובה 3%', 'global_ean13')`,
      [chainB],
    );
    await client.query(
      `INSERT INTO source_products
        (chain_id, source_item_code, source_item_name, normalized_name, barcode_kind)
       VALUES ($1, '884912129512', 'דגני בוקר', 'דגני בוקר', 'global_upca')`,
      [chainA],
    );

    await expectViolation(
      client,
      "source_products chain-scoped uniqueness",
      `INSERT INTO source_products
        (chain_id, source_item_code, source_item_name, normalized_name)
       VALUES ($1, 'same-code', 'duplicate', 'duplicate')`,
      [chainA],
      ["23505"],
    );

    const canonical = await queryValue(
      client,
      `INSERT INTO canonical_products
        (canonical_name, normalized_name, review_status, quantity_value, pack_count)
       VALUES ('חלב תנובה 3%', 'חלב תנובה 3%', 'manual', 1, 1)
       RETURNING id`,
    );

    await client.query(
      `INSERT INTO product_aliases
        (canonical_product_id, source_product_id, alias_name, normalized_alias, alias_type, alias_creation_method, confidence)
       VALUES ($1, $2, 'חלב תנובה 3%', 'חלב תנובה 3%', 'source_name', 'manual_review', 1)`,
      [canonical, sourceA],
    );
    await client.query(
      `INSERT INTO product_aliases
        (canonical_product_id, source_product_id, alias_name, normalized_alias, alias_type, alias_creation_method, confidence, active)
       VALUES ($1, $2, 'חלב תנובה 3% inactive', 'חלב תנובה 3% inactive', 'source_name', 'manual_review', 1, false)`,
      [canonical, sourceA],
    );
    await expectViolation(
      client,
      "one active alias per source product",
      `INSERT INTO product_aliases
        (canonical_product_id, source_product_id, alias_name, normalized_alias, alias_type, alias_creation_method, confidence)
       VALUES ($1, $2, 'duplicate active', 'duplicate active', 'source_name', 'manual_review', 1)`,
      [canonical, sourceA],
      ["23505"],
    );

    await expectViolation(
      client,
      "import_snapshots source check",
      "INSERT INTO import_snapshots (source, snapshot_date) VALUES ('bad_source', CURRENT_DATE)",
    );
    await expectViolation(
      client,
      "source_products barcode_kind check",
      `INSERT INTO source_products
        (chain_id, source_item_code, source_item_name, normalized_name, barcode_kind)
       VALUES ($1, 'bad-kind', 'bad', 'bad', 'not_real')`,
      [chainA],
    );
    await expectViolation(
      client,
      "canonical_products review_status check",
      "INSERT INTO canonical_products (canonical_name, normalized_name, review_status) VALUES ('bad', 'bad', 'bad_status')",
    );
    await expectViolation(
      client,
      "product_aliases alias_type check",
      `INSERT INTO product_aliases
        (canonical_product_id, alias_name, normalized_alias, alias_type, alias_creation_method, confidence)
       VALUES ($1, 'bad', 'bad', 'bad_type', 'manual_review', 0.5)`,
      [canonical],
    );
    await expectViolation(
      client,
      "product_aliases confidence check",
      `INSERT INTO product_aliases
        (canonical_product_id, alias_name, normalized_alias, alias_type, alias_creation_method, confidence)
       VALUES ($1, 'bad', 'bad', 'manual', 'manual_review', 1.5)`,
      [canonical],
    );
    await expectViolation(
      client,
      "staging_price_rows nonnegative price check",
      `INSERT INTO staging_price_rows
        (import_snapshot_id, chain_key, item_price)
       VALUES ($1, 'verify', -1)`,
      [snapshot],
    );
    await expectViolation(
      client,
      "source_products positive quantity check",
      `INSERT INTO source_products
        (chain_id, source_item_code, source_item_name, normalized_name, quantity_value)
       VALUES ($1, 'qty-zero', 'bad', 'bad', 0)`,
      [chainA],
    );
    await expectViolation(
      client,
      "source_products positive pack_count check",
      `INSERT INTO source_products
        (chain_id, source_item_code, source_item_name, normalized_name, pack_count)
       VALUES ($1, 'pack-zero', 'bad', 'bad', 0)`,
      [chainA],
    );
    await expectViolation(
      client,
      "store_prices nonnegative price check",
      `INSERT INTO store_prices
        (store_id, source_product_id, price, snapshot_date, source)
       VALUES ($1, $2, -1, CURRENT_DATE, 'manual')`,
      [storeA, sourceA],
    );
    const storePrice = await queryValue(
      client,
      `INSERT INTO store_prices
        (store_id, source_product_id, canonical_product_id, import_snapshot_id, price, snapshot_date, source)
       VALUES ($1, $2, $3, $4, 1, CURRENT_DATE, 'manual')
       RETURNING id`,
      [storeA, sourceA, canonical, snapshot],
    );
    await expectViolation(
      client,
      "staging_promo_rows positive min quantity check",
      `INSERT INTO staging_promo_rows
        (import_snapshot_id, chain_key, min_qty)
       VALUES ($1, 'verify', 0)`,
      [snapshot],
    );
    await expectViolation(
      client,
      "effective_store_prices nonnegative effective price check",
      `INSERT INTO effective_store_prices
        (
          store_price_id,
          store_id,
          source_product_id,
          canonical_product_id,
          price_import_snapshot_id,
          snapshot_date,
          regular_price,
          effective_price,
          effective_price_source,
          promo_status
        )
       VALUES ($1, $2, $3, $4, $5, CURRENT_DATE, 1, -1, 'regular_price', 'regular_price')`,
      [storePrice, storeA, sourceA, canonical, snapshot],
    );
    await expectViolation(
      client,
      "promotions nonnegative discounted price check",
      `INSERT INTO promotions
        (store_id, discounted_price, snapshot_date, source)
       VALUES ($1, -1, CURRENT_DATE, 'manual')`,
      [storeA],
    );
    await expectViolation(
      client,
      "product_match_candidates score check",
      "INSERT INTO product_match_candidates (score, decision) VALUES (1.5, 'pending')",
    );
    await expectViolation(
      client,
      "product_match_candidates decision check",
      "INSERT INTO product_match_candidates (score, decision) VALUES (0.5, 'bad_decision')",
    );
    await expectViolation(
      client,
      "scan_sessions nonnegative receipt total check",
      "INSERT INTO scan_sessions (receipt_paid_total) VALUES (-1)",
    );

    const sessionId = await queryValue(client, "INSERT INTO scan_sessions DEFAULT VALUES RETURNING id");
    assert(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu.test(sessionId),
      "scan_sessions.id must default to a UUID.",
    );

    const expiredSessionId = await queryValue(
      client,
      "INSERT INTO scan_sessions (expires_at) VALUES (now() - INTERVAL '1 minute') RETURNING id",
    );
    const activeReadCount = await queryValue(
      client,
      "SELECT count(*)::int FROM scan_sessions WHERE id = $1 AND expires_at > now()",
      [expiredSessionId],
    );
    assert(activeReadCount === 0, "Expired sessions must be filtered by expires_at > now().");
  } finally {
    await client.query("ROLLBACK");
  }
}

async function main() {
  const client = createClient();
  await client.connect();
  try {
    await verifyExtensions(client);
    await verifyTables(client);
    await verifyIndexes(client);
    await verifyLedger(client);
    await verifyConstraints(client);
    console.log("Phase 1a database schema verification passed.");
  } finally {
    await client.end();
  }
}

try {
  await main();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
