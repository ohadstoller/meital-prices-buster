import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

import {
  buildDbSourceOfTruthEvaluatorReport,
  type DbInactiveAliasSnapshotRow,
  type DbSourceOfTruthCounts,
  type DbSourceOfTruthSnapshot,
  type DbSourceProductSnapshotRow,
} from "../../src/lib/backend/db-source-of-truth-evaluator";
import { loadGoldSetArtifact } from "../../src/lib/product-identity/gold-set-artifact-node";
import { loadStaticSourceOfTruthArtifacts } from "../../src/lib/product-identity/source-of-truth-artifact-node";

const require = createRequire(import.meta.url);
const { Client } = require("pg") as {
  Client: new (config: PgClientConfig) => PgClient;
};

const DEFAULT_GOLD_SET_PATH = path.join(process.cwd(), "..", "docs/data/mvp-gold-set.json");
const DEFAULT_FIXTURE_PATH = path.join(
  process.cwd(),
  "..",
  "docs/data/mvp-canonical-seed-fixture.json",
);
const DEFAULT_MAPPING_CONTRACT_PATH = path.join(
  process.cwd(),
  "..",
  "docs/data/mvp-canonical-seed-import-mapping-contract.json",
);
const DEFAULT_SEED_APPROVAL_PATH = path.join(
  process.cwd(),
  "..",
  "docs/data/mvp-2chain-seed-import-approval.json",
);

const MVP_CHAIN_CODES = ["7290027600007", "7290058140886"];
const SEED_ALIAS_POLICY = "inactive_candidate_only_until_evaluator_promotion";

interface Options {
  fixturePath: string;
  format: "json";
  goldSetPath: string;
  mappingContractPath: string;
  seedApprovalPath: string;
  snapshotPath: string | null;
}

interface QueryResult<Row> {
  rows: Row[];
}

interface PgClientConfig {
  connectionString: string;
  ssl?: false | { ca?: string; rejectUnauthorized: boolean };
}

interface PgClient {
  connect(): Promise<void>;
  end(): Promise<void>;
  query<Row>(text: string, values?: unknown[]): Promise<QueryResult<Row>>;
}

function parseArgs(argv: string[]): Options {
  const options: Options = {
    fixturePath: DEFAULT_FIXTURE_PATH,
    format: "json",
    goldSetPath: DEFAULT_GOLD_SET_PATH,
    mappingContractPath: DEFAULT_MAPPING_CONTRACT_PATH,
    seedApprovalPath: DEFAULT_SEED_APPROVAL_PATH,
    snapshotPath: null,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];

    if (arg === "--") {
      continue;
    }

    if (arg === "--format=json") {
      options.format = "json";
      continue;
    }

    if (arg === "--format") {
      const value = requireNextArg(argv, index, arg);
      if (value !== "json") {
        throw new Error(`Unsupported --format value: ${value}`);
      }
      options.format = "json";
      index += 1;
      continue;
    }

    if (arg === "--gold-set") {
      options.goldSetPath = requireNextArg(argv, index, arg);
      index += 1;
      continue;
    }

    if (arg === "--fixture") {
      options.fixturePath = requireNextArg(argv, index, arg);
      index += 1;
      continue;
    }

    if (arg === "--mapping-contract") {
      options.mappingContractPath = requireNextArg(argv, index, arg);
      index += 1;
      continue;
    }

    if (arg === "--seed-approval") {
      options.seedApprovalPath = requireNextArg(argv, index, arg);
      index += 1;
      continue;
    }

    if (arg === "--db-snapshot") {
      options.snapshotPath = requireNextArg(argv, index, arg);
      index += 1;
      continue;
    }

    throw new Error(`Unsupported argument: ${arg}`);
  }

  return options;
}

function requireNextArg(argv: string[], index: number, flag: string) {
  const value = argv[index + 1];

  if (!value || value.startsWith("--")) {
    throw new Error(`Missing value for ${flag}`);
  }

  return value;
}

