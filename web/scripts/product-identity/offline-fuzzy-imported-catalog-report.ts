import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

import {
  classifySourceCode,
  normalizeProductName,
  scoreOfflineProductCandidatePairs,
  type OfflineMatchHardGateKey,
  type OfflineMatchProductIdentity,
  type OfflineMatchScoreBand,
  type OfflineProductCandidatePair,
  type OfflineProductCandidatePairScore,
} from "../../src/lib/product-identity";
import { tokenizeProductNameForCandidateScoring } from "../../src/lib/product-identity/hebrew-token-variants";

const require = createRequire(import.meta.url);
const { Client } = require("pg") as {
  Client: new (config: PgClientConfig) => PgClient;
};

const WEB_ROOT = process.cwd();
const REPO_ROOT = path.resolve(WEB_ROOT, "..");
const DEFAULT_COVERAGE_PATH = path.join(
  REPO_ROOT,
  "docs/data/receipt-overlap-coverage-2026-06-17.json",
);
const NOISE_NAME_TOKENS = new Set([
  "אישי",
  "הנחה",
  "ימ",
  "מבצע",
  "מבצעים",
  "קופ",
  "קופה",
  "ש",
]);
const SOURCE_INDEPENDENT_CONTAINED_PACKAGE_REVIEW_BLOCKER =
  "source_independent_contained_package_review_only";
const PRIVATE_CODE_GLOBAL_SUFFIX_REVIEW_BLOCKER =
  "private_code_global_suffix_review_only";
const CONTAINED_PACKAGE_MIN_SCORE = 0.5;
const CONTAINED_PACKAGE_MIN_TOKEN_JACCARD = 0.65;
const CONTAINED_PACKAGE_MIN_UNGATED_GAP = 0.08;
const PRIVATE_CODE_SUFFIX_MIN_LENGTH = 6;
const PRIVATE_CODE_SUFFIX_MIN_SCORE = 0.35;
const PRIVATE_CODE_SUFFIX_MIN_TOKEN_JACCARD = 0.55;
const PRIVATE_CODE_SUFFIX_ALLOWED_HARD_GATES = new Set<OfflineMatchHardGateKey>([
  "private_code_without_chain_context",
  "ambiguous_score_tie",
]);

interface PgClientConfig {
  connectionString: string;
  ssl?: false | { ca?: string; rejectUnauthorized: boolean };
}

interface PgQueryResult<Row> {
  rows: Row[];
}

interface PgClient {
  connect(): Promise<void>;
  end(): Promise<void>;
  query<Row>(text: string, values?: unknown[]): Promise<PgQueryResult<Row>>;
}

interface CliOptions {
  catalogFixturePath: string | null;
  coveragePath: string;
  maxCandidatesPerRow: number;
  receiptSourceContextPath: string | null;
}

interface ParsedReceiptRow {
  chain_code: string | null;
  chain_key: string | null;
  row_key: string;
  receipt_id: string;
  row_id: string;
  code: string | null;
  code_shape: string;
  name: string;
  normalized_name: string;
  source_context_status: string | null;
  store_ref: string | null;
  line_total: number | null;
}

interface ImportedCatalogSourceRow {
  barcode_kind: string | null;
  brand: string | null;
  chain_code: string | null;
  chain_key: string | null;
  canonical_key: string | null;
  external_store_id: string | null;
  manufacturer_name: string | null;
  normalized_name: string;
  quantity_unit: string | null;
  quantity_value: number | null;
  source_item_code: string;
  source_item_name: string;
  source_product_id: string;
  store_ref: string | null;
  unit_of_measure: string | null;
}

interface ImportedCatalogPriceRow {
  chain_code: string | null;
  external_store_id: string | null;
  price: number | null;
  price_update_date: string | null;
  snapshot_date: string;
  source_item_code: string | null;
  source_product_id: string;
  store_name: string | null;
}

interface ImportedCatalogProduct {
  canonical_product_id: string;
  canonical_key: string | null;
  canonical_name: string;
  normalized_name: string;
  brand: string | null;
  manufacturer_name: string | null;
  category: string | null;
  quantity_value: number | null;
  quantity_unit: string | null;
  pack_count: number | null;
  barcode_aliases: string[];
  source_rows: ImportedCatalogSourceRow[];
  current_prices: ImportedCatalogPriceRow[];
}

interface CandidateMetadata {
  catalogProduct: ImportedCatalogProduct;
  receiptRow: ParsedReceiptRow;
}

interface CatalogSearchEntry {
  chainKeys: Set<string>;
  meaningfulTokens: Set<string>;
  product: ImportedCatalogProduct;
  sourceCodes: string[];
}

interface ReceiptSourceContext {
  chain_code: string | null;
  chain_key: string | null;
  external_store_id: string | null;
  receipt_id: string;
  source_context_status: string | null;
  store_ref: string | null;
}

interface ImportedCatalogCandidateOutput {
  pair_id: string;
  canonical_product_id: string;
  canonical_key: string | null;
  canonical_name: string;
  barcode_aliases: string[];
  current_price_count: number;
  source_row_count: number;
  score: number;
  score_band: OfflineMatchScoreBand;
  hard_gates: OfflineMatchHardGateKey[];
  blockers: string[];
  may_auto_accept: false;
  may_activate_alias: false;
  may_match_runtime: false;
  may_enable_fuzzy_matching: false;
}

interface ImportedCatalogRowCandidates {
  chain_code: string | null;
  chain_key: string | null;
  row_key: string;
  receipt_id: string;
  row_id: string;
  code: string | null;
  code_shape: string;
  parsed_name: string;
  normalized_name: string;
  source_context_status: string | null;
  store_ref: string | null;
  line_total: number | null;
  top_candidates: ImportedCatalogCandidateOutput[];
}

