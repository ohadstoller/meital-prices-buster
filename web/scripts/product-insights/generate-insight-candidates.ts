#!/usr/bin/env tsx
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { normalizeProductName } from "../../src/lib/product-identity/normalize-product-name";
import {
  buildInsightCandidateExpansion,
  buildSeedCatalogSearchTerms,
  parseInsightSeedCsv,
  serializeInsightCandidatesCsv,
  serializeInsightCandidatesJsonl,
  type InsightCatalogEvidenceRow,
  type InsightProductSeed,
} from "../../src/lib/product-insights/insight-candidate-generator";

const require = createRequire(import.meta.url);
const { Client } = require("pg") as {
  Client: new (config: PgClientConfig) => PgClient;
};

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WEB_ROOT = path.resolve(__dirname, "../..");
const REPO_ROOT = path.resolve(WEB_ROOT, "..");

const DEFAULT_DATABASE_URL = "postgresql:///meital_combined_top10_local_20260629";
const DEFAULT_SOURCE_CSV = path.join(
  REPO_ROOT,
  "docs/data/probable_top_supermarket_products_israel_product_list_2026-07-06.csv",
);
const DEFAULT_OUTPUT_DIR = path.join(
  REPO_ROOT,
  "docs/data/insight-candidate-expansion-2026-07-06",
);

interface PgClientConfig {
  connectionString: string;
}

interface QueryResult<Row = Record<string, unknown>> {
  rows: Row[];
}

interface PgClient {
  connect(): Promise<void>;
  end(): Promise<void>;
  query<Row = Record<string, unknown>>(
    text: string,
    values?: unknown[],
  ): Promise<QueryResult<Row>>;
}

interface CliOptions {
  databaseUrl: string;
  databaseUrlSource: "default" | "cli";
  format: "json";
  maxCandidates: number;
  maxSeeds: number | null;
  outputDir: string;
  perSeedLimit: number;
  sourceCsv: string;
}

interface InsightCandidateArtifactMetadata {
  commandArgs: string[];
  databaseName: string | null;
  databaseUrlRedacted: string;
  databaseUrlSource: "default" | "cli";
  generatedAt: string;
  mode: "read_only_candidate_generation";
  sourceCsvPath: string;
  sourceCsvSha256: string;
}

interface CatalogEvidenceDbRow {
  barcode_kind: string;
  brand: string | null;
  canonical_name: string | null;
  canonical_product_id: string | null;
  category: string | null;
  chain_count: string | number | null;
  latest_snapshot_date: string | null;
  manufacturer_name: string | null;
  max_price: string | number | null;
  min_price: string | number | null;
  normalized_name: string;
  price_row_count: string | number | null;
  source_item_code: string;
  source_item_name: string;
  source_chain_id: string;
  source_product_id: string;
  store_count: string | number | null;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const sourceCsvBytes = await readFile(options.sourceCsv);
  const sourceCsvText = sourceCsvBytes.toString("utf8");
  const seeds = parseInsightSeedCsv(sourceCsvText).slice(
    0,
    options.maxSeeds ?? Number.POSITIVE_INFINITY,
  );
  const client = new Client({ connectionString: options.databaseUrl });
  await client.connect();

  try {
    const catalogEvidence: InsightCatalogEvidenceRow[] = [];
    for (const seed of seeds) {
      catalogEvidence.push(
        ...(await queryCatalogEvidenceForSeed(client, seed, options.perSeedLimit)),
      );
    }

    const report = buildInsightCandidateExpansion({
      catalogEvidence,
      maxCandidates: options.maxCandidates,
      seeds,
    });
    const metadata = buildArtifactMetadata(
      options,
      sourceCsvBytes,
      process.argv.slice(2),
    );
    await writeReportArtifacts(options.outputDir, report, metadata);

    process.stdout.write(
      `${JSON.stringify(
        {
          artifactDir: options.outputDir,
          metadata,
          summary: report.summary,
        },
        null,
        2,
      )}\n`,
    );
  } finally {
    await client.end();
  }
}

