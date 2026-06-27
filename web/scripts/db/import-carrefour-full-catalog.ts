#!/usr/bin/env tsx
import { createHash } from "node:crypto";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";

import {
  CARREFOUR_CHAIN_CODE,
  CARREFOUR_CHAIN_KEY,
  CARREFOUR_HEBREW_NAME,
  CARREFOUR_SITE_URL,
  buildCarrefourCoverageReport,
  buildCarrefourSourceCodeCollisionReport,
  buildCarrefourStagingPriceRows,
  canonicalStoreIdForRawStoreId,
  compareStoreIds,
  decodeCarrefourXmlBuffer,
  parseCarrefourPriceFullXml,
  parseCarrefourPromoFullXml,
  parseCarrefourStoresXml,
  parseCarrefourTransparencyPage,
  selectLatestCarrefourFiles,
  type CarrefourCollisionReport,
  type CarrefourFileRef,
  type CarrefourPromoRow,
  type CarrefourStagingPriceRow,
  type CarrefourStoreMetadata,
} from "../../src/lib/server/official-catalog/carrefour-transparency";
import {
  buildChainShortCodeCandidateRows,
  type ChainShortCodeCandidateRow,
  type ChainShortCodeSourceRow,
} from "../../src/lib/product-identity/chain-short-code-candidates";

const require = createRequire(import.meta.url);
const { Client } = require("pg") as {
  Client: new (config: PgClientConfig) => PgClient;
};

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WEB_ROOT = path.resolve(__dirname, "../..");
const REPO_ROOT = path.resolve(WEB_ROOT, "..");

const DEFAULT_DATABASE_URL = "postgresql:///meital_carrefour_catalog_local_20260625";
const DEFAULT_NETWORK_TIMEOUT_MS = 45_000;
const IMPORT_LOCK_NAMESPACE = 539062602;
const IMPORT_LOCK_KEY = 11;
const INSERT_BATCH_SIZE = 1_000;
const IMPORT_POLICY = "carrefour_full_catalog_local_import_2026_06_25";
const SEED_ALIAS_POLICY = "inactive_candidate_only_until_evaluator_promotion";
const PROMO_SAMPLE_ROW_LIMIT = 50;
const ALLOWED_LOCAL_WRITE_DATABASES = new Set([
  "meital_carrefour_catalog_local_20260625",
  "meital_combined_carrefour_local_20260625",
]);
const DISALLOWED_WRITE_DATABASE_URL_PARAMS = new Set([
  "host",
  "hostaddr",
  "port",
  "service",
  "ssl",
  "sslcert",
  "sslkey",
  "sslmode",
  "sslrootcert",
]);

interface PgClientConfig {
  connectionString: string;
}

interface QueryResult<Row = Record<string, unknown>> {
  rows: Row[];
  rowCount: number | null;
}

interface PgClient {
  connect(): Promise<void>;
  end(): Promise<void>;
  query<Row = Record<string, unknown>>(
    text: string,
    values?: unknown[],
  ): Promise<QueryResult<Row>>;
}

interface Options {
  artifactDir: string;
  cacheRoot: string;
  databaseUrl: string;
  maxPriceFiles: number | null;
  maxPromoFiles: number | null;
  networkTimeoutMs: number;
  reportDetail: "summary" | "full";
  siteUrl: string;
  skipDownload: boolean;
  write: boolean;
}

interface DownloadedFile {
  bytes: number;
  cachePath: string;
  family: string;
  fileName: string;
  sha256: string;
  sourceUrl: string;
}

interface OperationalSourceCandidate {
  barcodeKind: string;
  identityAlias: string;
  identityRule: string;
  itemCode: string;
  itemName: string;
  manufacturerName: string | null;
  normalizedName: string;
  quantityUnit: string | null;
  quantityValue: number | null;
  unitOfMeasure: string | null;
}

interface StoreUpsertRow {
  address: string | null;
  city: string | null;
  externalStoreId: string;
  name: string | null;
  raw: Record<string, unknown>;
  storeType: string | null;
}

interface PromoFileInput {
  cachePath: string;
  canonicalStoreCode: string;
  fileName: string;
}

interface PromoSummary {
  rowCount: number;
  safePromoRows: number;
  safetyCounts: Record<string, number>;
  sampleRows: CarrefourPromoRow[];
}

interface DatabaseTarget {
  database: string;
  host: string;
  localOnlyEnforced: boolean;
}

interface StaleOperationalCleanupCounts {
  chainShortCodeCandidates: number;
  effectiveStorePrices: number;
  identityAliases: number;
  productMatchCandidates: number;
  promotions: number;
  sourceAliases: number;
  sourceProducts: number;
  storePrices: number;
}

interface ReplacedOperationalPriceCounts {
  effectiveStorePrices: number;
  storePrices: number;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  assertSafeWriteOptions(options);
  const databaseTarget = options.write
    ? assertAllowedLocalWriteDatabase(options.databaseUrl)
    : null;
  const prepared = await prepareCarrefourCatalog(options);
  let databaseCounts = null;

  if (options.write) {
    const client = new Client({ connectionString: options.databaseUrl });
    await client.connect();
    try {
      await configureDatabaseSession(client);
      databaseCounts = await writeImport(client, prepared);
    } finally {
      await client.end();
    }
  }

  const result = {
    artifactKind: "carrefour_full_catalog_import_result",
    artifactVersion: "1.0",
    capabilityFlags: {
      aliasActivationAllowed: false,
      carrefourShortCodeMatchingEnabled: true,
      fuzzyMatchingAllowed: false,
      localDatabaseWrite: databaseTarget?.localOnlyEnforced ?? false,
      productionWrite: false,
      unsafePromosApplied: false,
    },
    databaseTarget,
    databaseCounts,
    generatedAt: new Date().toISOString(),
    mode: options.write ? "write" : "dry-run",
    paths: prepared.artifactPaths,
    status: "completed",
    summary: prepared.summary,
  };

  await writeJsonArtifact(
    options.artifactDir,
    `carrefour-full-catalog-import-report-${prepared.snapshotDate}.json`,
    result,
  );
  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
}

function parseArgs(argv: string[]): Options {
  const options: Options = {
    artifactDir: path.join(REPO_ROOT, "docs/data"),
    cacheRoot: path.join(REPO_ROOT, "data/official-catalogs/carrefour"),
    databaseUrl: DEFAULT_DATABASE_URL,
    maxPriceFiles: null,
    maxPromoFiles: null,
    networkTimeoutMs: DEFAULT_NETWORK_TIMEOUT_MS,
    reportDetail: "summary",
    siteUrl: CARREFOUR_SITE_URL,
    skipDownload: false,
    write: false,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--") continue;
    if (arg === "--artifact-dir") {
      options.artifactDir = path.resolve(requireNextArg(argv, index, arg));
      index += 1;
      continue;
    }
    if (arg === "--cache-root") {
      options.cacheRoot = path.resolve(requireNextArg(argv, index, arg));
      index += 1;
      continue;
    }
    if (arg === "--database-url") {
      options.databaseUrl = requireNextArg(argv, index, arg);
      index += 1;
      continue;
    }
    if (arg === "--max-price-files") {
      options.maxPriceFiles = positiveInteger(requireNextArg(argv, index, arg), arg);
      index += 1;
      continue;
    }
    if (arg === "--max-promo-files") {
      options.maxPromoFiles = positiveInteger(requireNextArg(argv, index, arg), arg);
      index += 1;
      continue;
    }
    if (arg === "--network-timeout-ms") {
      options.networkTimeoutMs = positiveInteger(requireNextArg(argv, index, arg), arg);
      index += 1;
      continue;
    }
    if (arg === "--report-detail") {
      const value = requireNextArg(argv, index, arg);
      if (value !== "summary" && value !== "full") {
        throw new Error(`Unsupported --report-detail value: ${value}`);
      }
      options.reportDetail = value;
      index += 1;
      continue;
    }
    if (arg === "--site-url") {
      options.siteUrl = requireNextArg(argv, index, arg);
      index += 1;
      continue;
    }
    if (arg === "--skip-download") {
      options.skipDownload = true;
      continue;
    }
    if (arg === "--write") {
      options.write = true;
      continue;
    }
    if (arg === "--help" || arg === "-h") {
      printHelp();
      process.exit(0);
    }
    throw new Error(`Unsupported argument: ${arg}`);
  }

  return options;
}