interface OfflineFuzzyImportedCatalogReport {
  artifact: "offline_fuzzy_imported_catalog_report";
  artifact_version: "1.0";
  status: "blocked_review_only_offline_fuzzy_imported_catalog";
  generated_at: string;
  input_refs: {
    coverage_ref: string;
    catalog_ref: "postgres_imported_catalog" | string;
    receipt_source_context_ref: string | null;
  };
  input_counts: {
    parsed_rows: number;
    parsed_rows_with_names: number;
    receipt_source_contexts_loaded: number;
    receipt_source_contexts_applied: number;
    catalog_canonical_products: number;
    catalog_source_rows: number;
    catalog_current_price_rows: number;
    candidate_pairs_considered: number;
    candidate_pairs_prefiltered: number;
    candidate_pairs_scored: number;
  };
  score_band_counts: Record<string, number>;
  hard_gate_counts: Record<string, number>;
  rows_with_review_candidates: number;
  rows_with_strong_review_candidates: number;
  ambiguous_pair_count: number;
  ambiguous_pair_ids_truncated: boolean;
  ambiguous_pair_ids: string[];
  row_candidates: ImportedCatalogRowCandidates[];
  capability_flags: {
    mayAutoAcceptAliases: false;
    mayActivateAliases: false;
    mayMatchRuntime: false;
    mayEnableFuzzyMatching: false;
    mayWriteDb: false;
    mayPromoteLiveProof: false;
  };
  blockers: string[];
}

interface DbCatalogRow {
  barcode_aliases: unknown;
  brand: string | null;
  canonical_key: string | null;
  canonical_name: string;
  canonical_product_id: string | number;
  category: string | null;
  current_prices: unknown;
  manufacturer_name: string | null;
  normalized_name: string;
  pack_count: number | string | null;
  quantity_unit: string | null;
  quantity_value: number | string | null;
  source_rows: unknown;
}

