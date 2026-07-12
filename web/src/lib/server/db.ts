import pg from "pg";

const { Pool } = pg;

export type DatabaseQueryValue =
  | string
  | number
  | boolean
  | null
  | Date
  | Record<string, unknown>
  | unknown[];

interface QueryResult<Row> {
  rows: Row[];
  rowCount: number | null;
}

export interface DatabaseQueryExecutor {
  query<Row = Record<string, unknown>>(
    text: string,
    values?: DatabaseQueryValue[],
  ): Promise<QueryResult<Row>>;
}

interface PoolClientLike extends DatabaseQueryExecutor {
  release(): void;
}

interface PoolLike extends DatabaseQueryExecutor {
  connect(): Promise<PoolClientLike>;
  end(): Promise<void>;
}

export interface DatabaseTransactionOptions {
  isolationLevel?: "READ COMMITTED" | "REPEATABLE READ" | "SERIALIZABLE";
}

declare global {
  var __meitalPgPool: PoolLike | undefined;
}

export function isDatabaseConfigured() {
  return Boolean(process.env.DATABASE_URL);
}

const REQUIRED_RUNTIME_TABLES = [
  "chains",
  "stores",
  "source_products",
  "canonical_products",
  "product_aliases",
  "store_prices",
  "scan_sessions",
];
const MANUAL_SEED_DEMO_CHAIN_CODES = ["7290027600007", "7290058140886"];
const MANUAL_SEED_DEMO_ALIAS_POLICY =
  "inactive_candidate_only_until_evaluator_promotion";
const MVP_MINIMUM_SEED_COUNTS = {
  chains: 2,
  stores: 2,
  canonicalProducts: 11,
  sourceProducts: 22,
  inactiveProductAliases: 11,
  storePrices: 0,
};

export async function queryDatabase<Row = Record<string, unknown>>(
  text: string,
  values: DatabaseQueryValue[] = [],
) {
  return getPool().query<Row>(text, values);
}

export async function withDatabaseTransaction<Value>(
  operation: (client: DatabaseQueryExecutor) => Promise<Value>,
  options: DatabaseTransactionOptions = {},
): Promise<Value> {
  const client = await getPool().connect();
  let transactionOpen = false;
  try {
    const beginStatement = options.isolationLevel
      ? `BEGIN ISOLATION LEVEL ${options.isolationLevel}`
      : "BEGIN";
    await client.query(beginStatement);
    transactionOpen = true;
    const value = await operation(client);
    await client.query("COMMIT");
    transactionOpen = false;
    return value;
  } catch (error) {
    if (transactionOpen) {
      try {
        await client.query("ROLLBACK");
      } catch {
        // Preserve the operation or commit error.
      }
    }
    throw error;
  } finally {
    client.release();
  }
}