function assertSafeWriteOptions(options: Options) {
  if (!options.write) return;
  if (options.maxPriceFiles !== null || options.maxPromoFiles !== null) {
    throw new Error(
      "Refusing Carrefour write with --max-price-files or --max-promo-files. Partial catalog limits are dry-run only.",
    );
  }
}

function assertAllowedLocalWriteDatabase(databaseUrl: string): DatabaseTarget {
  const target = parsePostgresDatabaseTarget(databaseUrl);
  if (!ALLOWED_LOCAL_WRITE_DATABASES.has(target.database)) {
    throw new Error(
      `Refusing Carrefour write to database "${target.database}". Allowed local DBs: ${[
        ...ALLOWED_LOCAL_WRITE_DATABASES,
      ].join(", ")}.`,
    );
  }
  if (!isLocalPostgresHost(target.host)) {
    throw new Error(
      `Refusing Carrefour write to non-local Postgres host "${target.host}". Use local Postgres only.`,
    );
  }
  return { ...target, localOnlyEnforced: true };
}

function parsePostgresDatabaseTarget(databaseUrl: string) {
  let parsed: URL;
  try {
    parsed = new URL(databaseUrl);
  } catch {
    throw new Error(
      `Unsupported database URL for Carrefour import. Use a postgresql:///local_db URL, got: ${databaseUrl}`,
    );
  }
  if (parsed.protocol !== "postgresql:" && parsed.protocol !== "postgres:") {
    throw new Error(`Unsupported database protocol for Carrefour import: ${parsed.protocol}`);
  }
  assertNoWriteDatabaseUrlTargetOverrideParams(parsed);
  const database = decodeURIComponent(parsed.pathname.replace(/^\/+/u, ""));
  if (!database) {
    throw new Error("Carrefour import database URL must include a database name.");
  }
  return {
    database,
    host: parsed.hostname || "local-socket",
  };
}

function assertNoWriteDatabaseUrlTargetOverrideParams(parsed: URL) {
  for (const parameter of parsed.searchParams.keys()) {
    const normalized = parameter.toLowerCase();
    if (
      DISALLOWED_WRITE_DATABASE_URL_PARAMS.has(normalized) ||
      normalized.startsWith("ssl")
    ) {
      throw new Error(
        `Refusing Carrefour write database URL target override parameter "${parameter}". Use a plain local Postgres URL.`,
      );
    }
  }
}

function isLocalPostgresHost(host: string) {
  return ["local-socket", "localhost", "127.0.0.1", "::1"].includes(host);
}

async function prepareCarrefourCatalog(options: Options) {
  const pageHtml = await fetchText(options.siteUrl, options.networkTimeoutMs);
  const page = parseCarrefourTransparencyPage(pageHtml);
  const selection = selectLatestCarrefourFiles(page);
  const coverage = buildCarrefourCoverageReport(page, selection);
  if (!selection.storeFile) {
    throw new Error("No Carrefour Stores file found in transparency listing.");
  }

  const snapshotDate = dateFromPath(page.path) ?? selection.storeFile.snapshotDate;
  const snapshotSlug = snapshotDate;
  const priceDir = path.join(options.cacheRoot, "pricefull", `snapshot-${snapshotSlug}`);
  const promoDir = path.join(options.cacheRoot, "promofull", `snapshot-${snapshotSlug}`);
  const storesDir = path.join(options.cacheRoot, "stores", `snapshot-${snapshotSlug}`);

  const downloaded: DownloadedFile[] = [];
  const storesDownloaded = await downloadCatalogFile({
    dir: storesDir,
    file: selection.storeFile,
    options,
    pagePath: page.path,
  });
  downloaded.push(storesDownloaded);

  const storesXml = decodeCarrefourXmlBuffer(await readFile(storesDownloaded.cachePath));
  const storesDocument = parseCarrefourStoresXml(storesXml, page.branches);
  const storeRows = buildStoreUpsertRows({
    branchLabels: page.branches,
    priceBranchIds: [...selection.priceFullByBranch.keys()],
    stores: storesDocument.stores,
  });

  const priceFiles = limitedFiles(
    [...selection.priceFullByBranch.entries()].sort(([left], [right]) =>
      compareStoreIds(left, right),
    ),
    options.maxPriceFiles,
  );
  const priceDocuments = [];
  for (const [branchId, file] of priceFiles) {
    const downloadedFile = await downloadCatalogFile({
      dir: priceDir,
      file,
      options,
      pagePath: page.path,
    });
    downloaded.push(downloadedFile);
    const xml = gunzipSync(await readFile(downloadedFile.cachePath)).toString("utf8");
    const canonicalStoreCode = canonicalStoreIdForRawStoreId(
      file.rawStoreId ?? branchId,
      page.branches,
      storesDocument.stores,
    );
    priceDocuments.push(
      parseCarrefourPriceFullXml(xml, file.fileName, canonicalStoreCode),
    );
  }

  const promoFiles = limitedFiles(
    [...selection.promoFullByBranch.entries()].sort(([left], [right]) =>
      compareStoreIds(left, right),
    ),
    options.maxPromoFiles,
  );
  const promoInputs: PromoFileInput[] = [];
  for (const [branchId, file] of promoFiles) {
    const downloadedFile = await downloadCatalogFile({
      dir: promoDir,
      file,
      options,
      pagePath: page.path,
    });
    downloaded.push(downloadedFile);
    const canonicalStoreCode = canonicalStoreIdForRawStoreId(
      file.rawStoreId ?? branchId,
      page.branches,
      storesDocument.stores,
    );
    promoInputs.push({
      cachePath: downloadedFile.cachePath,
      canonicalStoreCode,
      fileName: file.fileName,
    });
  }

  const staging = buildCarrefourStagingPriceRows(priceDocuments);
  const promoSummary = await summarizePromoFiles(promoInputs);
  const collision = buildCarrefourSourceCodeCollisionReport(staging.rows);
  const acceptedSet = new Set(collision.acceptedItemCodes);
  const sourceCandidates = buildOperationalSourceCandidates(staging.rows, collision);

  const summary = {
    acceptedSourceCodes: acceptedSet.size,
    coverage,
    downloadedFiles: downloaded.length,
    priceDocuments: priceDocuments.length,
    priceRows: staging.rows.length,
    promoDocuments: promoInputs.length,
    promoRows: promoSummary.rowCount,
    safePromoRows: promoSummary.safePromoRows,
    stagingWarnings: staging.warnings.length,
    storeRows: storeRows.length,
  };

  const artifactPaths = {
    collision: await writeJsonArtifact(
      options.artifactDir,
      `carrefour-source-code-collision-summary-${snapshotSlug}.json`,
      reportForDetail(collision, options.reportDetail),
    ),
    manifest: await writeJsonArtifact(
      options.artifactDir,
      `carrefour-full-catalog-manifest-${snapshotSlug}.json`,
      {
        artifactKind: "carrefour_full_catalog_manifest",
        artifactVersion: "1.0",
        coverage,
        downloaded: downloaded.map(artifactDownloadedFile),
        generatedAt: new Date().toISOString(),
        page: {
          branchCount: Object.keys(page.branches).length,
          fileCount: page.files.length,
          path: page.path,
          siteUrl: options.siteUrl,
        },
        skippedFiles: selection.skippedFiles,
      },
    ),
    promoSafety: await writeJsonArtifact(
      options.artifactDir,
      `carrefour-promofull-safety-report-${snapshotSlug}.json`,
      {
        artifactKind: "carrefour_promofull_safety_report",
        artifactVersion: "1.0",
        counts: promoSummary.safetyCounts,
        generatedAt: new Date().toISOString(),
        rows: promoSummary.sampleRows,
        rowsOmitted: Math.max(0, promoSummary.rowCount - promoSummary.sampleRows.length),
        samplePolicy:
          options.reportDetail === "full"
            ? "promo_rows_streamed_with_sample_only_to_avoid_heap_pressure"
            : "first_50_rows",
      },
    ),
    stagingSummary: await writeJsonArtifact(
      options.artifactDir,
      `carrefour-full-catalog-staging-summary-${snapshotSlug}.json`,
      {
        artifactKind: "carrefour_full_catalog_staging_summary",
        artifactVersion: "1.0",
        codeKindCounts: countBy(staging.rows, (row) => row.codeClassification.barcodeKind),
        generatedAt: new Date().toISOString(),
        priceFiles: priceDocuments.map((document) => ({
          rawStoreCode: document.rawStoreCode,
          rows: document.rows.length,
          sourceFile: document.sourceFile,
          storeCode: document.storeCode,
        })),
        rowCount: staging.rows.length,
        warnings: staging.warnings,
      },
    ),
    storeCoverage: await writeJsonArtifact(
      options.artifactDir,
      `carrefour-store-metadata-coverage-${snapshotSlug}.json`,
      {
        artifactKind: "carrefour_store_metadata_coverage",
        artifactVersion: "1.0",
        branchLabels: page.branches,
        generatedAt: new Date().toISOString(),
        storeRows,
        storesDocumentCount: storesDocument.stores.length,
      },
    ),
  };

  return {
    acceptedSet,
    artifactPaths,
    collision,
    page,
    priceRows: staging.rows,
    promoInputs,
    snapshotDate,
    sourceCandidates,
    storeRows,
    summary,
    warnings: staging.warnings,
  };
}

