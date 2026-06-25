#!/usr/bin/env tsx
import { createRequire } from "node:module";

import {
  buildChainShortCodeCandidateRows,
  type ChainShortCodeSourceRow,
} from "../../src/lib/product-identity/chain-short-code-candidates";

const require = createRequire(import.meta.url);
const { Client } = require("pg") as {
  Client: new (config: PgClientConfig) => PgClient;
};

interface Options {
  databaseUrl: string;
  dryRun: boolean;
}

interface ParsedOptions {
  databaseUrl: string | null;
  dryRun: boolean;
}

interface PgClientConfig {
  connectionString: string;
}

interface QueryResult<Row> {
  rows: Row[];
}

interface PgClient {
  connect(): Promise<void>;
  end(): Promise<void>;
  query<Row>(text: string, values?: unknown[]): Promise<QueryResult<Row>>;
}

const SUPPORTED_CHAIN_CODES = ["7290027600007", "7290058140886"];
const INSERT_BATCH_SIZE = 500;

function parseArgs(argv: string[]): Options {
  const options: ParsedOptions = {
    databaseUrl: process.env.DATABASE_URL || null,
    dryRun: false,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];

    if (arg === "--") continue;

    if (arg === "--database-url") {
      const value = argv[index + 1];
      if (!value || value.startsWith("--")) {
        throw new Error("--database-url requires a value.");
      }
      options.databaseUrl = value;
      index += 1;
      continue;
    }

    if (arg === "--dry-run") {
      options.dryRun = true;
      continue;
    }

    if (arg === "--help" || arg === "-h") {
      printHelp();
      process.exit(0);
    }

    throw new Error(`Unsupported argument: ${arg}`);
  }

  if (!options.databaseUrl) {
    throw new Error("Set DATABASE_URL or pass --database-url before materializing chain short-code candidates.");
  }

  return {
    databaseUrl: options.databaseUrl,
    dryRun: options.dryRun,
  };
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const client = new Client({ connectionString: options.databaseUrl });
  await client.connect();

  try {
    const sourceRows = await loadSourceRows(client);
    const candidateRows = buildChainShortCodeCandidateRows(sourceRows);
    if (!options.dryRun) {
      await writeCandidateRows(client, candidateRows);
    }

    process.stdout.write(
      `${JSON.stringify(buildReport(candidateRows, options.dryRun), null, 2)}\n`,
    );
  } finally {
    await client.end();
  }
}

async function loadSourceRows(client: PgClient): Promise<ChainShortCodeSourceRow[]> {
  const result = await client.query<{
    chainCode: string | null;
    chainName: string | null;
    chainHebrewName: string | null;
    sourceProductId: string;
    sourceItemCode: string;
    sourceItemName: string;
    barcodeKind: string;
    canonicalProductId: string;
    canonicalName: string;
    quantityValue: number | null;
    quantityUnit: string | null;
    packCount: number | null;
  }>(`
    SELECT
      chains.chain_code AS "chainCode",
      chains.name AS "chainName",
      chains.hebrew_name AS "chainHebrewName",
      source_products.id::text AS "sourceProductId",
      source_products.source_item_code AS "sourceItemCode",
      source_products.source_item_name AS "sourceItemName",
      source_products.barcode_kind AS "barcodeKind",
      product_aliases.canonical_product_id::text AS "canonicalProductId",
      canonical_products.canonical_name AS "canonicalName",
      source_products.quantity_value::float8 AS "quantityValue",
      source_products.quantity_unit AS "quantityUnit",
      source_products.pack_count AS "packCount"
    FROM source_products
    JOIN chains ON chains.id = source_products.chain_id
    JOIN product_aliases
      ON product_aliases.normalized_alias = source_products.source_item_code
     AND product_aliases.alias_type = 'barcode'
     AND product_aliases.alias_creation_method = 'barcode_global'
     AND product_aliases.active = false
     AND product_aliases.source_product_id IS NULL
     AND product_aliases.reasons->>'seed_policy' =
       'inactive_candidate_only_until_evaluator_promotion'
    JOIN canonical_products ON canonical_products.id = product_aliases.canonical_product_id
    WHERE chains.chain_code = ANY($1::text[])
      AND source_products.barcode_kind IN ('global_ean13', 'global_upca')
  `, [SUPPORTED_CHAIN_CODES]);

  return result.rows;
}

async function writeCandidateRows(
  client: PgClient,
  rows: ReturnType<typeof buildChainShortCodeCandidateRows>,
) {
  await client.query("BEGIN");
  try {
    await client.query("TRUNCATE chain_short_code_candidates");

    for (let start = 0; start < rows.length; start += INSERT_BATCH_SIZE) {
      await insertCandidateBatch(client, rows.slice(start, start + INSERT_BATCH_SIZE));
    }

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  }
}

async function insertCandidateBatch(
  client: PgClient,
  rows: ReturnType<typeof buildChainShortCodeCandidateRows>,
) {
  if (rows.length === 0) return;

  const values: unknown[] = [];
  const placeholders = rows.map((row, rowIndex) => {
    const base = rowIndex * 9;
    values.push(
      row.chainKey,
      row.shortCode,
      row.globalItemCode,
      row.canonicalProductId,
      row.sourceProductId,
      row.suffixLength,
      row.candidateStatus,
      JSON.stringify(row.blockers),
      JSON.stringify(row.evidence),
    );

    return `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}::bigint, $${base + 5}::bigint, $${base + 6}, $${base + 7}, $${base + 8}::jsonb, $${base + 9}::jsonb)`;
  });

  await client.query(
    `
      INSERT INTO chain_short_code_candidates
        (
          chain_key,
          short_code,
          global_item_code,
          canonical_product_id,
          source_product_id,
          suffix_length,
          candidate_status,
          blockers,
          evidence
        )
      VALUES ${placeholders.join(", ")}
    `,
    values,
  );
}

function buildReport(
  rows: ReturnType<typeof buildChainShortCodeCandidateRows>,
  dryRun: boolean,
) {
  const byStatus = rows.reduce<Record<string, number>>((counts, row) => {
    counts[row.candidateStatus] = (counts[row.candidateStatus] ?? 0) + 1;
    return counts;
  }, {});

  return {
    artifact: "chain_short_code_candidates_materialization",
    artifact_version: "1.0",
    dry_run: dryRun,
    row_count: rows.length,
    active_runtime: byStatus.active_runtime ?? 0,
    needs_review: byStatus.needs_review ?? 0,
    blocked_ambiguous: byStatus.blocked_ambiguous ?? 0,
    chains: [...new Set(rows.map((row) => row.chainKey))].sort(),
  };
}

function printHelp() {
  process.stdout.write(
    [
      "Usage: pnpm --dir web tsx scripts/db/materialize-chain-short-code-candidates.ts [options]",
      "",
      "Options:",
      "  --database-url URL  Postgres URL. Required unless DATABASE_URL is set.",
      "  --dry-run           Build the report without writing rows.",
    ].join("\n"),
  );
}

main().catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.stack : String(error)}\n`);
  process.exit(1);
});