function databaseUrl() {
  const url = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL;

  if (!url) {
    throw new Error(
      "Set TEST_DATABASE_URL or DATABASE_URL before running MVP DB source-of-truth evaluator.",
    );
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

function createClient(): PgClient {
  return new Client({
    connectionString: databaseUrl(),
    ssl: pgSslConfig(),
  }) as PgClient;
}

function loadSnapshotFromFile(snapshotPath: string): DbSourceOfTruthSnapshot {
  const snapshot = JSON.parse(readFileSync(snapshotPath, "utf8")) as DbSourceOfTruthSnapshot;

  return {
    loadedFrom: "test_snapshot",
    counts: normalizeCounts(snapshot.counts),
    sourceRows: snapshot.sourceRows.map(normalizeSourceRow),
    inactiveAliases: snapshot.inactiveAliases.map(normalizeInactiveAlias),
  };
}

function loadSeedImportId(seedApprovalPath: string) {
  const approval = JSON.parse(readFileSync(seedApprovalPath, "utf8")) as {
    artifact_kind?: unknown;
    seed_import_id?: unknown;
  };

  if (approval.artifact_kind !== "mvp_2chain_seed_import_approval") {
    throw new Error(
      "Unsupported seed approval artifact: expected mvp_2chain_seed_import_approval.",
    );
  }

  if (typeof approval.seed_import_id !== "string" || approval.seed_import_id.length === 0) {
    throw new Error("Invalid seed approval artifact: missing seed_import_id.");
  }

  return approval.seed_import_id;
}

async function loadSnapshotFromDatabase(
  client: PgClient,
  seedImportId: string,
): Promise<DbSourceOfTruthSnapshot> {
  const counts = await loadCounts(client, seedImportId);
  const sourceRows = await loadSourceRows(client);
  const inactiveAliases = await loadInactiveAliases(client);

  return {
    loadedFrom: "database",
    counts,
    sourceRows,
    inactiveAliases,
  };
}

async function loadSnapshot(
  options: Options,
  seedImportId: string,
): Promise<DbSourceOfTruthSnapshot> {
  if (options.snapshotPath) {
    return loadSnapshotFromFile(options.snapshotPath);
  }

  const client = createClient();
  await client.connect();

  try {
    return await loadSnapshotFromDatabase(client, seedImportId);
  } finally {
    await client.end();
  }
}

async function loadCounts(
  client: PgClient,
  seedImportId: string,
): Promise<DbSourceOfTruthCounts> {
  const result = await client.query<{
    active_product_aliases: number | string;
    canonical_products: number | string;
    chains: number | string;
    import_snapshots: number | string;
    inactive_product_aliases: number | string;
    source_products: number | string;
    store_prices: number | string;
    stores: number | string;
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
          SELECT count(DISTINCT source_products.raw->>'canonical_key')::int
          FROM source_products
          JOIN chains ON chains.id = source_products.chain_id
          WHERE chains.chain_code = ANY($1::text[])
        ) AS canonical_products,
        (
          SELECT count(*)::int
          FROM source_products
          JOIN chains ON chains.id = source_products.chain_id
          WHERE chains.chain_code = ANY($1::text[])
        ) AS source_products,
        (
          SELECT count(*)::int
          FROM product_aliases
          WHERE source_product_id IS NULL
            AND active = false
            AND alias_type = 'barcode'
            AND alias_creation_method = 'barcode_global'
            AND reasons->>'seed_policy' = $2
        ) AS inactive_product_aliases,
        (
          SELECT count(*)::int
          FROM product_aliases
          WHERE source_product_id IS NULL
            AND active = true
            AND alias_type = 'barcode'
            AND alias_creation_method = 'barcode_global'
            AND reasons->>'seed_policy' = $2
        ) AS active_product_aliases,
        (
          SELECT count(*)::int
          FROM store_prices
          JOIN source_products ON source_products.id = store_prices.source_product_id
          JOIN chains ON chains.id = source_products.chain_id
          WHERE chains.chain_code = ANY($1::text[])
        ) AS store_prices,
        (
          SELECT count(*)::int
          FROM import_snapshots
          WHERE source = 'manual'
            AND source_metadata->>'seed_import_id' = $3
        ) AS import_snapshots
    `,
    [MVP_CHAIN_CODES, SEED_ALIAS_POLICY, seedImportId],
  );
  const row = result.rows[0];

  return normalizeCounts({
    activeProductAliases: row.active_product_aliases,
    canonicalProducts: row.canonical_products,
    chains: row.chains,
    importSnapshots: row.import_snapshots,
    inactiveProductAliases: row.inactive_product_aliases,
    sourceProducts: row.source_products,
    storePrices: row.store_prices,
    stores: row.stores,
  });
}

async function loadSourceRows(client: PgClient): Promise<DbSourceProductSnapshotRow[]> {
  const result = await client.query<{
    barcode_kind: string;
    canonical_key: string | null;
    chain_code: string;
    chain_key: string;
    source_item_code: string;
    source_item_name: string;
    source_product_id: string;
    source_row_ref: string | null;
    store_ref: string | null;
  }>(
    `
      SELECT
        source_products.id::text AS source_product_id,
        chains.chain_code,
        chains.name AS chain_key,
        source_products.source_item_code,
        source_products.source_item_name,
        source_products.raw->>'canonical_key' AS canonical_key,
        source_products.raw->>'source_row_ref' AS source_row_ref,
        source_products.raw->>'store_ref' AS store_ref,
        source_products.barcode_kind
      FROM source_products
      JOIN chains ON chains.id = source_products.chain_id
      WHERE chains.chain_code = ANY($1::text[])
      ORDER BY source_products.source_item_code ASC, chains.chain_code ASC
    `,
    [MVP_CHAIN_CODES],
  );

  return result.rows.map((row) =>
    normalizeSourceRow({
      barcodeKind: row.barcode_kind,
      canonicalKey: row.canonical_key,
      chainCode: row.chain_code,
      chainKey: row.chain_key,
      sourceItemCode: row.source_item_code,
      sourceItemName: row.source_item_name,
      sourceProductId: row.source_product_id,
      sourceRowRef: row.source_row_ref,
      storeRef: row.store_ref,
    }),
  );
}

async function loadInactiveAliases(client: PgClient): Promise<DbInactiveAliasSnapshotRow[]> {
  const result = await client.query<{
    active: boolean;
    alias_creation_method: string;
    alias_type: string;
    normalized_alias: string;
    supporting_canonical_keys: string[] | null;
  }>(
    `
      SELECT
        product_aliases.normalized_alias,
        product_aliases.active,
        product_aliases.alias_type,
        product_aliases.alias_creation_method,
        COALESCE(
          array_remove(array_agg(DISTINCT source_products.raw->>'canonical_key'), NULL),
          '{}'::text[]
        ) AS supporting_canonical_keys
      FROM product_aliases
      LEFT JOIN source_products
        ON source_products.source_item_code = product_aliases.normalized_alias
      WHERE product_aliases.source_product_id IS NULL
        AND product_aliases.alias_type = 'barcode'
        AND product_aliases.alias_creation_method = 'barcode_global'
        AND product_aliases.reasons->>'seed_policy' = $1
      GROUP BY
        product_aliases.normalized_alias,
        product_aliases.active,
        product_aliases.alias_type,
        product_aliases.alias_creation_method
      ORDER BY product_aliases.normalized_alias ASC
    `,
    [SEED_ALIAS_POLICY],
  );

  return result.rows.map((row) =>
    normalizeInactiveAlias({
      active: row.active,
      aliasCreationMethod: row.alias_creation_method,
      aliasType: row.alias_type,
      normalizedAlias: row.normalized_alias,
      supportingCanonicalKeys: row.supporting_canonical_keys ?? [],
    }),
  );
}

function normalizeCounts(counts: {
  activeProductAliases: number | string;
  canonicalProducts: number | string;
  chains: number | string;
  importSnapshots: number | string;
  inactiveProductAliases: number | string;
  sourceProducts: number | string;
  storePrices: number | string;
  stores: number | string;
}): DbSourceOfTruthCounts {
  return {
    activeProductAliases: Number(counts.activeProductAliases),
    canonicalProducts: Number(counts.canonicalProducts),
    chains: Number(counts.chains),
    importSnapshots: Number(counts.importSnapshots),
    inactiveProductAliases: Number(counts.inactiveProductAliases),
    sourceProducts: Number(counts.sourceProducts),
    storePrices: Number(counts.storePrices),
    stores: Number(counts.stores),
  };
}

function normalizeSourceRow(row: DbSourceProductSnapshotRow): DbSourceProductSnapshotRow {
  return {
    barcodeKind: row.barcodeKind,
    canonicalKey: row.canonicalKey,
    chainCode: row.chainCode,
    chainKey: row.chainKey,
    sourceItemCode: row.sourceItemCode,
    sourceItemName: row.sourceItemName,
    sourceProductId: String(row.sourceProductId),
    sourceRowRef: row.sourceRowRef,
    storeRef: row.storeRef,
  };
}

function normalizeInactiveAlias(row: DbInactiveAliasSnapshotRow): DbInactiveAliasSnapshotRow {
  return {
    active: row.active,
    aliasCreationMethod: row.aliasCreationMethod,
    aliasType: row.aliasType,
    normalizedAlias: row.normalizedAlias,
    supportingCanonicalKeys: [...row.supportingCanonicalKeys].sort(),
  };
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const goldSet = loadGoldSetArtifact(options.goldSetPath);
  const sourceArtifacts = loadStaticSourceOfTruthArtifacts({
    fixturePath: options.fixturePath,
    mappingContractPath: options.mappingContractPath,
  });
  const seedImportId = loadSeedImportId(options.seedApprovalPath);
  const snapshot = await loadSnapshot(options, seedImportId);
  const report = buildDbSourceOfTruthEvaluatorReport({
    fixture: sourceArtifacts.fixture,
    goldSet,
    snapshot,
  });

  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  process.exitCode = report.exitPolicy.exitCode;
}

main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