async function writeImport(
  client: PgClient,
  prepared: Awaited<ReturnType<typeof prepareCarrefourCatalog>>,
) {
  await client.query("BEGIN");
  try {
    await client.query("SELECT pg_advisory_xact_lock($1, $2)", [
      IMPORT_LOCK_NAMESPACE,
      IMPORT_LOCK_KEY,
    ]);
    const chainId = await upsertCarrefourChain(client);
    await upsertStores(client, chainId, prepared.storeRows);
    const snapshotId = await insertImportSnapshot(client, prepared);
    await insertStagingPriceRows(client, snapshotId, prepared.priceRows);
    const promoWriteSummary = await insertPromoFilesStreaming(
      client,
      snapshotId,
      prepared.promoInputs,
    );
    await updateSnapshotPromoSummary(client, snapshotId, promoWriteSummary);
    const staleOperationalCleanup = await cleanupStaleCarrefourOperationalRows(
      client,
      chainId,
      prepared.acceptedSet,
    );
    const replacedOperationalPrices = await cleanupCarrefourOperationalPrices(
      client,
      chainId,
    );
    const sourceProductCount = await upsertSourceCandidates(
      client,
      chainId,
      prepared.sourceCandidates,
      prepared.snapshotDate,
    );
    const storePriceCount = await upsertStorePrices(
      client,
      snapshotId,
      prepared.priceRows.filter((row) => prepared.acceptedSet.has(row.itemCode)),
    );
    const chainShortCodeCandidateCount =
      await refreshCarrefourChainShortCodeCandidates(client, chainId, snapshotId);
    const regularEffectiveCount = await refreshRegularEffectivePrices(client, snapshotId);
    const safePromoEffectiveCount = await applySafePromos(client, snapshotId);

    await client.query("COMMIT");
    return {
      chainId,
      effectiveStorePrices: regularEffectiveCount,
      safePromoEffectivePrices: safePromoEffectiveCount,
      chainShortCodeCandidates: chainShortCodeCandidateCount,
      sourceProducts: sourceProductCount,
      replacedOperationalPrices,
      staleOperationalCleanup,
      stagingPriceRows: prepared.priceRows.length,
      stagingPromoRows: promoWriteSummary.rowCount,
      storePrices: storePriceCount,
      stores: prepared.storeRows.length,
      importSnapshotId: String(snapshotId),
    };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  }
}

async function cleanupStaleCarrefourOperationalRows(
  client: PgClient,
  chainId: number,
  acceptedItemCodes: Set<string>,
): Promise<StaleOperationalCleanupCounts> {
  const result = await client.query<{
    chain_short_code_candidates: number;
    effective_store_prices: number;
    identity_aliases: number;
    product_match_candidates: number;
    promotions: number;
    source_aliases: number;
    source_products: number;
    store_prices: number;
  }>(
    `
      WITH stale_source_products AS MATERIALIZED (
        SELECT id, source_item_code
        FROM source_products
        WHERE chain_id = $1
          AND raw->>'import_policy' = $3
          AND NOT (source_item_code = ANY($2::text[]))
      ),
      delete_effective_store_prices AS (
        DELETE FROM effective_store_prices
        USING stale_source_products
        WHERE effective_store_prices.source_product_id = stale_source_products.id
        RETURNING effective_store_prices.id
      ),
      delete_store_prices AS (
        DELETE FROM store_prices
        USING stale_source_products
        WHERE store_prices.source_product_id = stale_source_products.id
        RETURNING store_prices.id
      ),
      delete_chain_short_code_candidates AS (
        DELETE FROM chain_short_code_candidates
        USING stale_source_products
        WHERE chain_short_code_candidates.source_product_id = stale_source_products.id
        RETURNING chain_short_code_candidates.id
      ),
      delete_promotions AS (
        DELETE FROM promotions
        USING stale_source_products
        WHERE promotions.source_product_id = stale_source_products.id
        RETURNING promotions.id
      ),
      delete_product_match_candidates AS (
        DELETE FROM product_match_candidates
        USING stale_source_products
        WHERE product_match_candidates.left_source_product_id = stale_source_products.id
           OR product_match_candidates.right_source_product_id = stale_source_products.id
        RETURNING product_match_candidates.id
      ),
      delete_source_aliases AS (
        DELETE FROM product_aliases
        USING stale_source_products
        WHERE product_aliases.source_product_id = stale_source_products.id
        RETURNING product_aliases.id
      ),
      delete_identity_aliases AS (
        DELETE FROM product_aliases
        USING stale_source_products
        WHERE product_aliases.source_product_id IS NULL
          AND product_aliases.active = false
          AND product_aliases.reasons->>'import_policy' = $3
          AND (
            product_aliases.normalized_alias = stale_source_products.source_item_code
            OR product_aliases.normalized_alias = $4 || ':' || stale_source_products.source_item_code
          )
        RETURNING product_aliases.id
      ),
      delete_source_products AS (
        DELETE FROM source_products
        USING stale_source_products
        WHERE source_products.id = stale_source_products.id
        RETURNING source_products.id
      )
      SELECT
        (SELECT count(*)::int FROM delete_chain_short_code_candidates) AS chain_short_code_candidates,
        (SELECT count(*)::int FROM delete_effective_store_prices) AS effective_store_prices,
        (SELECT count(*)::int FROM delete_identity_aliases) AS identity_aliases,
        (SELECT count(*)::int FROM delete_product_match_candidates) AS product_match_candidates,
        (SELECT count(*)::int FROM delete_promotions) AS promotions,
        (SELECT count(*)::int FROM delete_source_aliases) AS source_aliases,
        (SELECT count(*)::int FROM delete_source_products) AS source_products,
        (SELECT count(*)::int FROM delete_store_prices) AS store_prices
    `,
    [
      chainId,
      [...acceptedItemCodes].sort(),
      IMPORT_POLICY,
      CARREFOUR_CHAIN_KEY,
    ],
  );
  const row = result.rows[0];
  return {
    chainShortCodeCandidates: row?.chain_short_code_candidates ?? 0,
    effectiveStorePrices: row?.effective_store_prices ?? 0,
    identityAliases: row?.identity_aliases ?? 0,
    productMatchCandidates: row?.product_match_candidates ?? 0,
    promotions: row?.promotions ?? 0,
    sourceAliases: row?.source_aliases ?? 0,
    sourceProducts: row?.source_products ?? 0,
    storePrices: row?.store_prices ?? 0,
  };
}