async function queryCatalogEvidenceForSeed(
  client: PgClient,
  seed: InsightProductSeed,
  limit: number,
): Promise<InsightCatalogEvidenceRow[]> {
  const terms = buildSeedCatalogSearchTerms(seed);
  if (terms.length === 0) return [];

  const result = await client.query<CatalogEvidenceDbRow>(
    `
      WITH source_candidates AS (
        SELECT
          source_products.id,
          source_products.chain_id::text AS source_chain_id,
          source_products.source_item_code,
          source_products.source_item_name,
          source_products.normalized_name,
          source_products.brand,
          source_products.manufacturer_name,
          source_products.category,
          source_products.barcode_kind
        FROM source_products
        WHERE regexp_split_to_array(source_products.normalized_name, '\\s+') && $2::text[]
        ORDER BY similarity(source_products.normalized_name, $1) DESC, source_products.id ASC
        LIMIT $3
      ),
      price_stats AS (
        SELECT
          store_prices.source_product_id,
          COUNT(*) AS price_row_count,
          COUNT(DISTINCT store_prices.store_id) AS store_count,
          COUNT(DISTINCT stores.chain_id) AS chain_count,
          MAX(store_prices.snapshot_date)::text AS latest_snapshot_date,
          MIN(store_prices.price)::text AS min_price,
          MAX(store_prices.price)::text AS max_price
        FROM store_prices
        JOIN stores ON stores.id = store_prices.store_id
        WHERE store_prices.source_product_id IN (
          SELECT source_candidates.id FROM source_candidates
        )
        GROUP BY store_prices.source_product_id
      ),
      canonical_votes AS (
        SELECT DISTINCT ON (store_prices.source_product_id)
          store_prices.source_product_id,
          store_prices.canonical_product_id::text AS canonical_product_id,
          canonical_products.canonical_name
        FROM store_prices
        JOIN canonical_products ON canonical_products.id = store_prices.canonical_product_id
        WHERE
          store_prices.canonical_product_id IS NOT NULL
          AND store_prices.source_product_id IN (
            SELECT source_candidates.id FROM source_candidates
          )
        GROUP BY
          store_prices.source_product_id,
          store_prices.canonical_product_id,
          canonical_products.canonical_name
        ORDER BY store_prices.source_product_id, COUNT(*) DESC
      )
      SELECT
        source_candidates.id::text AS source_product_id,
        source_candidates.source_chain_id,
        source_candidates.source_item_code,
        source_candidates.source_item_name,
        source_candidates.normalized_name,
        source_candidates.brand,
        source_candidates.manufacturer_name,
        source_candidates.category,
        source_candidates.barcode_kind,
        canonical_votes.canonical_product_id,
        canonical_votes.canonical_name,
        COALESCE(price_stats.chain_count, 0)::text AS chain_count,
        COALESCE(price_stats.store_count, 0)::text AS store_count,
        COALESCE(price_stats.price_row_count, 0)::text AS price_row_count,
        price_stats.latest_snapshot_date,
        price_stats.min_price,
        price_stats.max_price
      FROM source_candidates
      LEFT JOIN price_stats ON price_stats.source_product_id = source_candidates.id
      LEFT JOIN canonical_votes ON canonical_votes.source_product_id = source_candidates.id
      ORDER BY
        similarity(source_candidates.normalized_name, $1) DESC,
        COALESCE(price_stats.chain_count, 0) DESC,
        COALESCE(price_stats.store_count, 0) DESC,
        source_candidates.id ASC
    `,
    [normalizeProductSearchText(seed.productNameHe), terms, limit],
  );

  return result.rows.map((row) => ({
    barcodeKind: row.barcode_kind,
    brand: row.brand,
    canonicalName: row.canonical_name,
    canonicalProductId: row.canonical_product_id,
    category: row.category,
    chainCount: numberValue(row.chain_count),
    latestSnapshotDate: row.latest_snapshot_date,
    manufacturerName: row.manufacturer_name,
    maxPrice: nullableNumber(row.max_price),
    minPrice: nullableNumber(row.min_price),
    normalizedName: row.normalized_name,
    priceRowCount: numberValue(row.price_row_count),
    seedRank: seed.probableRank,
    sourceChainId: row.source_chain_id,
    sourceItemCode: row.source_item_code,
    sourceItemName: row.source_item_name,
    sourceProductId: row.source_product_id,
    storeCount: numberValue(row.store_count),
  }));
}

async function writeReportArtifacts(
  outputDir: string,
  report: ReturnType<typeof buildInsightCandidateExpansion>,
  metadata: InsightCandidateArtifactMetadata,
) {
  await mkdir(outputDir, { recursive: true });
  await Promise.all([
    writeFile(
      path.join(outputDir, "candidates.csv"),
      serializeInsightCandidatesCsv(report.candidates),
      "utf8",
    ),
    writeFile(
      path.join(outputDir, "candidates.jsonl"),
      serializeInsightCandidatesJsonl(report.candidates),
      "utf8",
    ),
    writeFile(
      path.join(outputDir, "summary.json"),
      `${JSON.stringify({ metadata, ...report }, null, 2)}\n`,
      "utf8",
    ),
  ]);
}