export async function checkDatabaseReadiness() {
  if (!isDatabaseConfigured()) {
    return {
      configured: false,
      reachable: false,
      schemaReady: false,
    };
  }

  try {
    const tableStatus = await queryDatabase<{ table_name: string; present: boolean }>(
      `
        SELECT
          required.table_name,
          EXISTS (
            SELECT 1
            FROM information_schema.tables
            WHERE table_schema = 'public'
              AND table_name = required.table_name
          ) AS present
        FROM unnest($1::text[]) AS required(table_name)
        ORDER BY required.table_name
      `,
      [REQUIRED_RUNTIME_TABLES],
    );
    const missingTables = tableStatus.rows
      .filter((row) => row.present !== true)
      .map((row) => row.table_name);
    const requiredTablesReady = missingTables.length === 0;

    if (!requiredTablesReady) {
      return {
        configured: true,
        reachable: true,
        schemaReady: false,
        requiredTablesReady,
        seedReady: false,
        missingTables,
      };
    }

    const counts = await queryDatabase<{
      chains: number;
      stores: number;
      canonical_products: number;
      source_products: number;
      inactive_product_aliases: number;
      store_prices: number;
    }>(
      `
        SELECT
          (
            SELECT count(*)::int
            FROM chains
            WHERE chain_code = ANY($1::text[])
          ) AS chains,
          (
            SELECT count(*)::int
            FROM stores
            JOIN chains ON chains.id = stores.chain_id
            WHERE chains.chain_code = ANY($1::text[])
          ) AS stores,
          (
            SELECT count(DISTINCT pa.canonical_product_id)::int
            FROM product_aliases pa
            WHERE pa.active = false
              AND pa.source_product_id IS NULL
              AND pa.alias_type = 'barcode'
              AND pa.alias_creation_method = 'barcode_global'
              AND pa.reasons->>'seed_policy' = $2
          ) AS canonical_products,
          (
            SELECT count(*)::int
            FROM source_products
            JOIN chains ON chains.id = source_products.chain_id
            WHERE chains.chain_code = ANY($1::text[])
          ) AS source_products,
          (
            SELECT count(*)::int
            FROM product_aliases pa
            WHERE pa.active = false
              AND pa.source_product_id IS NULL
              AND pa.alias_type = 'barcode'
              AND pa.alias_creation_method = 'barcode_global'
              AND pa.reasons->>'seed_policy' = $2
          ) AS inactive_product_aliases,
          (
            SELECT count(*)::int
            FROM store_prices
            JOIN source_products ON source_products.id = store_prices.source_product_id
            JOIN chains ON chains.id = source_products.chain_id
            WHERE chains.chain_code = ANY($1::text[])
          ) AS store_prices
      `,
      [MANUAL_SEED_DEMO_CHAIN_CODES, MANUAL_SEED_DEMO_ALIAS_POLICY],
    );
    const seedCounts = {
      chains: counts.rows[0]?.chains ?? 0,
      stores: counts.rows[0]?.stores ?? 0,
      canonicalProducts: counts.rows[0]?.canonical_products ?? 0,
      sourceProducts: counts.rows[0]?.source_products ?? 0,
      inactiveProductAliases: counts.rows[0]?.inactive_product_aliases ?? 0,
      storePrices: counts.rows[0]?.store_prices ?? 0,
    };
    const seedReady =
      seedCounts.chains >= MVP_MINIMUM_SEED_COUNTS.chains &&
      seedCounts.stores >= MVP_MINIMUM_SEED_COUNTS.stores &&
      seedCounts.canonicalProducts >= MVP_MINIMUM_SEED_COUNTS.canonicalProducts &&
      seedCounts.sourceProducts >= MVP_MINIMUM_SEED_COUNTS.sourceProducts &&
      seedCounts.inactiveProductAliases >=
        MVP_MINIMUM_SEED_COUNTS.inactiveProductAliases &&
      seedCounts.storePrices >= MVP_MINIMUM_SEED_COUNTS.storePrices;

    return {
      configured: true,
      reachable: true,
      schemaReady: seedReady,
      requiredTablesReady,
      seedReady,
      missingTables,
      seedCounts,
    };
  } catch {
    return {
      configured: true,
      reachable: false,
      schemaReady: false,
      error: "database_check_failed",
    };
  }
}

function getPool(): PoolLike {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is not configured.");
  }

  if (!globalThis.__meitalPgPool) {
    globalThis.__meitalPgPool = new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: getSslConfig(),
      max: 5,
      idleTimeoutMillis: 30_000,
    }) as PoolLike;
  }

  return globalThis.__meitalPgPool;
}

function getSslConfig() {
  if (process.env.PGSSLMODE === "disable") return false;
  if (process.env.DATABASE_SSL_INSECURE === "true") {
    return { rejectUnauthorized: false };
  }
  if (process.env.DATABASE_SSL_CA) {
    return {
      ca: process.env.DATABASE_SSL_CA,
      rejectUnauthorized: true,
    };
  }
  if (process.env.DATABASE_SSL === "true" || process.env.PGSSLMODE === "require") {
    return { rejectUnauthorized: true };
  }
  return undefined;
}