async function cleanupCarrefourOperationalPrices(
  client: PgClient,
  chainId: number,
): Promise<ReplacedOperationalPriceCounts> {
  const result = await client.query<{
    effective_store_prices: number;
    store_prices: number;
  }>(
    `
      WITH carrefour_store_prices AS MATERIALIZED (
        SELECT store_prices.id
        FROM store_prices
        JOIN source_products
          ON source_products.id = store_prices.source_product_id
        WHERE source_products.chain_id = $1
          AND source_products.raw->>'import_policy' = $2
      ),
      delete_effective_store_prices AS (
        DELETE FROM effective_store_prices
        USING carrefour_store_prices
        WHERE effective_store_prices.store_price_id = carrefour_store_prices.id
        RETURNING effective_store_prices.id
      ),
      delete_store_prices AS (
        DELETE FROM store_prices
        USING carrefour_store_prices
        WHERE store_prices.id = carrefour_store_prices.id
        RETURNING store_prices.id
      )
      SELECT
        (SELECT count(*)::int FROM delete_effective_store_prices) AS effective_store_prices,
        (SELECT count(*)::int FROM delete_store_prices) AS store_prices
    `,
    [chainId, IMPORT_POLICY],
  );
  const row = result.rows[0];
  return {
    effectiveStorePrices: row?.effective_store_prices ?? 0,
    storePrices: row?.store_prices ?? 0,
  };
}

async function upsertCarrefourChain(client: PgClient): Promise<number> {
  const result = await client.query<{ id: number }>(
    `
      INSERT INTO chains (name, hebrew_name, chain_code)
      VALUES ($1, $2, $3)
      ON CONFLICT (chain_code) DO UPDATE SET
        name = EXCLUDED.name,
        hebrew_name = EXCLUDED.hebrew_name,
        updated_at = now()
      RETURNING id
    `,
    [CARREFOUR_CHAIN_KEY, CARREFOUR_HEBREW_NAME, CARREFOUR_CHAIN_CODE],
  );
  return result.rows[0].id;
}

async function upsertStores(
  client: PgClient,
  chainId: number,
  stores: StoreUpsertRow[],
) {
  for (const batch of chunks(stores, INSERT_BATCH_SIZE)) {
    await client.query(
      `
        INSERT INTO stores
          (chain_id, external_store_id, name, address, city, store_type, raw)
        SELECT
          $1::integer,
          row.external_store_id,
          row.name,
          row.address,
          row.city,
          row.store_type,
          row.raw
        FROM jsonb_to_recordset($2::jsonb) AS row(
          external_store_id text,
          name text,
          address text,
          city text,
          store_type text,
          raw jsonb
        )
        ON CONFLICT (chain_id, external_store_id) DO UPDATE SET
          name = EXCLUDED.name,
          address = EXCLUDED.address,
          city = EXCLUDED.city,
          store_type = EXCLUDED.store_type,
          raw = EXCLUDED.raw,
          updated_at = now()
      `,
      [chainId, JSON.stringify(batch.map(dbStoreRow))],
    );
  }
}

async function insertImportSnapshot(
  client: PgClient,
  prepared: Awaited<ReturnType<typeof prepareCarrefourCatalog>>,
): Promise<number> {
  const result = await client.query<{ id: string }>(
    `
      INSERT INTO import_snapshots
        (source, snapshot_date, completed_at, status, chains, row_counts, warnings, source_metadata)
      VALUES ('portal', $1::date, now(), 'completed', $2::text[], $3::jsonb, $4::jsonb, $5::jsonb)
      RETURNING id::text
    `,
    [
      prepared.snapshotDate,
      [CARREFOUR_CHAIN_KEY],
      JSON.stringify(prepared.summary),
      JSON.stringify(prepared.warnings),
      JSON.stringify({
        artifact_paths: prepared.artifactPaths,
        import_policy: IMPORT_POLICY,
        site_path: prepared.page.path,
      }),
    ],
  );
  return Number(result.rows[0].id);
}

async function insertStagingPriceRows(
  client: PgClient,
  snapshotId: number,
  rows: CarrefourStagingPriceRow[],
) {
  for (const batch of chunks(rows, INSERT_BATCH_SIZE)) {
    await client.query(
      `
        INSERT INTO staging_price_rows
          (import_snapshot_id, source_file, chain_key, chain_code, store_code, item_code,
           item_name, manufacturer_name, item_price, unit_price, quantity_value, quantity_unit,
           price_update_date, raw)
        SELECT
          $1::bigint,
          row.source_file,
          row.chain_key,
          row.chain_code,
          row.store_code,
          row.item_code,
          row.item_name,
          row.manufacturer_name,
          row.item_price,
          row.unit_price,
          row.quantity_value,
          row.quantity_unit,
          row.price_update_date,
          row.raw
        FROM jsonb_to_recordset($2::jsonb) AS row(
          source_file text,
          chain_key text,
          chain_code text,
          store_code text,
          item_code text,
          item_name text,
          manufacturer_name text,
          item_price numeric,
          unit_price numeric,
          quantity_value numeric,
          quantity_unit text,
          price_update_date date,
          raw jsonb
        )
      `,
      [snapshotId, JSON.stringify(batch.map(dbStagingPriceRow))],
    );
  }
}

async function insertStagingPromoRows(
  client: PgClient,
  snapshotId: number,
  rows: CarrefourPromoRow[],
) {
  for (const batch of chunks(rows, INSERT_BATCH_SIZE)) {
    await client.query(
      `
        INSERT INTO staging_promo_rows
          (import_snapshot_id, source_file, chain_key, chain_code, sub_chain_code, store_code,
           promotion_id, promotion_description, promotion_update_time, start_date, end_date,
           item_code, item_type, reward_type, discounted_price, discounted_price_per_mida,
           min_qty, min_no_of_item_offered, club_id, is_coupon, is_weighted,
           safety_status, safety_reasons, safe_promo_unit_price, safe_promo_min_qty, raw)
        SELECT
          $1::bigint,
          row.source_file,
          row.chain_key,
          row.chain_code,
          row.sub_chain_code,
          row.store_code,
          row.promotion_id,
          row.promotion_description,
          row.promotion_update_time,
          row.start_date,
          row.end_date,
          row.item_code,
          row.item_type,
          row.reward_type,
          row.discounted_price,
          row.discounted_price_per_mida,
          row.min_qty,
          row.min_no_of_item_offered,
          row.club_id,
          row.is_coupon,
          row.is_weighted,
          row.safety_status,
          row.safety_reasons,
          row.safe_promo_unit_price,
          row.safe_promo_min_qty,
          row.raw
        FROM jsonb_to_recordset($2::jsonb) AS row(
          source_file text,
          chain_key text,
          chain_code text,
          sub_chain_code text,
          store_code text,
          promotion_id text,
          promotion_description text,
          promotion_update_time timestamptz,
          start_date date,
          end_date date,
          item_code text,
          item_type text,
          reward_type text,
          discounted_price numeric,
          discounted_price_per_mida numeric,
          min_qty numeric,
          min_no_of_item_offered numeric,
          club_id text,
          is_coupon boolean,
          is_weighted boolean,
          safety_status text,
          safety_reasons jsonb,
          safe_promo_unit_price numeric,
          safe_promo_min_qty numeric,
          raw jsonb
        )
      `,
      [snapshotId, JSON.stringify(batch.map(dbPromoRow))],
    );
  }
}