function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    catalogFixturePath: null,
    coveragePath: DEFAULT_COVERAGE_PATH,
    maxCandidatesPerRow: 5,
    receiptSourceContextPath: null,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--") continue;

    if (arg === "--catalog-fixture") {
      options.catalogFixturePath = path.resolve(requireNextArg(argv, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--coverage") {
      options.coveragePath = path.resolve(requireNextArg(argv, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--max-candidates-per-row") {
      options.maxCandidatesPerRow = parsePositiveInteger(
        requireNextArg(argv, index, arg),
        arg,
      );
      index += 1;
      continue;
    }

    if (arg === "--receipt-source-context") {
      options.receiptSourceContextPath = path.resolve(requireNextArg(argv, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--format=json" || arg === "--format") {
      if (arg === "--format") {
        const value = requireNextArg(argv, index, arg);
        if (value !== "json") throw new Error(`Unsupported --format value: ${value}`);
        index += 1;
      }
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

function requireNextArg(argv: string[], index: number, flag: string): string {
  const value = argv[index + 1];
  if (!value || value.startsWith("--")) {
    throw new Error(`Missing value for ${flag}`);
  }
  return value;
}

function parsePositiveInteger(value: string, flag: string): number {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`${flag} requires a positive integer.`);
  }
  return parsed;
}

async function run(options: CliOptions): Promise<OfflineFuzzyImportedCatalogReport> {
  const coverage = loadJson(options.coveragePath);
  const receiptSourceContexts = options.receiptSourceContextPath
    ? loadReceiptSourceContexts(options.receiptSourceContextPath, options.coveragePath)
    : new Map<string, ReceiptSourceContext>();
  const receiptRows = collectParsedReceiptRows(coverage, receiptSourceContexts);
  const catalogProducts = options.catalogFixturePath
    ? loadCatalogFixture(options.catalogFixturePath)
    : await loadImportedCatalogFromDatabase();
  const { candidatePairsConsidered, metadataByPairId, pairs } = buildCandidatePairs(
    receiptRows,
    catalogProducts,
  );
  const scoreReport = scoreOfflineProductCandidatePairs(pairs);
  const rowCandidates = buildRowCandidates({
    maxCandidatesPerRow: options.maxCandidatesPerRow,
    metadataByPairId,
    receiptRows,
    scores: scoreReport.scores,
  });

  return {
    artifact: "offline_fuzzy_imported_catalog_report",
    artifact_version: "1.0",
    status: "blocked_review_only_offline_fuzzy_imported_catalog",
    generated_at: new Date().toISOString(),
    input_refs: {
      coverage_ref: repoRelativeOrSanitized(options.coveragePath),
      catalog_ref: options.catalogFixturePath
        ? repoRelativeOrSanitized(options.catalogFixturePath)
        : "postgres_imported_catalog",
      receipt_source_context_ref: options.receiptSourceContextPath
        ? repoRelativeOrSanitized(options.receiptSourceContextPath)
        : null,
    },
    input_counts: {
      parsed_rows: receiptRows.length,
      parsed_rows_with_names: receiptRows.filter((row) => row.name.length > 0).length,
      receipt_source_contexts_loaded: receiptSourceContexts.size,
      receipt_source_contexts_applied: receiptRows.filter(hasReceiptSourceContext)
        .length,
      catalog_canonical_products: catalogProducts.length,
      catalog_source_rows: catalogProducts.reduce(
        (total, product) => total + product.source_rows.length,
        0,
      ),
      catalog_current_price_rows: catalogProducts.reduce(
        (total, product) => total + product.current_prices.length,
        0,
      ),
      candidate_pairs_considered: candidatePairsConsidered,
      candidate_pairs_prefiltered: candidatePairsConsidered - pairs.length,
      candidate_pairs_scored: pairs.length,
    },
    score_band_counts: countAdjustedScoreBands(scoreReport.scores, rowCandidates),
    hard_gate_counts: countHardGates(scoreReport.scores),
    rows_with_review_candidates: rowCandidates.filter((row) =>
      row.top_candidates.some((candidate) => candidate.score_band === "review_candidate"),
    ).length,
    rows_with_strong_review_candidates: rowCandidates.filter((row) =>
      row.top_candidates.some((candidate) => candidate.score_band === "strong_review_candidate"),
    ).length,
    ambiguous_pair_count: scoreReport.ambiguousPairIds.length,
    ambiguous_pair_ids_truncated: scoreReport.ambiguousPairIds.length > 25,
    ambiguous_pair_ids: scoreReport.ambiguousPairIds.slice(0, 25),
    row_candidates: rowCandidates,
    capability_flags: {
      mayAutoAcceptAliases: false,
      mayActivateAliases: false,
      mayMatchRuntime: false,
      mayEnableFuzzyMatching: false,
      mayWriteDb: false,
      mayPromoteLiveProof: false,
    },
    blockers: [
      "offline_fuzzy_candidates_are_review_only",
      "runtime_fuzzy_matching_not_enabled",
      "false_positive_evaluator_required_before_any_promotion",
      "source_review_required_before_alias_activation",
      "db_writes_not_allowed_by_this_report",
      "live_proof_not_promoted_by_offline_candidates",
    ],
  };
}

function loadJson(filePath: string): unknown {
  return JSON.parse(readFileSync(filePath, "utf8")) as unknown;
}

function loadCatalogFixture(filePath: string): ImportedCatalogProduct[] {
  const fixture = loadJson(filePath);
  if (!isRecord(fixture) || !Array.isArray(fixture.canonical_products)) {
    throw new Error("Catalog fixture must include canonical_products[].");
  }
  return fixture.canonical_products.map(normalizeCatalogProduct);
}

function loadReceiptSourceContexts(
  filePath: string,
  coveragePath: string,
): Map<string, ReceiptSourceContext> {
  const input = loadJson(filePath);
  if (!isRecord(input) || !Array.isArray(input.contexts)) {
    throw new Error("Receipt source context input must include contexts[].");
  }

  assertOptionalCapabilityFlagsFalse(input, [
    "mayWriteDb",
    "mayEnableRuntimeMatching",
    "mayEnableFuzzyMatching",
    "mayPromoteLiveProof",
  ]);
  assertReceiptSourceContextCorpusMatchesCoverage(input, coveragePath);

  const contexts = new Map<string, ReceiptSourceContext>();
  for (const value of input.contexts) {
    if (!isRecord(value)) continue;
    const receiptId = stringField(value.receipt_id, "receipt_id");
    contexts.set(receiptId, {
      chain_code: nullableString(value.chain_code),
      chain_key: nullableString(value.chain_key),
      external_store_id: nullableString(value.external_store_id),
      receipt_id: receiptId,
      source_context_status: nullableString(value.source_context_status),
      store_ref: nullableString(value.store_ref),
    });
  }
  return contexts;
}

function assertReceiptSourceContextCorpusMatchesCoverage(
  input: Record<string, unknown>,
  coveragePath: string,
): void {
  if (!isRecord(input.input_refs)) return;

  const corpusRef = nullableString(input.input_refs.corpus_ref);
  if (!corpusRef) return;

  const coverageRef = repoRelativeOrSanitized(coveragePath);
  if (normalizePathRef(corpusRef) === normalizePathRef(coverageRef)) return;

  throw new Error(
    `Receipt source context corpus_ref does not match coverage input: expected ${coverageRef}, got ${corpusRef}.`,
  );
}

function collectParsedReceiptRows(
  coverage: unknown,
  receiptSourceContexts: Map<string, ReceiptSourceContext>,
): ParsedReceiptRow[] {
  if (!isRecord(coverage) || coverage.parsed_rows_included !== true) {
    throw new Error("Coverage report must be generated with --include-parsed-rows.");
  }

  const scans = Array.isArray(coverage.scans) ? coverage.scans : [];
  const rows: ParsedReceiptRow[] = [];

  for (const scan of scans) {
    if (!isRecord(scan)) continue;
    const receiptId =
      typeof scan.receipt_id === "string" ? scan.receipt_id : `receipt_${rows.length + 1}`;
    const scanContext = receiptSourceContextForRecord(scan);
    const overlayContext = receiptSourceContexts.get(receiptId);
    const parsedRows = Array.isArray(scan.parsedRows) ? scan.parsedRows : [];

    for (const row of parsedRows) {
      if (!isRecord(row)) continue;
      const parsedName = typeof row.name === "string" ? row.name.trim() : "";
      if (!parsedName) continue;
      const code = typeof row.code === "string" && row.code.length > 0 ? row.code : null;
      const rowId = typeof row.row_id === "string" ? row.row_id : `row_${rows.length + 1}`;
      const rowContext = receiptSourceContextForRecord(row);
      const sourceContext = mergeReceiptSourceContexts(rowContext, scanContext, overlayContext);
      rows.push({
        chain_code: sourceContext.chain_code,
        chain_key: sourceContext.chain_key,
        row_key: `${receiptId}:${rowId}:${code ?? "no_code"}`,
        receipt_id: receiptId,
        row_id: rowId,
        code,
        code_shape:
          typeof row.code_shape === "string" ? row.code_shape : code ? codeShape(code) : "missing_code",
        name: parsedName,
        normalized_name: normalizeProductName(parsedName),
        source_context_status: sourceContext.source_context_status,
        store_ref: sourceContext.store_ref,
        line_total:
          typeof row.line_total === "number" && Number.isFinite(row.line_total)
            ? Math.round(row.line_total * 100) / 100
            : null,
      });
    }
  }

  return rows;
}

async function loadImportedCatalogFromDatabase(): Promise<ImportedCatalogProduct[]> {
  const connectionString = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error(
      "Set TEST_DATABASE_URL or DATABASE_URL before running imported-catalog fuzzy candidate report.",
    );
  }

  const client = new Client({
    connectionString,
    ssl: databaseSslConfig(),
  });
  await client.connect();
  try {
    const result = await client.query<DbCatalogRow>(`
      WITH latest_prices AS (
        SELECT DISTINCT ON (store_prices.source_product_id, store_prices.store_id)
          store_prices.canonical_product_id,
          store_prices.source_product_id,
          store_prices.price::float8 AS price,
          store_prices.price_update_date::text AS price_update_date,
          store_prices.snapshot_date::text AS snapshot_date,
          stores.external_store_id,
          stores.name AS store_name,
          chains.chain_code,
          source_products.source_item_code
        FROM store_prices
        JOIN stores ON stores.id = store_prices.store_id
        JOIN chains ON chains.id = stores.chain_id
        JOIN source_products ON source_products.id = store_prices.source_product_id
        WHERE store_prices.canonical_product_id IS NOT NULL
        ORDER BY
          store_prices.source_product_id,
          store_prices.store_id,
          store_prices.snapshot_date DESC,
          store_prices.imported_at DESC
      ),
      catalog AS (
        SELECT
          canonical_products.id::text AS canonical_product_id,
          canonical_products.canonical_name,
          canonical_products.normalized_name,
          canonical_products.brand,
          canonical_products.manufacturer_name,
          canonical_products.category,
          canonical_products.quantity_value::float8 AS quantity_value,
          canonical_products.quantity_unit,
          canonical_products.pack_count,
          (
            SELECT array_remove(array_agg(DISTINCT barcode_aliases.normalized_alias), NULL)
            FROM product_aliases barcode_aliases
            WHERE barcode_aliases.canonical_product_id = canonical_products.id
              AND barcode_aliases.alias_type = 'barcode'
              AND barcode_aliases.alias_creation_method = 'barcode_global'
          ) AS barcode_aliases,
          (
            SELECT COALESCE(jsonb_agg(DISTINCT jsonb_build_object(
              'source_product_id', source_products.id::text,
              'canonical_key', source_products.raw->>'canonical_key',
              'source_item_code', source_products.source_item_code,
              'source_item_name', source_products.source_item_name,
              'normalized_name', source_products.normalized_name,
              'manufacturer_name', source_products.manufacturer_name,
              'brand', source_products.brand,
              'quantity_value', source_products.quantity_value::float8,
              'quantity_unit', source_products.quantity_unit,
              'unit_of_measure', source_products.unit_of_measure,
              'barcode_kind', source_products.barcode_kind,
              'chain_code', chains.chain_code,
              'chain_key', source_products.raw->>'chain_key',
              'store_ref', source_products.raw->>'store_ref'
            )), '[]'::jsonb)
            FROM product_aliases barcode_aliases
            JOIN source_products
              ON source_products.source_item_code = barcode_aliases.normalized_alias
            JOIN chains ON chains.id = source_products.chain_id
            WHERE barcode_aliases.canonical_product_id = canonical_products.id
              AND barcode_aliases.alias_type = 'barcode'
              AND barcode_aliases.alias_creation_method = 'barcode_global'
          ) AS source_rows,
          (
            SELECT COALESCE(jsonb_agg(DISTINCT jsonb_build_object(
              'source_product_id', latest_prices.source_product_id::text,
              'source_item_code', latest_prices.source_item_code,
              'chain_code', latest_prices.chain_code,
              'external_store_id', latest_prices.external_store_id,
              'store_name', latest_prices.store_name,
              'price', latest_prices.price,
              'price_update_date', latest_prices.price_update_date,
              'snapshot_date', latest_prices.snapshot_date
            )), '[]'::jsonb)
            FROM latest_prices
            WHERE latest_prices.canonical_product_id = canonical_products.id
          ) AS current_prices
        FROM canonical_products
      )
      SELECT
        catalog.*,
        COALESCE(catalog.source_rows->0->>'canonical_key', NULL) AS canonical_key
      FROM catalog
      ORDER BY catalog.canonical_product_id::bigint ASC
    `);

    return result.rows.map(normalizeCatalogProduct);
  } finally {
    await client.end();
  }
}

function databaseSslConfig(): PgClientConfig["ssl"] {
  if (process.env.DATABASE_SSL_INSECURE === "true") {
    return { rejectUnauthorized: false };
  }
  if (process.env.PGSSLMODE === "disable" || process.env.DATABASE_SSL === "false") {
    return false;
  }
  if (process.env.DATABASE_SSL_CA) {
    return { ca: process.env.DATABASE_SSL_CA, rejectUnauthorized: true };
  }
  return { rejectUnauthorized: false };
}

function normalizeCatalogProduct(input: unknown): ImportedCatalogProduct {
  if (!isRecord(input)) {
    throw new Error("Imported catalog product must be an object.");
  }

  const sourceRows = asArray(input.source_rows).map(normalizeSourceRow);
  const barcodeAliases = asStringArray(input.barcode_aliases);
  const canonicalKey =
    typeof input.canonical_key === "string" && input.canonical_key.length > 0
      ? input.canonical_key
      : sourceRows.find((row) => row.canonical_key)?.canonical_key ?? null;

  return {
    canonical_product_id: stringField(input.canonical_product_id, "canonical_product_id"),
    canonical_key: canonicalKey,
    canonical_name: stringField(input.canonical_name, "canonical_name"),
    normalized_name: normalizeProductName(stringField(input.canonical_name, "canonical_name")),
    brand: nullableString(input.brand),
    manufacturer_name: nullableString(input.manufacturer_name),
    category: nullableString(input.category),
    quantity_value: nullableNumber(input.quantity_value),
    quantity_unit: nullableString(input.quantity_unit),
    pack_count: nullableNumber(input.pack_count),
    barcode_aliases: barcodeAliases,
    source_rows: sourceRows,
    current_prices: asArray(input.current_prices).map(normalizePriceRow),
  };
}

function normalizeSourceRow(input: unknown): ImportedCatalogSourceRow {
  if (!isRecord(input)) {
    throw new Error("Imported catalog source row must be an object.");
  }
  return {
    barcode_kind: nullableString(input.barcode_kind),
    brand: nullableString(input.brand),
    chain_code: nullableString(input.chain_code),
    chain_key: nullableString(input.chain_key),
    canonical_key: nullableString(input.canonical_key),
    external_store_id: nullableString(input.external_store_id),
    manufacturer_name: nullableString(input.manufacturer_name),
    normalized_name: normalizeProductName(stringField(input.source_item_name, "source_item_name")),
    quantity_unit: nullableString(input.quantity_unit),
    quantity_value: nullableNumber(input.quantity_value),
    source_item_code: stringField(input.source_item_code, "source_item_code"),
    source_item_name: stringField(input.source_item_name, "source_item_name"),
    source_product_id: stringField(input.source_product_id, "source_product_id"),
    store_ref: nullableString(input.store_ref),
    unit_of_measure: nullableString(input.unit_of_measure),
  };
}

function normalizePriceRow(input: unknown): ImportedCatalogPriceRow {
  if (!isRecord(input)) {
    throw new Error("Imported catalog price row must be an object.");
  }
  return {
    chain_code: nullableString(input.chain_code),
    external_store_id: nullableString(input.external_store_id),
    price: nullableNumber(input.price),
    price_update_date: nullableString(input.price_update_date),
    snapshot_date: stringField(input.snapshot_date, "snapshot_date"),
    source_item_code: nullableString(input.source_item_code),
    source_product_id: stringField(input.source_product_id, "source_product_id"),
    store_name: nullableString(input.store_name),
  };
}

function receiptSourceContextForRecord(value: Record<string, unknown>): ReceiptSourceContext {
  return {
    chain_code: nullableString(value.chain_code),
    chain_key: nullableString(value.chain_key),
    external_store_id: nullableString(value.external_store_id),
    receipt_id: "",
    source_context_status: nullableString(value.source_context_status),
    store_ref: nullableString(value.store_ref),
  };
}

function mergeReceiptSourceContexts(
  rowContext: ReceiptSourceContext,
  scanContext: ReceiptSourceContext,
  overlayContext: ReceiptSourceContext | undefined,
): ReceiptSourceContext {
  return {
    chain_code: rowContext.chain_code ?? scanContext.chain_code ?? overlayContext?.chain_code ?? null,
    chain_key: rowContext.chain_key ?? scanContext.chain_key ?? overlayContext?.chain_key ?? null,
    external_store_id:
      rowContext.external_store_id ?? scanContext.external_store_id ?? overlayContext?.external_store_id ?? null,
    receipt_id: "",
    source_context_status:
      rowContext.source_context_status ??
      scanContext.source_context_status ??
      overlayContext?.source_context_status ??
      null,
    store_ref: rowContext.store_ref ?? scanContext.store_ref ?? overlayContext?.store_ref ?? null,
  };
}

function buildCandidatePairs(
  receiptRows: ParsedReceiptRow[],
  catalogProducts: ImportedCatalogProduct[],
): {
  candidatePairsConsidered: number;
  metadataByPairId: Map<string, CandidateMetadata>;
  pairs: OfflineProductCandidatePair[];
} {
  const metadataByPairId = new Map<string, CandidateMetadata>();
  const pairs: OfflineProductCandidatePair[] = [];
  const catalogEntries = catalogProducts.map(toCatalogSearchEntry);
  let candidatePairsConsidered = 0;

  for (const row of receiptRows) {
    if (requiresExactCodePath(row)) continue;
    candidatePairsConsidered += catalogEntries.length;
    const rowTokens = meaningfulNameTokens(row.normalized_name);

    for (const catalogEntry of catalogEntries) {
      if (!shouldScoreCandidatePair(row, rowTokens, catalogEntry)) continue;
      const { product: catalogProduct } = catalogEntry;
      const pairId = `${row.row_key}->cp:${catalogProduct.canonical_product_id}`;
      metadataByPairId.set(pairId, { catalogProduct, receiptRow: row });
      pairs.push({
        pairId,
        pairKind: "source_to_canonical",
        left: receiptRowIdentity(row),
        right: catalogProductIdentity(catalogProduct, row),
      });
    }
  }

  return { candidatePairsConsidered, metadataByPairId, pairs };
}

function requiresExactCodePath(row: ParsedReceiptRow): boolean {
  if (!row.code) return false;
  if (
    row.code_shape === "global_ean13_shape" ||
    row.code_shape === "global_upca_shape" ||
    row.code_shape === "global_ean8_shape"
  ) {
    return true;
  }

  return classifySourceCode(row.code).isGlobalBarcode;
}

function toCatalogSearchEntry(product: ImportedCatalogProduct): CatalogSearchEntry {
  return {
    chainKeys: new Set(
      product.source_rows
        .flatMap((sourceRow) => [sourceRow.chain_code, sourceRow.chain_key])
        .filter((chain): chain is string => Boolean(chain)),
    ),
    meaningfulTokens: meaningfulNameTokens(
      [
        product.normalized_name,
        product.canonical_name,
        ...product.source_rows.map((sourceRow) => sourceRow.normalized_name),
      ].join(" "),
    ),
    product,
    sourceCodes: globalSourceCodesForProduct(product),
  };
}

function shouldScoreCandidatePair(
  row: ParsedReceiptRow,
  rowTokens: Set<string>,
  catalogEntry: CatalogSearchEntry,
): boolean {
  if (
    !hasTokenOverlap(rowTokens, catalogEntry.meaningfulTokens) &&
    !hasPrivateCodeGlobalSuffixSupport(row, catalogEntry)
  ) {
    return false;
  }

  const receiptChain = row.chain_code ?? row.chain_key;
  if (receiptChain && !catalogEntry.chainKeys.has(receiptChain)) {
    return false;
  }

  return true;
}

function hasPrivateCodeGlobalSuffixSupport(
  row: ParsedReceiptRow,
  catalogEntry: CatalogSearchEntry,
): boolean {
  if (!isPrivateCodeSuffixCandidate(row.code, row.code_shape)) return false;
  return catalogEntry.sourceCodes.some((sourceCode) => sourceCode.endsWith(row.code ?? ""));
}

function isPrivateCodeSuffixCandidate(
  code: string | null,
  codeShape: string | null,
): code is string {
  if (!code || !/^\d+$/u.test(code)) return false;
  if (code.length < PRIVATE_CODE_SUFFIX_MIN_LENGTH) return false;
  return ![
    "global_ean13_shape",
    "global_upca_shape",
    "global_ean8_shape",
  ].includes(codeShape ?? "");
}

function globalSourceCodesForProduct(product: ImportedCatalogProduct): string[] {
  const codes = [
    ...product.barcode_aliases,
    ...product.source_rows.map((sourceRow) => sourceRow.source_item_code),
  ];

  return uniqueStrings(
    codes.filter((code) => {
      const classified = classifySourceCode(code);
      return Boolean(classified.normalizedCode && classified.isGlobalBarcode);
    }),
  );
}

function hasTokenOverlap(left: Set<string>, right: Set<string>): boolean {
  if (left.size === 0 || right.size === 0) return false;
  for (const token of left) {
    if (right.has(token)) return true;
  }
  return false;
}

function meaningfulNameTokens(normalizedName: string): Set<string> {
  return new Set(meaningfulNameTokenList(normalizedName));
}

function meaningfulNameTokenList(normalizedName: string): string[] {
  return Array.from(tokenizeProductNameForCandidateScoring(normalizedName)).filter(
    isMeaningfulNameToken,
  );
}

function hasReceiptTokenPrefix(receiptTokens: string[], candidateTokens: string[]): boolean {
  if (receiptTokens.length === 0 || candidateTokens.length <= receiptTokens.length) {
    return false;
  }

  return receiptTokens.every((token, index) => candidateTokens[index] === token);
}

function isMeaningfulNameToken(token: string): boolean {
  if (!token) return false;
  if (/^\d+$/u.test(token)) return true;
  if (token.length < 2) return false;
  return !NOISE_NAME_TOKENS.has(token);
}

function selectCatalogSourceRowForReceipt(
  product: ImportedCatalogProduct,
  receiptRow: ParsedReceiptRow,
): ImportedCatalogSourceRow | undefined {
  const receiptChain = receiptRow.chain_code ?? receiptRow.chain_key;
  const sameChainSourceRows = receiptChain
    ? product.source_rows.filter((sourceRow) => {
        const sourceChain = sourceRow.chain_code ?? sourceRow.chain_key;
        return sourceChain === receiptChain;
      })
    : product.source_rows;

  if (receiptChain && receiptRow.store_ref) {
    const matchingSourceRow = sameChainSourceRows.find((sourceRow) => {
      const sourceChain = sourceRow.chain_code ?? sourceRow.chain_key;
      return sourceChain === receiptChain && sourceRow.store_ref === receiptRow.store_ref;
    });
    if (matchingSourceRow) return matchingSourceRow;
  }

  return sameChainSourceRows[0] ?? product.source_rows[0];
}

function receiptRowIdentity(row: ParsedReceiptRow): OfflineMatchProductIdentity {
  return {
    ref: row.row_key,
    entityKind: "static_source_row",
    displayName: row.name,
    normalizedName: row.normalized_name,
    sourceItemCode: row.code,
    chainCode: row.chain_code,
    chainKey: row.chain_key,
    storeRef: row.store_ref,
  };
}

function hasReceiptSourceContext(row: ParsedReceiptRow): boolean {
  return Boolean(row.chain_code ?? row.chain_key ?? row.source_context_status);
}

function catalogProductIdentity(
  product: ImportedCatalogProduct,
  receiptRow: ParsedReceiptRow,
): OfflineMatchProductIdentity {
  const firstSourceRow = selectCatalogSourceRowForReceipt(product, receiptRow);
  return {
    ref: product.canonical_product_id,
    entityKind: "canonical_product",
    displayName: product.canonical_name,
    normalizedName: product.normalized_name,
    sourceItemCode: product.barcode_aliases[0] ?? firstSourceRow?.source_item_code ?? null,
    chainCode: firstSourceRow?.chain_code ?? null,
    chainKey: firstSourceRow?.chain_key ?? null,
    storeRef: firstSourceRow?.store_ref ?? null,
    barcodeKind: firstSourceRow?.barcode_kind ?? null,
    brand: product.brand ?? firstSourceRow?.brand ?? null,
    manufacturerName: product.manufacturer_name ?? firstSourceRow?.manufacturer_name ?? null,
    category: product.category,
    quantityValue: product.quantity_value,
    quantityUnit: product.quantity_unit,
    packCount: product.pack_count,
  };
}

function buildRowCandidates({
  maxCandidatesPerRow,
  metadataByPairId,
  receiptRows,
  scores,
}: {
  maxCandidatesPerRow: number;
  metadataByPairId: Map<string, CandidateMetadata>;
  receiptRows: ParsedReceiptRow[];
  scores: OfflineProductCandidatePairScore[];
}): ImportedCatalogRowCandidates[] {
  const scoresByRowKey = new Map<string, OfflineProductCandidatePairScore[]>();

  for (const score of scores) {
    if (!score.pairId) continue;
    const metadata = metadataByPairId.get(score.pairId);
    if (!metadata) continue;
    const rowScores = scoresByRowKey.get(metadata.receiptRow.row_key) ?? [];
    rowScores.push(score);
    scoresByRowKey.set(metadata.receiptRow.row_key, rowScores);
  }

  return receiptRows.map((row) => {
    const sortedScores = (scoresByRowKey.get(row.row_key) ?? []).sort(compareScores);
    const topCandidates = sortedScores
      .slice(0, maxCandidatesPerRow)
      .map((score, index) =>
        toCandidateOutput(score, metadataByPairId, {
          candidateIndex: index,
          receiptRow: row,
          rowScores: sortedScores,
        }),
      );

    return {
      row_key: row.row_key,
      receipt_id: row.receipt_id,
      row_id: row.row_id,
      code: row.code,
      code_shape: row.code_shape,
      chain_code: row.chain_code,
      chain_key: row.chain_key,
      parsed_name: row.name,
      normalized_name: row.normalized_name,
      source_context_status: row.source_context_status,
      store_ref: row.store_ref,
      line_total: row.line_total,
      top_candidates: topCandidates,
    };
  });
}

function toCandidateOutput(
  score: OfflineProductCandidatePairScore,
  metadataByPairId: Map<string, CandidateMetadata>,
  reportContext?: {
    candidateIndex: number;
    receiptRow: ParsedReceiptRow;
    rowScores: OfflineProductCandidatePairScore[];
  },
): ImportedCatalogCandidateOutput {
  const metadata = score.pairId ? metadataByPairId.get(score.pairId) : undefined;
  if (!score.pairId || !metadata) {
    throw new Error("Scored imported-catalog fuzzy candidate is missing pair metadata.");
  }
  const { catalogProduct } = metadata;
  const globalSourceCodes = globalSourceCodesForProduct(catalogProduct);
  const output: ImportedCatalogCandidateOutput = {
    pair_id: score.pairId,
    canonical_product_id: catalogProduct.canonical_product_id,
    canonical_key: catalogProduct.canonical_key,
    canonical_name: catalogProduct.canonical_name,
    barcode_aliases: globalSourceCodes,
    current_price_count: catalogProduct.current_prices.length,
    source_row_count: catalogProduct.source_rows.length,
    score: score.score,
    score_band: score.scoreBand,
    hard_gates: score.hardGates.map((gate) => gate.key),
    blockers: score.blockers,
    may_auto_accept: false,
    may_activate_alias: false,
    may_match_runtime: false,
    may_enable_fuzzy_matching: false,
  };

  if (
    reportContext &&
    isSourceIndependentContainedPackageReviewCandidate({
      candidate: output,
      candidateIndex: reportContext.candidateIndex,
      receiptRow: reportContext.receiptRow,
      rowScores: reportContext.rowScores,
      score,
    })
  ) {
    return {
      ...output,
      score_band: "review_candidate",
      blockers: uniqueStrings([
        ...output.blockers,
        SOURCE_INDEPENDENT_CONTAINED_PACKAGE_REVIEW_BLOCKER,
      ]),
    };
  }

  if (
    reportContext &&
    isPrivateCodeGlobalSuffixReviewCandidate({
      candidate: output,
      metadataByPairId,
      receiptRow: reportContext.receiptRow,
      rowScores: reportContext.rowScores,
      score,
    })
  ) {
    return {
      ...output,
      score_band: "review_candidate",
      blockers: uniqueStrings([
        ...output.blockers,
        PRIVATE_CODE_GLOBAL_SUFFIX_REVIEW_BLOCKER,
      ]),
    };
  }

  return output;
}

function isPrivateCodeGlobalSuffixReviewCandidate({
  candidate,
  metadataByPairId,
  receiptRow,
  rowScores,
  score,
}: {
  candidate: ImportedCatalogCandidateOutput;
  metadataByPairId: Map<string, CandidateMetadata>;
  receiptRow: ParsedReceiptRow;
  rowScores: OfflineProductCandidatePairScore[];
  score: OfflineProductCandidatePairScore;
}): boolean {
  if (!isPrivateCodeSuffixCandidate(receiptRow.code, receiptRow.code_shape)) return false;
  const receiptCode = receiptRow.code;
  if (candidate.current_price_count <= 0 || candidate.source_row_count <= 0) return false;
  if (score.score < PRIVATE_CODE_SUFFIX_MIN_SCORE) return false;
  if (componentScore(score, "token_jaccard") < PRIVATE_CODE_SUFFIX_MIN_TOKEN_JACCARD) {
    return false;
  }
  if (componentScore(score, "token_containment") < 1) return false;
  if (
    score.hardGates.some(
      (gate) => !PRIVATE_CODE_SUFFIX_ALLOWED_HARD_GATES.has(gate.key),
    )
  ) {
    return false;
  }
  if (!score.pairId || !candidateHasCodeSuffix(candidate, receiptCode)) return false;

  const suffixSupportedScores = rowScores.filter((rowScore) => {
    if (!rowScore.pairId) return false;
    const metadata = metadataByPairId.get(rowScore.pairId);
    if (!metadata) return false;
    return catalogProductHasCodeSuffix(metadata.catalogProduct, receiptCode);
  });

  return suffixSupportedScores.length === 1;
}

function candidateHasCodeSuffix(
  candidate: ImportedCatalogCandidateOutput,
  receiptCode: string,
): boolean {
  return candidate.barcode_aliases.some((code) => code.endsWith(receiptCode));
}

function catalogProductHasCodeSuffix(
  product: ImportedCatalogProduct,
  receiptCode: string,
): boolean {
  return globalSourceCodesForProduct(product).some((code) => code.endsWith(receiptCode));
}

function isSourceIndependentContainedPackageReviewCandidate({
  candidate,
  candidateIndex,
  receiptRow,
  rowScores,
  score,
}: {
  candidate: ImportedCatalogCandidateOutput;
  candidateIndex: number;
  receiptRow: ParsedReceiptRow;
  rowScores: OfflineProductCandidatePairScore[];
  score: OfflineProductCandidatePairScore;
}): boolean {
  if (candidateIndex !== 0) return false;
  if (receiptRow.code && receiptRow.code_shape !== "missing_code") return false;
  if (score.scoreBand !== "weak_candidate") return false;
  if (score.score < CONTAINED_PACKAGE_MIN_SCORE) return false;
  if (score.hardGates.length > 0) return false;
  if (candidate.current_price_count <= 0 || candidate.source_row_count <= 0) return false;

  if (componentScore(score, "token_containment") < 1) return false;
  if (componentScore(score, "token_jaccard") < CONTAINED_PACKAGE_MIN_TOKEN_JACCARD) {
    return false;
  }
  if (componentScore(score, "quantity_unit_pack_agreement") < 1) return false;
  if (
    !hasReceiptTokenPrefix(
      meaningfulNameTokenList(receiptRow.normalized_name),
      meaningfulNameTokenList(normalizeProductName(candidate.canonical_name)),
    )
  ) {
    return false;
  }

  const nextUngatedScore = rowScores.find(
    (candidateScore) =>
      candidateScore.pairId !== score.pairId && candidateScore.hardGates.length === 0,
  );
  if (
    nextUngatedScore &&
    score.score - nextUngatedScore.score < CONTAINED_PACKAGE_MIN_UNGATED_GAP
  ) {
    return false;
  }

  return true;
}

function componentScore(
  score: OfflineProductCandidatePairScore,
  key: OfflineProductCandidatePairScore["components"][number]["key"],
): number {
  return score.components.find((component) => component.key === key)?.score ?? 0;
}

function compareScores(
  left: OfflineProductCandidatePairScore,
  right: OfflineProductCandidatePairScore,
): number {
  if (right.score !== left.score) return right.score - left.score;
  return (left.pairId ?? "").localeCompare(right.pairId ?? "");
}

function countBy<T>(values: T[], getKey: (value: T) => string): Record<string, number> {
  return values.reduce<Record<string, number>>((counts, value) => {
    const key = getKey(value);
    counts[key] = (counts[key] ?? 0) + 1;
    return counts;
  }, {});
}

function countHardGates(scores: OfflineProductCandidatePairScore[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const score of scores) {
    for (const gate of score.hardGates) {
      counts[gate.key] = (counts[gate.key] ?? 0) + 1;
    }
  }
  return counts;
}

function countAdjustedScoreBands(
  scores: OfflineProductCandidatePairScore[],
  rowCandidates: ImportedCatalogRowCandidates[],
): Record<string, number> {
  const adjustedBandsByPairId = new Map<string, OfflineMatchScoreBand>();
  for (const candidate of rowCandidates.flatMap((row) => row.top_candidates)) {
    adjustedBandsByPairId.set(candidate.pair_id, candidate.score_band);
  }
  return countBy(
    scores,
    (score) =>
      (score.pairId ? adjustedBandsByPairId.get(score.pairId) : undefined) ??
      score.scoreBand,
  );
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((entry): entry is string => typeof entry === "string" && entry.length > 0);
}

function uniqueStrings(values: string[]): string[] {
  return Array.from(new Set(values));
}

function stringField(value: unknown, fieldName: string): string {
  if (typeof value !== "string" && typeof value !== "number") {
    throw new Error(`Imported catalog product is missing ${fieldName}.`);
  }
  return String(value);
}

function nullableString(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function nullableNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.length > 0) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function assertOptionalCapabilityFlagsFalse(
  input: Record<string, unknown>,
  keys: string[],
): void {
  const flags = isRecord(input.capability_flags) ? input.capability_flags : {};
  for (const key of keys) {
    if (flags[key] === true) {
      throw new Error(`${key} must be false for receipt source-context scoring.`);
    }
  }
}

function codeShape(code: string): string {
  if (/^\d{13}$/u.test(code)) return "global_ean13_shape";
  if (/^\d{12}$/u.test(code)) return "global_upca_shape";
  if (/^\d+$/u.test(code)) return "other_numeric_shape";
  return "non_numeric_shape";
}

function repoRelativeOrSanitized(filePath: string): string {
  const absolutePath = path.resolve(filePath);
  const relativePath = path.relative(REPO_ROOT, absolutePath);
  if (!relativePath.startsWith("..") && !path.isAbsolute(relativePath)) {
    return relativePath;
  }
  return "local_tmp_sanitized_input";
}

function normalizePathRef(value: string): string {
  return value.replaceAll("\\", "/").replace(/^\.\//u, "");
}

function printHelp(): void {
  process.stdout.write(`Usage: pnpm --dir web identity:offline-fuzzy-imported-catalog [--coverage FILE] [--catalog-fixture FILE] [--receipt-source-context FILE] [--max-candidates-per-row N]

Scores OCR parsed receipt row names against the imported Postgres catalog as
offline review-only fuzzy candidate evidence. This never auto-accepts matches,
activates aliases, writes the database, enables runtime fuzzy matching, or
promotes live proof. Use --catalog-fixture only for tests/static fixtures.
Use --receipt-source-context only with sanitized receipt-id to chain/store
context overlays; it is evidence context, not source-truth approval.
`);
}

async function main(): Promise<void> {
  try {
    const report = await run(parseArgs(process.argv.slice(2)));
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  }
}

void main();