function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    databaseUrl: DEFAULT_DATABASE_URL,
    databaseUrlSource: "default",
    format: "json",
    maxCandidates: 1_000,
    maxSeeds: null,
    outputDir: DEFAULT_OUTPUT_DIR,
    perSeedLimit: 80,
    sourceCsv: DEFAULT_SOURCE_CSV,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--") {
      continue;
    } else if (arg === "--database-url") {
      options.databaseUrl = requireNextArg(argv, index, arg);
      options.databaseUrlSource = "cli";
      index += 1;
    } else if (arg === "--source-csv") {
      options.sourceCsv = resolveRepoPath(requireNextArg(argv, index, arg));
      index += 1;
    } else if (arg === "--output-dir") {
      options.outputDir = resolveRepoPath(requireNextArg(argv, index, arg));
      index += 1;
    } else if (arg === "--per-seed-limit") {
      options.perSeedLimit = positiveInteger(requireNextArg(argv, index, arg), arg);
      index += 1;
    } else if (arg === "--max-candidates") {
      options.maxCandidates = positiveInteger(requireNextArg(argv, index, arg), arg);
      index += 1;
    } else if (arg === "--max-seeds") {
      options.maxSeeds = positiveInteger(requireNextArg(argv, index, arg), arg);
      index += 1;
    } else if (arg === "--format") {
      const format = requireNextArg(argv, index, arg);
      if (format !== "json") throw new Error("Only --format json is supported.");
      index += 1;
    } else if (arg === "--help" || arg === "-h") {
      printHelp();
      process.exit(0);
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  return options;
}

function normalizeProductSearchText(value: string): string {
  return normalizeProductName(value);
}

function resolveRepoPath(value: string): string {
  return path.isAbsolute(value) ? value : path.resolve(REPO_ROOT, value);
}

function numberValue(value: string | number | null): number {
  return nullableNumber(value) ?? 0;
}

function nullableNumber(value: string | number | null): number | null {
  if (value === null || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function requireNextArg(argv: string[], index: number, flag: string): string {
  const value = argv[index + 1];
  if (!value || value.startsWith("--")) {
    throw new Error(`Missing value for ${flag}`);
  }
  return value;
}

function positiveInteger(value: string, flag: string): number {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`${flag} must be a positive integer.`);
  }
  return parsed;
}

function buildArtifactMetadata(
  options: CliOptions,
  sourceCsvBytes: Buffer,
  commandArgs: string[],
): InsightCandidateArtifactMetadata {
  return {
    commandArgs,
    databaseName: databaseNameFromUrl(options.databaseUrl),
    databaseUrlRedacted: redactDatabaseUrl(options.databaseUrl),
    databaseUrlSource: options.databaseUrlSource,
    generatedAt: new Date().toISOString(),
    mode: "read_only_candidate_generation",
    sourceCsvPath: options.sourceCsv,
    sourceCsvSha256: sha256Hex(sourceCsvBytes),
  };
}

function sha256Hex(bytes: Buffer): string {
  return createHash("sha256").update(bytes).digest("hex");
}

function databaseNameFromUrl(value: string): string | null {
  const localUrlMatch = value.match(/^postgres(?:ql)?:\/\/\/([^/?#]+)/u);
  if (localUrlMatch?.[1]) return decodeURIComponent(localUrlMatch[1]);

  try {
    const parsed = new URL(value);
    const pathname = parsed.pathname.replace(/^\//u, "");
    return pathname ? decodeURIComponent(pathname) : null;
  } catch {
    return null;
  }
}

function redactDatabaseUrl(value: string): string {
  const localUrlMatch = value.match(/^(postgres(?:ql)?:\/\/\/)([^?#]+)(.*)$/u);
  if (localUrlMatch) return value;

  try {
    const parsed = new URL(value);
    if (parsed.username) parsed.username = "user";
    if (parsed.password) parsed.password = "redacted";
    return parsed.toString();
  } catch {
    return "(unparseable database url)";
  }
}

function printHelp() {
  process.stdout.write(`Insight candidate generator

Usage:
  pnpm insights:generate:candidates -- --database-url postgresql:///meital_combined_top10_local_20260629

Options:
  --database-url <url>      Read-only catalog database URL.
  --source-csv <path>       Product seed CSV exported from the workbook.
  --output-dir <path>       Directory for candidates.csv, candidates.jsonl, summary.json.
  --per-seed-limit <n>      Catalog rows to inspect per seed.
  --max-seeds <n>           Optional first-N seed cap for smoke runs.
  --max-candidates <n>      Output candidate cap after ranking.
  --format json             Emit JSON summary to stdout.

This command is read-only against the database. It does not import insights,
activate rows, or call an LLM.
`);
}

main().catch((error: unknown) => {
  process.stderr.write(error instanceof Error ? `${error.message}\n` : `${error}\n`);
  process.exitCode = 1;
});