async function summarizePromoFiles(inputs: PromoFileInput[]): Promise<PromoSummary> {
  const summary = emptyPromoSummary();
  let processed = 0;
  for (const input of inputs) {
    const document = await parsePromoInput(input);
    mergePromoRowsIntoSummary(summary, document.rows, PROMO_SAMPLE_ROW_LIMIT);
    processed += 1;
    if (processed % 25 === 0) {
      process.stderr.write(`promofull summarized: ${processed}/${inputs.length}\n`);
    }
  }
  return summary;
}

async function insertPromoFilesStreaming(
  client: PgClient,
  snapshotId: number,
  inputs: PromoFileInput[],
): Promise<PromoSummary> {
  const summary = emptyPromoSummary();
  let processed = 0;
  for (const input of inputs) {
    const document = await parsePromoInput(input);
    await insertStagingPromoRows(client, snapshotId, document.rows);
    mergePromoRowsIntoSummary(summary, document.rows, PROMO_SAMPLE_ROW_LIMIT);
    processed += 1;
    if (processed % 10 === 0) {
      process.stderr.write(`promofull staged: ${processed}/${inputs.length}\n`);
    }
  }
  return summary;
}

async function updateSnapshotPromoSummary(
  client: PgClient,
  snapshotId: number,
  summary: PromoSummary,
) {
  await client.query(
    `
      UPDATE import_snapshots
      SET row_counts = row_counts || $2::jsonb
      WHERE id = $1
    `,
    [
      snapshotId,
      JSON.stringify({
        promoRows: summary.rowCount,
        safePromoRows: summary.safePromoRows,
      }),
    ],
  );
}

async function parsePromoInput(input: PromoFileInput) {
  const xml = gunzipSync(await readFile(input.cachePath)).toString("utf8");
  return parseCarrefourPromoFullXml(xml, input.fileName, input.canonicalStoreCode);
}

function emptyPromoSummary(): PromoSummary {
  return {
    rowCount: 0,
    safePromoRows: 0,
    safetyCounts: {},
    sampleRows: [],
  };
}

function mergePromoRowsIntoSummary(
  summary: PromoSummary,
  rows: CarrefourPromoRow[],
  sampleLimit: number,
) {
  for (const row of rows) {
    summary.rowCount += 1;
    summary.safetyCounts[row.safetyStatus] =
      (summary.safetyCounts[row.safetyStatus] ?? 0) + 1;
    if (row.safetyStatus === "safe_effective_price") summary.safePromoRows += 1;
    if (summary.sampleRows.length < sampleLimit) summary.sampleRows.push(row);
  }
}

async function upsertSourceCandidates(
  client: PgClient,
  chainId: number,
  candidates: OperationalSourceCandidate[],
  snapshotDate: string,
) {
  let written = 0;
  for (const candidate of candidates) {
    const canonicalId = await ensureCanonicalProduct(client, candidate);
    await client.query(
      `
        INSERT INTO source_products
          (chain_id, source_item_code, source_item_name, normalized_name, manufacturer_name,
           quantity_value, quantity_unit, unit_of_measure, barcode_kind, is_weighted,
           first_snapshot_date, last_snapshot_date, raw)
        VALUES
          ($1, $2, $3, $4, $5, $6, $7, $8, $9, false, $10::date, $10::date, $11::jsonb)
        ON CONFLICT (chain_id, source_item_code) DO UPDATE SET
          source_item_name = EXCLUDED.source_item_name,
          normalized_name = EXCLUDED.normalized_name,
          manufacturer_name = EXCLUDED.manufacturer_name,
          quantity_value = EXCLUDED.quantity_value,
          quantity_unit = EXCLUDED.quantity_unit,
          unit_of_measure = EXCLUDED.unit_of_measure,
          barcode_kind = EXCLUDED.barcode_kind,
          is_weighted = false,
          last_snapshot_date = EXCLUDED.last_snapshot_date,
          raw = EXCLUDED.raw,
          updated_at = now()
      `,
      [
        chainId,
        candidate.itemCode,
        candidate.itemName,
        candidate.normalizedName,
        candidate.manufacturerName,
        candidate.quantityValue,
        candidate.quantityUnit,
        candidate.unitOfMeasure,
        candidate.barcodeKind,
        snapshotDate,
        JSON.stringify({
          carrefour_canonical_product_id: String(canonicalId),
          customer_facing_cheaper_eligible: true,
          exact_private_code_requires_receipt_chain:
            candidate.barcodeKind === "chain_private",
          identity_alias: candidate.identityAlias,
          identity_rule: candidate.identityRule,
          import_policy: IMPORT_POLICY,
        }),
      ],
    );
    written += 1;
    if (written % 1_000 === 0) {
      process.stderr.write(`source_products upserted: ${written}\n`);
    }
  }
  return written;
}

async function ensureCanonicalProduct(
  client: PgClient,
  candidate: OperationalSourceCandidate,
): Promise<number> {
  const aliasType = candidate.barcodeKind === "chain_private" ? "manual" : "barcode";
  const aliasCreationMethod =
    candidate.barcodeKind === "chain_private" ? "manual_review" : "barcode_global";
  const existing = await client.query<{ canonical_product_id: string }>(
    `
      SELECT canonical_product_id::text
      FROM product_aliases
      WHERE normalized_alias = $1
        AND alias_type = $2
        AND alias_creation_method = $3
        AND active = false
        AND source_product_id IS NULL
      ORDER BY id ASC
      LIMIT 1
    `,
    [candidate.identityAlias, aliasType, aliasCreationMethod],
  );
  if (existing.rows[0]?.canonical_product_id) {
    return Number(existing.rows[0].canonical_product_id);
  }

  const inserted = await client.query<{ id: string }>(
    `
      INSERT INTO canonical_products
        (canonical_name, normalized_name, manufacturer_name, quantity_value, quantity_unit, review_status)
      VALUES ($1, $2, $3, $4, $5, 'needs_review')
      RETURNING id::text
    `,
    [
      candidate.itemName,
      candidate.normalizedName,
      candidate.manufacturerName,
      candidate.quantityValue,
      candidate.quantityUnit,
    ],
  );
  const canonicalId = Number(inserted.rows[0].id);
  await client.query(
    `
      INSERT INTO product_aliases
        (canonical_product_id, source_product_id, alias_name, normalized_alias, alias_type,
         alias_creation_method, confidence, active, reasons, reviewed_at)
      VALUES ($1, NULL, $2, $3, $4, $5, 0, false, $6::jsonb, NULL)
    `,
    [
      canonicalId,
      candidate.identityAlias,
      candidate.identityAlias,
      aliasType,
      aliasCreationMethod,
      JSON.stringify({
        activation_blockers: [
          "active_aliases_require_manifest_evaluator_gate",
          "fuzzy_matching_disabled",
        ],
        barcode_kind: candidate.barcodeKind,
        customer_facing_cheaper_eligible: true,
        identity_rule: candidate.identityRule,
        import_policy: IMPORT_POLICY,
        seed_policy: SEED_ALIAS_POLICY,
      }),
    ],
  );
  return canonicalId;
}

async function upsertStorePrices(
  client: PgClient,
  snapshotId: number,
  rows: CarrefourStagingPriceRow[],
) {
  let written = 0;
  for (const batch of chunks(rows, INSERT_BATCH_SIZE)) {
    const result = await client.query(
      `
        WITH input_rows AS (
          SELECT *
          FROM jsonb_to_recordset($2::jsonb) AS row(
            store_code text,
            item_code text,
            item_price numeric,
            unit_price numeric,
            price_update_date date,
            snapshot_date date
          )
        )
        INSERT INTO store_prices
          (store_id, source_product_id, canonical_product_id, import_snapshot_id,
           price, unit_price, price_update_date, snapshot_date, source)
        SELECT
          stores.id,
          source_products.id,
          COALESCE(global_alias.canonical_product_id, private_alias.canonical_product_id),
          $1::bigint,
          input_rows.item_price,
          input_rows.unit_price,
          input_rows.price_update_date,
          input_rows.snapshot_date,
          'portal'
        FROM input_rows
        JOIN chains ON chains.chain_code = $3
        JOIN stores
          ON stores.chain_id = chains.id
         AND stores.external_store_id = input_rows.store_code
        JOIN source_products
          ON source_products.chain_id = chains.id
         AND source_products.source_item_code = input_rows.item_code
        LEFT JOIN LATERAL (
          SELECT canonical_product_id
          FROM product_aliases
          WHERE normalized_alias = input_rows.item_code
            AND alias_type = 'barcode'
            AND alias_creation_method = 'barcode_global'
            AND active = false
            AND source_product_id IS NULL
          ORDER BY id ASC
          LIMIT 1
        ) global_alias ON true
        LEFT JOIN LATERAL (
          SELECT canonical_product_id
          FROM product_aliases
          WHERE normalized_alias = $4 || ':' || input_rows.item_code
            AND alias_type = 'manual'
            AND alias_creation_method = 'manual_review'
            AND active = false
            AND source_product_id IS NULL
          ORDER BY id ASC
          LIMIT 1
        ) private_alias ON true
        WHERE COALESCE(global_alias.canonical_product_id, private_alias.canonical_product_id) IS NOT NULL
        ON CONFLICT (store_id, source_product_id, snapshot_date) DO UPDATE SET
          canonical_product_id = EXCLUDED.canonical_product_id,
          import_snapshot_id = EXCLUDED.import_snapshot_id,
          price = EXCLUDED.price,
          unit_price = EXCLUDED.unit_price,
          price_update_date = EXCLUDED.price_update_date,
          source = 'portal',
          imported_at = now()
      `,
      [
        snapshotId,
        JSON.stringify(batch.map(dbStorePriceRow)),
        CARREFOUR_CHAIN_CODE,
        CARREFOUR_CHAIN_KEY,
      ],
    );
    written += result.rowCount ?? batch.length;
  }
  return written;
}

async function refreshCarrefourChainShortCodeCandidates(
  client: PgClient,
  chainId: number,
  snapshotId: number,
) {
  const sourceRows = await loadChainShortCodeSourceRows(client, chainId);
  const candidateRows = buildChainShortCodeCandidateRows(sourceRows).filter(
    (row) => row.chainKey === CARREFOUR_CHAIN_KEY,
  );

  await client.query(
    `
      DELETE FROM chain_short_code_candidates
      WHERE chain_key = $1
    `,
    [CARREFOUR_CHAIN_KEY],
  );

  if (candidateRows.length === 0) return 0;

  let written = 0;
  for (const batch of chunks(candidateRows, INSERT_BATCH_SIZE)) {
    const result = await client.query(
      `
        WITH input_rows AS (
          SELECT *
          FROM jsonb_to_recordset($1::jsonb) AS row(
            chain_key text,
            short_code text,
            global_item_code text,
            canonical_product_id bigint,
            source_product_id bigint,
            suffix_length integer,
            candidate_status text,
            blockers jsonb,
            evidence jsonb
          )
        )
        INSERT INTO chain_short_code_candidates
          (chain_key, short_code, global_item_code, canonical_product_id,
           source_product_id, suffix_length, candidate_status, blockers,
           evidence, import_snapshot_id)
        SELECT
          chain_key,
          short_code,
          global_item_code,
          canonical_product_id,
          source_product_id,
          suffix_length,
          candidate_status,
          blockers,
          evidence,
          $2::bigint
        FROM input_rows
        ON CONFLICT (chain_key, short_code, global_item_code, source_product_id) DO UPDATE SET
          canonical_product_id = EXCLUDED.canonical_product_id,
          suffix_length = EXCLUDED.suffix_length,
          candidate_status = EXCLUDED.candidate_status,
          blockers = EXCLUDED.blockers,
          evidence = EXCLUDED.evidence,
          import_snapshot_id = EXCLUDED.import_snapshot_id,
          updated_at = now()
      `,
      [JSON.stringify(batch.map(dbChainShortCodeCandidateRow)), snapshotId],
    );
    written += result.rowCount ?? batch.length;
  }

  return written;
}

async function loadChainShortCodeSourceRows(
  client: PgClient,
  chainId: number,
): Promise<ChainShortCodeSourceRow[]> {
  const result = await client.query<{
    barcode_kind: string;
    canonical_name: string;
    canonical_product_id: string;
    chain_code: string | null;
    chain_hebrew_name: string | null;
    chain_name: string | null;
    pack_count: number | null;
    quantity_unit: string | null;
    quantity_value: number | null;
    source_item_code: string;
    source_item_name: string;
    source_product_id: string;
  }>(
    `
      SELECT
        chains.chain_code,
        chains.name AS chain_name,
        chains.hebrew_name AS chain_hebrew_name,
        source_products.id::text AS source_product_id,
        source_products.source_item_code,
        source_products.source_item_name,
        source_products.barcode_kind,
        canonical_products.id::text AS canonical_product_id,
        canonical_products.canonical_name,
        source_products.quantity_value::float8 AS quantity_value,
        source_products.quantity_unit,
        source_products.pack_count
      FROM source_products
      JOIN chains ON chains.id = source_products.chain_id
      JOIN canonical_products
        ON canonical_products.id = (source_products.raw->>'carrefour_canonical_product_id')::bigint
      WHERE source_products.chain_id = $1
        AND source_products.raw->>'import_policy' = $2
      ORDER BY source_products.source_item_code ASC
    `,
    [chainId, IMPORT_POLICY],
  );

  return result.rows.map((row) => ({
    barcodeKind: row.barcode_kind,
    canonicalName: row.canonical_name,
    canonicalProductId: row.canonical_product_id,
    chainCode: row.chain_code,
    chainHebrewName: row.chain_hebrew_name,
    chainName: row.chain_name,
    packCount: row.pack_count == null ? null : Number(row.pack_count),
    quantityUnit: row.quantity_unit,
    quantityValue: row.quantity_value == null ? null : Number(row.quantity_value),
    sourceItemCode: row.source_item_code,
    sourceItemName: row.source_item_name,
    sourceProductId: row.source_product_id,
  }));
}

function dbChainShortCodeCandidateRow(row: ChainShortCodeCandidateRow) {
  return {
    chain_key: row.chainKey,
    short_code: row.shortCode,
    global_item_code: row.globalItemCode,
    canonical_product_id: row.canonicalProductId,
    source_product_id: row.sourceProductId,
    suffix_length: row.suffixLength,
    candidate_status: row.candidateStatus,
    blockers: row.blockers,
    evidence: row.evidence,
  };
}

async function refreshRegularEffectivePrices(client: PgClient, snapshotId: number) {
  await client.query(
    `
      DELETE FROM effective_store_prices
      USING store_prices
      WHERE effective_store_prices.store_price_id = store_prices.id
        AND store_prices.import_snapshot_id = $1
        AND effective_store_prices.promo_import_snapshot_id IS NULL
    `,
    [snapshotId],
  );
  const result = await client.query(
    `
      INSERT INTO effective_store_prices
        (store_price_id, store_id, source_product_id, canonical_product_id,
         price_import_snapshot_id, promo_import_snapshot_id, promo_staging_row_id,
         snapshot_date, regular_price, safe_promo_unit_price, safe_promo_min_qty,
         effective_price, effective_price_source, promo_status, reasons)
      SELECT
        store_prices.id,
        store_prices.store_id,
        store_prices.source_product_id,
        store_prices.canonical_product_id,
        store_prices.import_snapshot_id,
        NULL,
        NULL,
        store_prices.snapshot_date,
        store_prices.price,
        NULL,
        NULL,
	        store_prices.price,
	        'regular_price',
	        'regular_price',
	        jsonb_build_object('import_policy', $2::text)
      FROM store_prices
      JOIN source_products ON source_products.id = store_prices.source_product_id
      JOIN chains ON chains.id = source_products.chain_id
      WHERE store_prices.import_snapshot_id = $1
        AND chains.chain_code = $3
        AND store_prices.price IS NOT NULL
    `,
    [snapshotId, IMPORT_POLICY, CARREFOUR_CHAIN_CODE],
  );
  return result.rowCount ?? 0;
}

async function applySafePromos(client: PgClient, snapshotId: number) {
  const result = await client.query(
    `
      WITH safe_promos AS (
        SELECT DISTINCT ON (store_prices.id)
          staging_promo_rows.id AS promo_staging_row_id,
          staging_promo_rows.safe_promo_unit_price,
          staging_promo_rows.safe_promo_min_qty,
          store_prices.id AS store_price_id,
          store_prices.store_id,
          store_prices.source_product_id,
          store_prices.canonical_product_id,
          store_prices.import_snapshot_id,
          store_prices.snapshot_date,
          store_prices.price AS regular_price
        FROM staging_promo_rows
        JOIN chains ON chains.chain_code = staging_promo_rows.chain_code
        JOIN stores
          ON stores.chain_id = chains.id
         AND stores.external_store_id = staging_promo_rows.store_code
        JOIN source_products
          ON source_products.chain_id = chains.id
         AND source_products.source_item_code = staging_promo_rows.item_code
        JOIN store_prices
          ON store_prices.store_id = stores.id
         AND store_prices.source_product_id = source_products.id
         AND store_prices.import_snapshot_id = $1
        WHERE staging_promo_rows.import_snapshot_id = $1
          AND staging_promo_rows.safety_status = 'safe_effective_price'
          AND staging_promo_rows.safe_promo_unit_price IS NOT NULL
          AND store_prices.price IS NOT NULL
        ORDER BY store_prices.id, staging_promo_rows.safe_promo_unit_price ASC, staging_promo_rows.id ASC
      )
      INSERT INTO effective_store_prices
        (store_price_id, store_id, source_product_id, canonical_product_id,
         price_import_snapshot_id, promo_import_snapshot_id, promo_staging_row_id,
         snapshot_date, regular_price, safe_promo_unit_price, safe_promo_min_qty,
         effective_price, effective_price_source, promo_status, reasons)
      SELECT
        store_price_id,
        store_id,
        source_product_id,
        canonical_product_id,
        import_snapshot_id,
        $1,
        promo_staging_row_id,
        snapshot_date,
        regular_price,
        safe_promo_unit_price,
        safe_promo_min_qty,
        LEAST(regular_price, safe_promo_unit_price),
	        CASE
	          WHEN safe_promo_unit_price < regular_price THEN 'safe_promo'
	          ELSE 'regular_price'
	        END,
	        'safe_effective_price',
	        jsonb_build_object('import_policy', $2::text)
      FROM safe_promos
      ON CONFLICT (store_price_id, promo_import_snapshot_id) DO UPDATE SET
        promo_staging_row_id = EXCLUDED.promo_staging_row_id,
        regular_price = EXCLUDED.regular_price,
        safe_promo_unit_price = EXCLUDED.safe_promo_unit_price,
        safe_promo_min_qty = EXCLUDED.safe_promo_min_qty,
        effective_price = EXCLUDED.effective_price,
        effective_price_source = EXCLUDED.effective_price_source,
        promo_status = EXCLUDED.promo_status,
        reasons = EXCLUDED.reasons,
        updated_at = now()
    `,
    [snapshotId, IMPORT_POLICY],
  );
  return result.rowCount ?? 0;
}

function buildOperationalSourceCandidates(
  rows: CarrefourStagingPriceRow[],
  collision: CarrefourCollisionReport,
): OperationalSourceCandidate[] {
  const acceptedSet = new Set(collision.acceptedItemCodes);
  const byCode = new Map<string, CarrefourStagingPriceRow>();
  for (const row of rows) {
    if (!acceptedSet.has(row.itemCode) || byCode.has(row.itemCode)) continue;
    byCode.set(row.itemCode, row);
  }
  return [...byCode.values()].map((row) => {
    const barcodeKind = row.codeClassification.barcodeKind;
    return {
      barcodeKind,
      identityAlias:
        barcodeKind === "chain_private"
          ? `${CARREFOUR_CHAIN_KEY}:${row.itemCode}`
          : row.itemCode,
      identityRule:
        barcodeKind === "chain_private"
          ? "carrefour_chain_private_exact_code_with_receipt_context"
          : "same_valid_global_barcode",
      itemCode: row.itemCode,
      itemName: row.itemName,
      manufacturerName: row.manufacturerName,
      normalizedName: row.normalizedName,
      quantityUnit: row.quantityUnit,
      quantityValue: row.quantityValue,
      unitOfMeasure: row.unitOfMeasure,
    };
  });
}

function buildStoreUpsertRows({
  branchLabels,
  priceBranchIds,
  stores,
}: {
  branchLabels: Record<string, string>;
  priceBranchIds: string[];
  stores: CarrefourStoreMetadata[];
}): StoreUpsertRow[] {
  const byNormalized = new Map(
    stores.map((store) => [store.storeId.replace(/^0+(?=\d)/u, ""), store]),
  );
  const rows = new Map<string, StoreUpsertRow>();

  for (const [branchId, pickerLabel] of Object.entries(branchLabels)) {
    const normalized = branchId.replace(/^0+(?=\d)/u, "");
    const official = byNormalized.get(normalized);
    rows.set(branchId, {
      address: official?.address ?? null,
      city: null,
      externalStoreId: branchId,
      name: official?.storeName ?? pickerLabel,
      raw: {
        ...(official?.raw ?? {}),
        city_code: official?.cityCode ?? null,
        normalized_store_id: normalized,
        official_store_id: official?.storeId ?? null,
        picker_label: pickerLabel,
      },
      storeType: official?.storeType ?? null,
    });
  }

  for (const store of stores) {
    if (rows.has(store.storeId)) continue;
    rows.set(store.storeId, {
      address: store.address,
      city: null,
      externalStoreId: store.storeId,
      name: store.storeName ?? store.pickerLabel,
      raw: {
        ...store.raw,
        city_code: store.cityCode,
        normalized_store_id: store.storeId.replace(/^0+(?=\d)/u, ""),
      },
      storeType: store.storeType,
    });
  }

  for (const branchId of priceBranchIds) {
    if (rows.has(branchId)) continue;
    rows.set(branchId, {
      address: null,
      city: null,
      externalStoreId: branchId,
      name: branchLabels[branchId] ?? `Carrefour store ${branchId}`,
      raw: {
        metadata_status: "missing_from_stores_xml",
        normalized_store_id: branchId.replace(/^0+(?=\d)/u, ""),
        picker_label: branchLabels[branchId] ?? null,
      },
      storeType: null,
    });
  }

  return [...rows.values()].sort((left, right) =>
    compareStoreIds(left.externalStoreId, right.externalStoreId),
  );
}

async function downloadCatalogFile({
  dir,
  file,
  options,
  pagePath,
}: {
  dir: string;
  file: CarrefourFileRef;
  options: Options;
  pagePath: string;
}): Promise<DownloadedFile> {
  await mkdir(dir, { recursive: true });
  const cachePath = path.join(dir, file.fileName);
  if (!options.skipDownload || !(await exists(cachePath))) {
    const url = new URL(`${pagePath}/${file.fileName}`, options.siteUrl).toString();
    const buffer = await fetchBuffer(url, options.networkTimeoutMs);
    await writeFile(cachePath, buffer);
  }
  const buffer = await readFile(cachePath);
  return {
    bytes: (await stat(cachePath)).size,
    cachePath,
    family: file.family,
    fileName: file.fileName,
    sha256: sha256(buffer),
    sourceUrl: new URL(`${pagePath}/${file.fileName}`, options.siteUrl).toString(),
  };
}

async function fetchText(url: string, timeoutMs: number): Promise<string> {
  const response = await fetchWithTimeout(url, timeoutMs);
  return response.text();
}

async function fetchBuffer(url: string, timeoutMs: number): Promise<Buffer> {
  const response = await fetchWithTimeout(url, timeoutMs);
  return Buffer.from(await response.arrayBuffer());
}

async function fetchWithTimeout(url: string, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} while fetching ${url}`);
    }
    return response;
  } finally {
    clearTimeout(timer);
  }
}

async function writeJsonArtifact(
  artifactDir: string,
  fileName: string,
  value: unknown,
): Promise<string> {
  await mkdir(artifactDir, { recursive: true });
  const filePath = path.join(artifactDir, fileName);
  await writeFile(filePath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
  return path.relative(REPO_ROOT, filePath);
}

function dbStoreRow(row: StoreUpsertRow) {
  return {
    address: row.address,
    city: row.city,
    external_store_id: row.externalStoreId,
    name: row.name,
    raw: row.raw,
    store_type: row.storeType,
  };
}

function dbStagingPriceRow(row: CarrefourStagingPriceRow) {
  return {
    chain_code: row.chainCode,
    chain_key: row.chainKey,
    item_code: row.itemCode,
    item_name: row.itemName,
    item_price: row.itemPrice,
    manufacturer_name: row.manufacturerName,
    price_update_date: row.priceUpdateDate,
    quantity_unit: row.quantityUnit,
    quantity_value: row.quantityValue,
    raw: row.raw,
    source_file: row.sourceFile,
    store_code: row.storeCode,
    unit_price: row.unitPrice,
  };
}

function dbPromoRow(row: CarrefourPromoRow) {
  return {
    chain_code: row.chainCode,
    chain_key: row.chainKey,
    club_id: row.clubId,
    discounted_price: nonNegativeNumberOrNull(row.discountedPrice),
    discounted_price_per_mida: nonNegativeNumberOrNull(row.discountedPricePerMida),
    end_date: row.endDate,
    is_coupon: row.isCoupon,
    is_weighted: row.isWeighted,
    item_code: row.itemCode,
    item_type: row.itemType,
    min_no_of_item_offered: nonNegativeNumberOrNull(row.minNoOfItemOffered),
    min_qty: positiveNumberOrNull(row.minQty),
    promotion_description: row.promotionDescription,
    promotion_id: row.promotionId,
    promotion_update_time: row.promotionUpdateDate,
    raw: row.raw,
    reward_type: row.rewardType,
    safe_promo_min_qty: positiveNumberOrNull(row.safePromoMinQty),
    safe_promo_unit_price: nonNegativeNumberOrNull(row.safePromoUnitPrice),
    safety_reasons: row.safetyReasons,
    safety_status: row.safetyStatus,
    source_file: row.sourceFile,
    start_date: row.startDate,
    store_code: row.storeCode,
    sub_chain_code: row.subChainCode,
  };
}

function positiveNumberOrNull(value: number | null): number | null {
  return value !== null && Number.isFinite(value) && value > 0 ? value : null;
}

function nonNegativeNumberOrNull(value: number | null): number | null {
  return value !== null && Number.isFinite(value) && value >= 0 ? value : null;
}

function dbStorePriceRow(row: CarrefourStagingPriceRow) {
  return {
    item_code: row.itemCode,
    item_price: row.itemPrice,
    price_update_date: row.priceUpdateDate,
    snapshot_date: row.snapshotDate,
    store_code: row.storeCode,
    unit_price: row.unitPrice,
  };
}

function reportForDetail(
  collision: CarrefourCollisionReport,
  detail: Options["reportDetail"],
) {
  if (detail === "full") return collision;
  return {
    ...collision,
    items: collision.items.slice(0, 100),
    itemsOmitted: Math.max(0, collision.items.length - 100),
  };
}

function limitedFiles<T>(rows: T[], limit: number | null): T[] {
  return limit === null ? rows : rows.slice(0, limit);
}

function artifactDownloadedFile(file: DownloadedFile): DownloadedFile {
  return {
    ...file,
    cachePath: path.relative(REPO_ROOT, file.cachePath),
  };
}

function countBy<T>(rows: T[], keyForRow: (row: T) => string) {
  const counts: Record<string, number> = {};
  for (const row of rows) counts[keyForRow(row)] = (counts[keyForRow(row)] ?? 0) + 1;
  return counts;
}

function chunks<T>(rows: T[], size: number): T[][] {
  const result: T[][] = [];
  for (let index = 0; index < rows.length; index += size) {
    result.push(rows.slice(index, index + size));
  }
  return result;
}

function sha256(buffer: Buffer | string): string {
  return createHash("sha256").update(buffer).digest("hex");
}

function dateFromPath(value: string): string | null {
  const match = value.match(/^(\d{4})(\d{2})(\d{2})$/u);
  if (!match) return null;
  return `${match[1]}-${match[2]}-${match[3]}`;
}

function requireNextArg(argv: string[], index: number, flag: string): string {
  const value = argv[index + 1];
  if (!value || value.startsWith("--")) throw new Error(`${flag} requires a value.`);
  return value;
}

function positiveInteger(value: string, flag: string): number {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`${flag} must be a positive integer.`);
  }
  return parsed;
}

async function exists(filePath: string): Promise<boolean> {
  try {
    await stat(filePath);
    return true;
  } catch {
    return false;
  }
}

async function configureDatabaseSession(client: PgClient) {
  await client.query("SET lock_timeout = '10s'");
  await client.query("SET statement_timeout = '20min'");
}

function printHelp() {
  process.stdout.write(`Usage: pnpm --dir web tsx scripts/db/import-carrefour-full-catalog.ts [options]

Options:
  --write                       Write staging and runtime rows to local Postgres.
  --database-url <url>           Local Postgres URL. Defaults to ${DEFAULT_DATABASE_URL}; ambient DATABASE_URL is ignored.
  --site-url <url>               Carrefour transparency site URL.
  --cache-root <path>            Raw cache root.
  --artifact-dir <path>          Evidence artifact output directory.
  --skip-download                Reuse files already present in the cache.
  --max-price-files <n>          Limit PriceFull files for smoke runs.
  --max-promo-files <n>          Limit PromoFull files for smoke runs.
  --network-timeout-ms <n>       Per-request timeout.
  --report-detail summary|full   Include full row-level artifacts only when requested.
`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.stack : error);
  process.exit(1);
});
