import type { ScanResponse, Store } from "@/types/api";
import type {
  ReceiptLineInput,
  RuntimeActiveAliasRow,
  RuntimeCatalogRow,
} from "@/lib/backend/runtime-matcher";
import { prioritizeProductsWithInsights } from "@/lib/product-result-ordering";
import { normalizeProductName } from "@/lib/product-identity/normalize-product-name";
import type { RuntimeInsightRow } from "@/lib/product-insights/insight-matcher";
import { acquireGeneratedInsightScanEpoch } from "@/lib/product-insights/generated-insight-epoch";
import {
  queryDatabase,
  withDatabaseTransaction,
  type DatabaseQueryExecutor,
  type DatabaseQueryValue,
} from "./db";

const MANUAL_SEED_DEMO_CHAIN_CODES = [
  "7290027600007",
  "7290058140886",
  "7290055700007",
  "7290103152017",
  "7290873255550",
  "7290803800003",
  "7290661400001",
  "7290696200003",
  "7290058173198",
];
const MANUAL_SEED_DEMO_ALIAS_POLICY =
  "inactive_candidate_only_until_evaluator_promotion";
const STORE_COMPARISON_EXCLUSION_REASON = "tax_free_eilat";
const STORE_COMPARISON_EXCLUSION_FILTER_MARKER =
  "/* store_comparison_exclusion_filter */";
const INSIGHT_SHEET_SOURCE_URL =
  "https://docs.google.com/spreadsheets/d/1yhM3kNsH3lff49xxgHwI9SoDwLhyMTv32aBhNkOF0Gs/export?format=csv&gid=0";
const INSIGHT_SHEET_CACHE_MS = 5 * 60 * 1000;
const INSIGHT_SHEET_REQUIRED_HEADERS = [
  "מוצר",
  "טקסט",
  "המחיר הזול",
  "ברקוד גלובלי",
  "סטטוס התאמה",
  "מקור / מוצר שנמצא",
  "סטטוס DB לפי ברקוד",
  "רשתות DB",
  "שם מוצר ב-DB",
  "מחיר אפקטיבי מינ'",
  "סנאפשוט אחרון",
  "הערת בדיקה",
];
const STORE_COMPARISON_EXCLUSION_FILTER_SQL = `
          AND NOT EXISTS (
            SELECT 1
            FROM store_comparison_exclusions
            WHERE store_comparison_exclusions.store_id = store_prices.store_id
              AND store_comparison_exclusions.reason = '${STORE_COMPARISON_EXCLUSION_REASON}'
              AND store_comparison_exclusions.active = true
          )
`;
const REGULAR_PRICE_LATERAL_JOIN_SQL = `
      LEFT JOIN LATERAL (
        SELECT
          store_prices.snapshot_date,
          store_prices.price,
          store_prices.unit_price,
          store_prices.price_update_date
        FROM store_prices
        WHERE store_prices.source_product_id = sp.id
          ${STORE_COMPARISON_EXCLUSION_FILTER_MARKER}
          AND (stores.id IS NULL OR store_prices.store_id = stores.id)
        ORDER BY store_prices.snapshot_date DESC, store_prices.imported_at DESC
        LIMIT 1
      ) latest_price ON true
    `;
const EFFECTIVE_PRICE_LATERAL_JOIN_SQL = `
      LEFT JOIN LATERAL (
        SELECT
          store_prices.snapshot_date,
          CASE
            WHEN effective_store_prices.promo_status IN ('regular_price', 'safe_effective_price')
              THEN COALESCE(effective_store_prices.effective_price, store_prices.price)
            ELSE store_prices.price
          END AS price,
          store_prices.unit_price,
          store_prices.price_update_date
        FROM store_prices
        LEFT JOIN effective_store_prices
          ON effective_store_prices.store_price_id = store_prices.id
        WHERE store_prices.source_product_id = sp.id
          ${STORE_COMPARISON_EXCLUSION_FILTER_MARKER}
          AND (stores.id IS NULL OR store_prices.store_id = stores.id)
        ORDER BY
          store_prices.snapshot_date DESC,
          CASE
            WHEN effective_store_prices.promo_status IN ('regular_price', 'safe_effective_price')
              THEN COALESCE(effective_store_prices.effective_price, store_prices.price)
            ELSE store_prices.price
          END ASC NULLS LAST,
          COALESCE(effective_store_prices.updated_at, store_prices.imported_at) DESC
        LIMIT 1
      ) latest_price ON true
    `;
let runtimeInsightSheetCache:
  | { loadedAt: number; rows: RuntimeInsightRow[] }
  | null = null;
const SHORT_CODE_SOURCE_PRODUCTS_WITH_TABLE_SQL = `
      short_code_source_products AS (
        SELECT
          chain_short_code_candidates.source_product_id AS id,
          chain_short_code_candidates.short_code AS chain_short_code,
          chain_short_code_candidates.chain_key AS chain_short_code_chain_key
        FROM receipt_codes
        JOIN chain_short_code_candidates
          ON chain_short_code_candidates.short_code = receipt_codes.code
         AND chain_short_code_candidates.chain_key = $3::text
         AND chain_short_code_candidates.candidate_status = 'active_runtime'
        WHERE $3::text IN ('shufersal', 'rami_levy', 'carrefour')
          AND $4::boolean = true
      ),
`;
const SHORT_CODE_SOURCE_PRODUCTS_DISABLED_SQL = `
      short_code_source_products AS (
        SELECT
          NULL::bigint AS id,
          NULL::text AS chain_short_code,
          NULL::text AS chain_short_code_chain_key
        WHERE false
          AND $3::text IS NOT NULL
          AND $4::boolean IS NOT NULL
      ),
`;

function targetedSourceCandidatesCteSql({
  includeChainShortCodeCandidates,
}: {
  includeChainShortCodeCandidates: boolean;
}) {
  return `
      WITH receipt_codes(code) AS (
        SELECT DISTINCT unnest($1::text[])
      ),
      exact_source_products AS (
        SELECT
          sp.id,
          NULL::text AS chain_short_code,
          NULL::text AS chain_short_code_chain_key
        FROM receipt_codes
        JOIN source_products sp ON sp.source_item_code = receipt_codes.code
        JOIN chains ON chains.id = sp.chain_id
        WHERE chains.chain_code = ANY($2::text[])
          AND (
            sp.barcode_kind <> 'chain_private'
            OR chains.name = $3::text
          )
      ),
      ${
        includeChainShortCodeCandidates
          ? SHORT_CODE_SOURCE_PRODUCTS_WITH_TABLE_SQL
          : SHORT_CODE_SOURCE_PRODUCTS_DISABLED_SQL
      }
      short_code_global_peers AS (
        SELECT
          peer_sp.id,
          short_code_source_products.chain_short_code,
          short_code_source_products.chain_short_code_chain_key
        FROM short_code_source_products
        JOIN source_products origin_sp
          ON origin_sp.id = short_code_source_products.id
        JOIN source_products peer_sp
          ON peer_sp.source_item_code = origin_sp.source_item_code
        JOIN chains peer_chains ON peer_chains.id = peer_sp.chain_id
        WHERE peer_chains.chain_code = ANY($2::text[])
          AND origin_sp.barcode_kind IN ('global_ean13', 'global_upca')
          AND peer_sp.barcode_kind IN ('global_ean13', 'global_upca')
          AND origin_sp.source_item_code ~ '^[0-9]{8,14}$'
      ),
      candidate_source_products AS (
        SELECT
          id,
          array_remove(array_agg(DISTINCT chain_short_code), NULL) AS chain_short_codes,
          CASE
            WHEN count(DISTINCT chain_short_code_chain_key)
              FILTER (WHERE chain_short_code_chain_key IS NOT NULL) = 1
              THEN min(chain_short_code_chain_key)
                FILTER (WHERE chain_short_code_chain_key IS NOT NULL)
            ELSE NULL
          END AS chain_short_code_chain_key
        FROM (
          SELECT id, chain_short_code, chain_short_code_chain_key
          FROM exact_source_products
          UNION ALL
          SELECT id, chain_short_code, chain_short_code_chain_key
          FROM short_code_source_products
          UNION ALL
          SELECT id, chain_short_code, chain_short_code_chain_key
          FROM short_code_global_peers
        ) candidates
        GROUP BY id
      )
    `;
}
const TARGETED_SOURCE_CATALOG_SELECT_SQL = `
      SELECT
        sp.id::text AS source_product_id,
        sp.source_item_code,
        candidate_source_products.chain_short_codes,
        candidate_source_products.chain_short_code_chain_key,
        sp.source_item_name,
        sp.normalized_name AS normalized_source_name,
        sp.barcode_kind,
        COALESCE(pa.canonical_product_id, store_prices.canonical_product_id)::text AS canonical_product_id,
        cp.canonical_name,
        cp.normalized_name AS normalized_canonical_name,
        chains.chain_code,
        chains.name AS chain_name,
        chains.hebrew_name AS chain_hebrew_name,
        stores.name AS store_name,
        COALESCE(stores.raw->>'store_ref', stores.external_store_id, sp.raw->>'store_ref') AS store_ref,
        stores.city AS store_city,
        store_prices.snapshot_date::text AS snapshot_date,
    `;
function storeComparisonExclusionJoinSql(storeComparisonExclusionsAvailable: boolean) {
  return storeComparisonExclusionsAvailable
    ? `
      LEFT JOIN store_comparison_exclusions
        ON store_comparison_exclusions.store_id = store_prices.store_id
       AND store_comparison_exclusions.reason = '${STORE_COMPARISON_EXCLUSION_REASON}'
       AND store_comparison_exclusions.active = true
    `
    : "";
}

function targetedSourceCatalogFromSql(storeComparisonExclusionsAvailable: boolean) {
  return `
        store_prices.unit_price::text AS unit_price,
        store_prices.price_update_date::text AS price_update_date,
        sp.brand,
        sp.manufacturer_name,
        cp.category,
        sp.quantity_value::text AS quantity_value,
        sp.quantity_unit,
        sp.unit_of_measure,
        sp.pack_count,
        (
          COALESCE(
            (pa.reasons->>'customer_facing_cheaper_eligible')::boolean,
            (sp.raw->>'customer_facing_cheaper_eligible')::boolean,
            true
          )
          ${storeComparisonExclusionsAvailable ? "AND store_comparison_exclusions.store_id IS NULL" : ""}
        )
          AS customer_facing_cheaper_eligible
      FROM candidate_source_products
      JOIN source_products sp ON sp.id = candidate_source_products.id
      JOIN chains ON chains.id = sp.chain_id
      LEFT JOIN LATERAL (
        SELECT DISTINCT ON (store_prices.store_id)
          store_prices.*
        FROM store_prices
        WHERE store_prices.source_product_id = sp.id
        ORDER BY
          store_prices.store_id,
          store_prices.snapshot_date DESC,
          store_prices.imported_at DESC,
          store_prices.id DESC
      ) store_prices ON true
      LEFT JOIN stores ON stores.id = store_prices.store_id
      ${storeComparisonExclusionJoinSql(storeComparisonExclusionsAvailable)}
      LEFT JOIN LATERAL (
        SELECT canonical_product_id, reasons
        FROM product_aliases
        WHERE normalized_alias = sp.source_item_code
          AND alias_type = 'barcode'
          AND alias_creation_method = 'barcode_global'
          AND active = false
          AND source_product_id IS NULL
          AND reasons->>'seed_policy' = $5
        ORDER BY id ASC
        LIMIT 1
      ) pa ON true
      JOIN canonical_products cp ON cp.id = COALESCE(pa.canonical_product_id, store_prices.canonical_product_id)
    `;
}
const TARGETED_EFFECTIVE_PRICE_LATERAL_JOIN_SQL = `
      LEFT JOIN LATERAL (
        SELECT effective_store_prices.*
        FROM effective_store_prices
        WHERE effective_store_prices.store_price_id = store_prices.id
        ORDER BY
          effective_store_prices.snapshot_date DESC,
          effective_store_prices.promo_import_snapshot_id DESC NULLS LAST,
          effective_store_prices.updated_at DESC,
          effective_store_prices.id DESC
        LIMIT 1
      ) effective_store_prices ON true
    `;
function targetedEffectiveSourceCatalogSql(
  includeChainShortCodeCandidates: boolean,
  storeComparisonExclusionsAvailable: boolean,
) {
  return `
      ${targetedSourceCandidatesCteSql({ includeChainShortCodeCandidates })}
      ${TARGETED_SOURCE_CATALOG_SELECT_SQL}
        CASE
          WHEN effective_store_prices.promo_status IN ('regular_price', 'safe_effective_price')
            THEN COALESCE(effective_store_prices.effective_price, store_prices.price)
          ELSE store_prices.price
        END::text AS price,
        effective_store_prices.effective_price_source::text AS effective_price_source,
        effective_store_prices.promo_status::text AS promo_status,
        effective_store_prices.safe_promo_min_qty::text AS safe_promo_min_qty,
      ${targetedSourceCatalogFromSql(storeComparisonExclusionsAvailable)}
      ${TARGETED_EFFECTIVE_PRICE_LATERAL_JOIN_SQL}
      ORDER BY
        sp.source_item_code ASC,
        CASE
          WHEN effective_store_prices.promo_status IN ('regular_price', 'safe_effective_price')
            THEN COALESCE(effective_store_prices.effective_price, store_prices.price)
          ELSE store_prices.price
        END ASC NULLS LAST,
        store_prices.id ASC
    `;
}

function targetedRegularSourceCatalogSql(
  includeChainShortCodeCandidates: boolean,
  storeComparisonExclusionsAvailable: boolean,
) {
  return `
      ${targetedSourceCandidatesCteSql({ includeChainShortCodeCandidates })}
      ${TARGETED_SOURCE_CATALOG_SELECT_SQL}
        store_prices.price::text AS price,
        NULL::text AS effective_price_source,
        NULL::text AS promo_status,
        NULL::text AS safe_promo_min_qty,
      ${targetedSourceCatalogFromSql(storeComparisonExclusionsAvailable)}
      WHERE cp.id IS NOT NULL
      ORDER BY sp.source_item_code ASC, store_prices.price ASC NULLS LAST, store_prices.id ASC
    `;
}
const TARGETED_ACTIVE_ALIAS_CANDIDATES_CTE_SQL = `
      WITH receipt_names(normalized_name) AS (
        SELECT DISTINCT unnest($1::text[])
      )
    `;
const TARGETED_ACTIVE_ALIAS_SELECT_SQL = `
      SELECT
        pa.id::text AS alias_id,
        pa.alias_name,
        pa.normalized_alias,
        pa.alias_type,
        pa.alias_creation_method,
        pa.confidence::text AS alias_confidence,
        sp.id::text AS source_product_id,
        sp.source_item_code,
        sp.source_item_name,
        sp.normalized_name AS normalized_source_name,
        sp.barcode_kind,
        pa.canonical_product_id::text AS canonical_product_id,
        cp.canonical_name,
        cp.normalized_name AS normalized_canonical_name,
        chains.chain_code,
        chains.name AS chain_name,
        chains.hebrew_name AS chain_hebrew_name,
        stores.name AS store_name,
        COALESCE(stores.raw->>'store_ref', stores.external_store_id, sp.raw->>'store_ref') AS store_ref,
        stores.city AS store_city,
        store_prices.snapshot_date::text AS snapshot_date,
    `;
function targetedActiveAliasFromSql(storeComparisonExclusionsAvailable: boolean) {
  return `
        store_prices.unit_price::text AS unit_price,
        store_prices.price_update_date::text AS price_update_date,
        sp.brand,
        sp.manufacturer_name,
        cp.category,
        sp.quantity_value::text AS quantity_value,
        sp.quantity_unit,
        sp.unit_of_measure,
        sp.pack_count,
        (
          COALESCE((pa.reasons->>'customer_facing_cheaper_eligible')::boolean, true)
          ${storeComparisonExclusionsAvailable ? "AND store_comparison_exclusions.store_id IS NULL" : ""}
        )
          AS customer_facing_cheaper_eligible
      FROM receipt_names
      JOIN product_aliases pa
        ON pa.normalized_alias = receipt_names.normalized_name
       AND pa.active = true
       AND pa.source_product_id IS NOT NULL
      JOIN canonical_products cp ON cp.id = pa.canonical_product_id
      JOIN source_products sp ON sp.id = pa.source_product_id
      JOIN chains ON chains.id = sp.chain_id
      LEFT JOIN LATERAL (
        SELECT DISTINCT ON (store_prices.store_id)
          store_prices.*
        FROM store_prices
        WHERE store_prices.source_product_id = sp.id
        ORDER BY
          store_prices.store_id,
          store_prices.snapshot_date DESC,
          store_prices.imported_at DESC,
          store_prices.id DESC
      ) store_prices ON true
      LEFT JOIN stores ON stores.id = store_prices.store_id
      ${storeComparisonExclusionJoinSql(storeComparisonExclusionsAvailable)}
    `;
}

function targetedEffectiveActiveAliasSql(storeComparisonExclusionsAvailable: boolean) {
  return `
      ${TARGETED_ACTIVE_ALIAS_CANDIDATES_CTE_SQL}
      ${TARGETED_ACTIVE_ALIAS_SELECT_SQL}
        CASE
          WHEN effective_store_prices.promo_status IN ('regular_price', 'safe_effective_price')
            THEN COALESCE(effective_store_prices.effective_price, store_prices.price)
          ELSE store_prices.price
        END::text AS price,
        effective_store_prices.effective_price_source::text AS effective_price_source,
        effective_store_prices.promo_status::text AS promo_status,
        effective_store_prices.safe_promo_min_qty::text AS safe_promo_min_qty,
      ${targetedActiveAliasFromSql(storeComparisonExclusionsAvailable)}
      ${TARGETED_EFFECTIVE_PRICE_LATERAL_JOIN_SQL}
      WHERE chains.chain_code = ANY($2::text[])
      ORDER BY pa.normalized_alias ASC, price ASC NULLS LAST, store_prices.id ASC
    `;
}

function targetedRegularActiveAliasSql(storeComparisonExclusionsAvailable: boolean) {
  return `
      ${TARGETED_ACTIVE_ALIAS_CANDIDATES_CTE_SQL}
      ${TARGETED_ACTIVE_ALIAS_SELECT_SQL}
        store_prices.price::text AS price,
        NULL::text AS effective_price_source,
        NULL::text AS promo_status,
        NULL::text AS safe_promo_min_qty,
      ${targetedActiveAliasFromSql(storeComparisonExclusionsAvailable)}
      WHERE chains.chain_code = ANY($2::text[])
      ORDER BY pa.normalized_alias ASC, store_prices.price ASC NULLS LAST, store_prices.id ASC
    `;
}

interface RuntimeCatalogDbRow {
  source_product_id: string;
  source_item_code: string;
  chain_short_codes?: string[] | null;
  chain_short_code_chain_key?: string | null;
  source_item_name: string;
  normalized_source_name: string;
  barcode_kind: string;
  canonical_product_id: string;
  canonical_name: string;
  normalized_canonical_name: string;
  chain_code: string | null;
  chain_name: string;
  chain_hebrew_name: string | null;
  store_name: string | null;
  store_ref: string | null;
  store_city: string | null;
  snapshot_date: string | null;
  price: string | null;
  unit_price: string | null;
  price_update_date: string | null;
  brand: string | null;
  manufacturer_name: string | null;
  category?: string | null;
  quantity_value: string | null;
  quantity_unit: string | null;
  unit_of_measure: string | null;
  pack_count: number | null;
  customer_facing_cheaper_eligible: boolean;
  effective_price_source?: string | null;
  promo_status?: string | null;
  safe_promo_min_qty?: string | null;
}

interface RuntimeActiveAliasDbRow extends RuntimeCatalogDbRow {
  alias_id: string;
  alias_name: string;
  normalized_alias: string;
  alias_type: string;
  alias_creation_method: string;
  alias_confidence: string;
}

export interface TargetedRuntimeCatalogInput {
  receiptLines: ReceiptLineInput[];
  receiptStore: Store;
  enableChainShortCodeMatching: boolean;
  enableActiveAliasMatching: boolean;
}

export interface TargetedRuntimeCatalogResult {
  catalogRows: RuntimeCatalogRow[];
  activeAliasRows: RuntimeActiveAliasRow[];
}

type RepositoryChainKey =
  | "shufersal"
  | "rami_levy"
  | "carrefour"
  | "osher_ad"
  | "tiv_taam"
  | "yohananof"
  | "mahsani_hashuk"
  | "victory"
  | "zol_vebegadol";

export async function loadTargetedRuntimeCatalog(
  input: TargetedRuntimeCatalogInput,
): Promise<TargetedRuntimeCatalogResult> {
  const receiptCodes = extractReceiptCodes(input.receiptLines);
  const receiptNames = extractReceiptNames(input.receiptLines);
  const receiptChainKey = classifyReceiptStoreForRepository(input.receiptStore);
  const [effectivePricesAvailable, storeComparisonExclusionsAvailable] =
    await Promise.all([
      hasEffectiveStorePricesTable(),
      hasStoreComparisonExclusionsTable(),
    ]);
  const [catalogRows, activeAliasRows] = await Promise.all([
    loadTargetedSourceCatalogRows({
      receiptCodes,
      receiptChainKey,
      effectivePricesAvailable,
      storeComparisonExclusionsAvailable,
      enableChainShortCodeMatching: input.enableChainShortCodeMatching,
    }),
    input.enableActiveAliasMatching
      ? loadTargetedActiveAliasRows({
          normalizedReceiptNames: receiptNames,
          effectivePricesAvailable,
          storeComparisonExclusionsAvailable,
        })
      : Promise.resolve([]),
  ]);

  return { catalogRows, activeAliasRows };
}

export async function loadManualSeedDemoCatalog(): Promise<RuntimeCatalogRow[]> {
  // This is an internal demo bridge over inactive seed aliases. Runtime alias
  // matching stays disabled until the evaluator/promotion gates explicitly move.
  const latestPriceJoinSql = await loadLatestPriceLateralJoinSql();
  const result = await queryDatabase<{
    source_product_id: string;
    source_item_code: string;
    source_item_name: string;
    normalized_source_name: string;
    barcode_kind: string;
    canonical_product_id: string;
    canonical_name: string;
    normalized_canonical_name: string;
    chain_code: string | null;
    chain_name: string;
    chain_hebrew_name: string | null;
    store_name: string | null;
    store_ref: string | null;
    store_city: string | null;
    snapshot_date: string | null;
    price: string | null;
    unit_price: string | null;
    price_update_date: string | null;
    brand: string | null;
    manufacturer_name: string | null;
    category: string | null;
    quantity_value: string | null;
    quantity_unit: string | null;
    unit_of_measure: string | null;
    pack_count: number | null;
    customer_facing_cheaper_eligible: boolean;
  }>(
    `
      SELECT
        sp.id::text AS source_product_id,
        sp.source_item_code,
        sp.source_item_name,
        sp.normalized_name AS normalized_source_name,
        sp.barcode_kind,
        pa.canonical_product_id::text AS canonical_product_id,
        cp.canonical_name,
        cp.normalized_name AS normalized_canonical_name,
        chains.chain_code,
        chains.name AS chain_name,
        chains.hebrew_name AS chain_hebrew_name,
        stores.name AS store_name,
        COALESCE(stores.raw->>'store_ref', sp.raw->>'store_ref') AS store_ref,
        stores.city AS store_city,
        latest_price.snapshot_date::text AS snapshot_date,
        latest_price.price::text AS price,
        latest_price.unit_price::text AS unit_price,
        latest_price.price_update_date::text AS price_update_date,
        sp.brand,
        sp.manufacturer_name,
        cp.category,
        sp.quantity_value::text AS quantity_value,
        sp.quantity_unit,
        sp.unit_of_measure,
        sp.pack_count,
        COALESCE((pa.reasons->>'customer_facing_cheaper_eligible')::boolean, true)
          AS customer_facing_cheaper_eligible
      FROM source_products sp
      JOIN chains ON chains.id = sp.chain_id
      JOIN product_aliases pa
        ON pa.normalized_alias = sp.source_item_code
       AND pa.alias_type = 'barcode'
       AND pa.alias_creation_method = 'barcode_global'
       AND pa.active = false
       AND pa.source_product_id IS NULL
       AND pa.reasons->>'seed_policy' = $2
      JOIN canonical_products cp ON cp.id = pa.canonical_product_id
      LEFT JOIN stores
        ON stores.chain_id = sp.chain_id
       AND stores.raw->>'store_ref' = sp.raw->>'store_ref'
      ${latestPriceJoinSql}
      WHERE chains.chain_code = ANY($1::text[])
      ORDER BY cp.canonical_name ASC, chains.name ASC, sp.source_item_code ASC
    `,
    [MANUAL_SEED_DEMO_CHAIN_CODES, MANUAL_SEED_DEMO_ALIAS_POLICY],
  );

  return result.rows.map((row) => ({
    sourceProductId: row.source_product_id,
    sourceItemCode: row.source_item_code,
    sourceItemName: row.source_item_name,
    normalizedSourceName: row.normalized_source_name,
    barcodeKind: row.barcode_kind,
    canonicalProductId: row.canonical_product_id,
    canonicalName: row.canonical_name,
    normalizedCanonicalName: row.normalized_canonical_name,
    chainCode: row.chain_code,
    chainName: row.chain_name,
    chainHebrewName: row.chain_hebrew_name,
    storeName: row.store_name,
    storeRef: row.store_ref,
    storeCity: row.store_city,
    snapshotDate: row.snapshot_date,
    price: parseNullableNumber(row.price),
    unitPrice: parseNullableNumber(row.unit_price),
    priceUpdateDate: row.price_update_date,
    brand: row.brand,
    manufacturerName: row.manufacturer_name,
    category: row.category,
    quantityValue: parseNullableNumber(row.quantity_value),
    quantityUnit: row.quantity_unit,
    unitOfMeasure: row.unit_of_measure,
    packCount: row.pack_count,
    customerFacingCheaperEligible: row.customer_facing_cheaper_eligible,
  }));
}

export async function loadActiveAliasCatalog(): Promise<RuntimeActiveAliasRow[]> {
  const latestPriceJoinSql = await loadLatestPriceLateralJoinSql();
  const result = await queryDatabase<{
    alias_id: string;
    alias_name: string;
    normalized_alias: string;
    alias_type: string;
    alias_creation_method: string;
    alias_confidence: string;
    source_product_id: string;
    source_item_code: string;
    source_item_name: string;
    normalized_source_name: string;
    barcode_kind: string;
    canonical_product_id: string;
    canonical_name: string;
    normalized_canonical_name: string;
    chain_code: string | null;
    chain_name: string;
    chain_hebrew_name: string | null;
    store_name: string | null;
    store_ref: string | null;
    store_city: string | null;
    snapshot_date: string | null;
    price: string | null;
    unit_price: string | null;
    price_update_date: string | null;
    brand: string | null;
    manufacturer_name: string | null;
    category: string | null;
    quantity_value: string | null;
    quantity_unit: string | null;
    unit_of_measure: string | null;
    pack_count: number | null;
    customer_facing_cheaper_eligible: boolean;
  }>(
    `
      SELECT
        pa.id::text AS alias_id,
        pa.alias_name,
        pa.normalized_alias,
        pa.alias_type,
        pa.alias_creation_method,
        pa.confidence::text AS alias_confidence,
        sp.id::text AS source_product_id,
        sp.source_item_code,
        sp.source_item_name,
        sp.normalized_name AS normalized_source_name,
        sp.barcode_kind,
        pa.canonical_product_id::text AS canonical_product_id,
        cp.canonical_name,
        cp.normalized_name AS normalized_canonical_name,
        chains.chain_code,
        chains.name AS chain_name,
        chains.hebrew_name AS chain_hebrew_name,
        stores.name AS store_name,
        COALESCE(stores.raw->>'store_ref', sp.raw->>'store_ref') AS store_ref,
        stores.city AS store_city,
        latest_price.snapshot_date::text AS snapshot_date,
        latest_price.price::text AS price,
        latest_price.unit_price::text AS unit_price,
        latest_price.price_update_date::text AS price_update_date,
        sp.brand,
        sp.manufacturer_name,
        cp.category,
        sp.quantity_value::text AS quantity_value,
        sp.quantity_unit,
        sp.unit_of_measure,
        sp.pack_count,
        COALESCE((pa.reasons->>'customer_facing_cheaper_eligible')::boolean, true)
          AS customer_facing_cheaper_eligible
      FROM product_aliases pa
      JOIN canonical_products cp ON cp.id = pa.canonical_product_id
      JOIN source_products sp ON sp.id = pa.source_product_id
      JOIN chains ON chains.id = sp.chain_id
      LEFT JOIN stores
        ON stores.chain_id = sp.chain_id
       AND stores.raw->>'store_ref' = sp.raw->>'store_ref'
      ${latestPriceJoinSql}
      WHERE pa.active = true
        AND pa.source_product_id IS NOT NULL
        AND chains.chain_code = ANY($1::text[])
      ORDER BY pa.normalized_alias ASC, cp.canonical_name ASC, chains.name ASC
    `,
    [MANUAL_SEED_DEMO_CHAIN_CODES],
  );

  return result.rows.map((row) => ({
    aliasId: row.alias_id,
    aliasName: row.alias_name,
    normalizedAlias: row.normalized_alias,
    aliasType: row.alias_type,
    aliasCreationMethod: row.alias_creation_method,
    aliasConfidence: Number.parseFloat(row.alias_confidence),
    sourceProductId: row.source_product_id,
    sourceItemCode: row.source_item_code,
    sourceItemName: row.source_item_name,
    normalizedSourceName: row.normalized_source_name,
    barcodeKind: row.barcode_kind,
    canonicalProductId: row.canonical_product_id,
    canonicalName: row.canonical_name,
    normalizedCanonicalName: row.normalized_canonical_name,
    chainCode: row.chain_code,
    chainName: row.chain_name,
    chainHebrewName: row.chain_hebrew_name,
    storeName: row.store_name,
    storeRef: row.store_ref,
    storeCity: row.store_city,
    snapshotDate: row.snapshot_date,
    price: parseNullableNumber(row.price),
    unitPrice: parseNullableNumber(row.unit_price),
    priceUpdateDate: row.price_update_date,
    brand: row.brand,
    manufacturerName: row.manufacturer_name,
    category: row.category,
    quantityValue: parseNullableNumber(row.quantity_value),
    quantityUnit: row.quantity_unit,
    unitOfMeasure: row.unit_of_measure,
    packCount: row.pack_count,
    customerFacingCheaperEligible: row.customer_facing_cheaper_eligible,
  }));
}

async function loadTargetedSourceCatalogRows({
  receiptCodes,
  receiptChainKey,
  effectivePricesAvailable,
  storeComparisonExclusionsAvailable,
  enableChainShortCodeMatching,
}: {
  receiptCodes: string[];
  receiptChainKey: RepositoryChainKey | null;
  effectivePricesAvailable: boolean;
  storeComparisonExclusionsAvailable: boolean;
  enableChainShortCodeMatching: boolean;
}): Promise<RuntimeCatalogRow[]> {
  if (receiptCodes.length === 0) return [];
  const includeChainShortCodeCandidates =
    enableChainShortCodeMatching &&
    receiptChainKey !== null &&
    (await hasChainShortCodeCandidatesTable());

  const result = await queryDatabase<RuntimeCatalogDbRow>(
    effectivePricesAvailable
      ? targetedEffectiveSourceCatalogSql(
          includeChainShortCodeCandidates,
          storeComparisonExclusionsAvailable,
        )
      : targetedRegularSourceCatalogSql(
          includeChainShortCodeCandidates,
          storeComparisonExclusionsAvailable,
        ),
    [
      receiptCodes,
      MANUAL_SEED_DEMO_CHAIN_CODES,
      receiptChainKey,
      enableChainShortCodeMatching,
      MANUAL_SEED_DEMO_ALIAS_POLICY,
    ],
  );

  return result.rows.map(mapRuntimeCatalogDbRow);
}

async function loadTargetedActiveAliasRows({
  normalizedReceiptNames,
  effectivePricesAvailable,
  storeComparisonExclusionsAvailable,
}: {
  normalizedReceiptNames: string[];
  effectivePricesAvailable: boolean;
  storeComparisonExclusionsAvailable: boolean;
}): Promise<RuntimeActiveAliasRow[]> {
  if (normalizedReceiptNames.length === 0) return [];

  const result = await queryDatabase<RuntimeActiveAliasDbRow>(
    effectivePricesAvailable
      ? targetedEffectiveActiveAliasSql(storeComparisonExclusionsAvailable)
      : targetedRegularActiveAliasSql(storeComparisonExclusionsAvailable),
    [normalizedReceiptNames, MANUAL_SEED_DEMO_CHAIN_CODES],
  );

  return result.rows.map((row) => ({
    ...mapRuntimeCatalogDbRow(row),
    aliasId: row.alias_id,
    aliasName: row.alias_name,
    normalizedAlias: row.normalized_alias,
    aliasType: row.alias_type,
    aliasCreationMethod: row.alias_creation_method,
    aliasConfidence: Number.parseFloat(row.alias_confidence),
  }));
}

function mapRuntimeCatalogDbRow(row: RuntimeCatalogDbRow): RuntimeCatalogRow {
  return {
    sourceProductId: row.source_product_id,
    sourceItemCode: row.source_item_code,
    chainShortCodes: row.chain_short_codes ?? [],
    chainShortCodeChainKey: row.chain_short_code_chain_key ?? null,
    sourceItemName: row.source_item_name,
    normalizedSourceName: row.normalized_source_name,
    barcodeKind: row.barcode_kind,
    canonicalProductId: row.canonical_product_id,
    canonicalName: row.canonical_name,
    normalizedCanonicalName: row.normalized_canonical_name,
    chainCode: row.chain_code,
    chainName: row.chain_name,
    chainHebrewName: row.chain_hebrew_name,
    storeName: row.store_name,
    storeRef: row.store_ref,
    storeCity: row.store_city,
    snapshotDate: row.snapshot_date,
    price: parseNullableNumber(row.price),
    unitPrice: parseNullableNumber(row.unit_price),
    priceUpdateDate: row.price_update_date,
    brand: row.brand,
    manufacturerName: row.manufacturer_name,
    category: row.category ?? null,
    quantityValue: parseNullableNumber(row.quantity_value),
    quantityUnit: row.quantity_unit,
    unitOfMeasure: row.unit_of_measure,
    packCount: row.pack_count,
    customerFacingCheaperEligible: row.customer_facing_cheaper_eligible,
    effectivePriceSource: row.effective_price_source ?? null,
    promoStatus: row.promo_status ?? null,
    safePromoMinQty: parseNullableNumber(row.safe_promo_min_qty ?? null),
  };
}

export async function withRuntimeInsightScanEpoch<Value>(
  operation: (client: DatabaseQueryExecutor) => Promise<Value>,
): Promise<Value> {
  return withDatabaseTransaction(
    async (client) => {
      await acquireGeneratedInsightScanEpoch(client);
      return operation(client);
    },
    { isolationLevel: "READ COMMITTED" },
  );
}

export async function loadRuntimeInsights(): Promise<RuntimeInsightRow[]> {
  try {
    const dbRows = await loadRuntimeInsightRowsFromDatabase();
    if (dbRows.length > 0) return dbRows;
  } catch (error) {
    console.warn(
      "[mvp-catalog-repository] failed to load DB insights; falling back to insight sheet",
      error,
    );
  }

  return loadRuntimeInsightsFromSheet();
}

export async function loadRuntimeInsightsForScanEpoch(
  executor: DatabaseQueryExecutor,
): Promise<RuntimeInsightRow[]> {
  const dbRead = await loadRuntimeInsightsWithinSavepoint(executor);
  if (dbRead.ok) return dbRead.rows;
  console.warn(
    "[mvp-catalog-repository] failed to load DB insights inside the scan epoch; continuing without editorial insights",
    dbRead.error,
  );
  return [];
}

async function loadRuntimeInsightsWithinSavepoint(
  executor: DatabaseQueryExecutor,
): Promise<
  | { ok: true; rows: RuntimeInsightRow[] }
  | { error: unknown; ok: false }
> {
  await executor.query("SAVEPOINT runtime_insight_load");
  try {
    const rows = await loadRuntimeInsightRowsFromDatabase(executor);
    await executor.query("RELEASE SAVEPOINT runtime_insight_load");
    return { ok: true, rows };
  } catch (error) {
    try {
      await executor.query("ROLLBACK TO SAVEPOINT runtime_insight_load");
      await executor.query("RELEASE SAVEPOINT runtime_insight_load");
    } catch (recoveryError) {
      throw new AggregateError(
        [error, recoveryError],
        "Transactional insight read failed and its savepoint could not be recovered.",
      );
    }
    return { error, ok: false };
  }
}

async function loadRuntimeInsightRowsFromDatabase(
  executor?: DatabaseQueryExecutor,
): Promise<RuntimeInsightRow[]> {
  const columns = await loadInsightColumnNames(executor);
  const normalizedProductNameSelect = columns.has("normalized_product_name")
    ? "normalized_product_name"
    : "NULL::text AS normalized_product_name";
  const activeSelect = columns.has("active") ? "active" : "true AS active";
  const matchScopeSelect = columns.has("match_scope")
    ? "match_scope"
    : "'exact_or_broad'::text AS match_scope";
  const activeWhere = columns.has("active") ? "WHERE active = true" : "";

  const result = await repositoryQuery<{
    id: string;
    canonical_product_id: string | null;
    product_barcode: string | null;
    product_name: string | null;
    normalized_product_name: string | null;
    category: string;
    insight_text: string;
    reason_category: string | null;
    active: boolean | null;
    match_scope: "exact_only" | "exact_or_broad" | null;
  }>(
    executor,
    `
      SELECT
        id::text,
        canonical_product_id::text,
        product_barcode,
        product_name,
        ${normalizedProductNameSelect},
        category,
        insight_text,
        reason_category,
        ${activeSelect},
        ${matchScopeSelect}
      FROM insights
      ${activeWhere}
      ORDER BY id ASC
    `,
  );

  return result.rows.map((row) => ({
    id: row.id,
    canonicalProductId: row.canonical_product_id,
    productBarcode: row.product_barcode,
    productName: row.product_name,
    normalizedProductName: row.normalized_product_name,
    category: row.category,
    insightText: row.insight_text,
    reasonCategory: row.reason_category,
    active: row.active,
    matchScope: row.match_scope,
  }));
}

async function loadRuntimeInsightsFromSheet(): Promise<RuntimeInsightRow[]> {
  const cached = runtimeInsightSheetCache;
  const now = Date.now();
  if (cached && now - cached.loadedAt < INSIGHT_SHEET_CACHE_MS) {
    return cached.rows;
  }

  const response = await fetch(INSIGHT_SHEET_SOURCE_URL);
  if (!response.ok) {
    throw new Error(
      `Failed to fetch runtime insight sheet: ${response.status} ${response.statusText}`,
    );
  }

  const rows = parseRuntimeInsightSheetCsv(await response.text());
  runtimeInsightSheetCache = { loadedAt: now, rows };
  return rows;
}

function parseRuntimeInsightSheetCsv(csvText: string): RuntimeInsightRow[] {
  const rows = parseCsvRows(csvText).filter((row) =>
    row.some((cell) => cell.trim()),
  );
  const [headers, ...dataRows] = rows;
  verifyRuntimeInsightSheetHeaders(headers ?? []);

  const insights: RuntimeInsightRow[] = [];
  const seenInsightIds = new Set<string>();

  for (let rowIndex = 0; rowIndex < dataRows.length; rowIndex += 1) {
    const row = padCsvRow(dataRows[rowIndex], INSIGHT_SHEET_REQUIRED_HEADERS.length);
    const productName = cleanCsvCell(row[0]);
    const insightText = cleanCsvCell(row[1]);
    if (!productName || !insightText) continue;

    const productBarcode = normalizeInsightBarcode(row[3]);
    const normalizedProductName = normalizeProductName(productName);
    const id = productBarcode
      ? `sheet1:barcode:${productBarcode}`
      : `sheet1:broad:${slugInsightId(normalizedProductName)}`;
    if (seenInsightIds.has(id)) continue;
    seenInsightIds.add(id);

    insights.push({
      id,
      canonicalProductId: null,
      productBarcode,
      productName,
      normalizedProductName,
      category: "למה זה יקר",
      insightText,
      reasonCategory: "government_or_regulation",
      active: true,
      matchScope: "exact_or_broad",
    });
  }

  return insights;
}

function verifyRuntimeInsightSheetHeaders(headers: string[]) {
  const normalizedHeaders = padCsvRow(
    headers,
    INSIGHT_SHEET_REQUIRED_HEADERS.length,
  ).map(cleanCsvCell);
  const mismatch = INSIGHT_SHEET_REQUIRED_HEADERS.findIndex(
    (header, index) => normalizedHeaders[index] !== header,
  );
  if (mismatch === -1) return;

  throw new Error(
    `Unexpected insight sheet header at column ${mismatch + 1}: expected ${INSIGHT_SHEET_REQUIRED_HEADERS[mismatch]}, got ${normalizedHeaders[mismatch] || "(blank)"}`,
  );
}

function parseCsvRows(text: string) {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    const next = text[index + 1];

    if (inQuotes) {
      if (char === "\"" && next === "\"") {
        cell += "\"";
        index += 1;
      } else if (char === "\"") {
        inQuotes = false;
      } else {
        cell += char;
      }
      continue;
    }

    if (char === "\"") {
      inQuotes = true;
    } else if (char === ",") {
      row.push(cell);
      cell = "";
    } else if (char === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else if (char !== "\r") {
      cell += char;
    }
  }

  row.push(cell);
  rows.push(row);
  return rows;
}

function padCsvRow(row: string[], length: number) {
  return Array.from({ length }, (_, index) => row[index] ?? "");
}

function cleanCsvCell(value: unknown) {
  return String(value ?? "").trim().replace(/\s+/gu, " ");
}

function normalizeInsightBarcode(value: unknown) {
  const digits = String(value ?? "").replace(/\D/gu, "");
  return digits.length >= 8 && digits.length <= 14 ? digits : null;
}

function slugInsightId(value: string) {
  return normalizeProductName(value).replace(/\s+/gu, "-");
}

async function loadInsightColumnNames(executor?: DatabaseQueryExecutor) {
  const result = await repositoryQuery<{ column_name: string }>(
    executor,
    `
      SELECT column_name
      FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'insights'
    `,
  );

  return new Set(result.rows.map((row) => row.column_name));
}

function extractReceiptCodes(lines: ReceiptLineInput[]) {
  return [
    ...new Set(
      lines
        .map((line) => String(line.itemCode ?? "").replace(/\D/g, ""))
        .filter((code) => code.length >= 4),
    ),
  ];
}

function extractReceiptNames(lines: ReceiptLineInput[]) {
  return [
    ...new Set(
      lines
        .map((line) => normalizeProductName(line.rawName))
        .filter((value): value is string => Boolean(value)),
    ),
  ];
}

function classifyReceiptStoreForRepository(store: Store): RepositoryChainKey | null {
  const normalized = `${store.chain} ${store.name}`.toLowerCase();
  if (
    normalized.includes("7290027600007") ||
    normalized.includes("shufersal") ||
    normalized.includes("שופרסל")
  ) {
    return "shufersal";
  }
  if (
    normalized.includes("7290058140886") ||
    normalized.includes("rami") ||
    normalized.includes("רמי לוי")
  ) {
    return "rami_levy";
  }
  if (
    normalized.includes("7290055700007") ||
    normalized.includes("carrefour") ||
    normalized.includes("קרפור")
  ) {
    return "carrefour";
  }
  if (
    normalized.includes("7290103152017") ||
    normalized.includes("osher_ad") ||
    normalized.includes("osher ad") ||
    normalized.includes("osherad") ||
    normalized.includes("אושר עד")
  ) {
    return "osher_ad";
  }
  if (
    normalized.includes("7290873255550") ||
    normalized.includes("tiv_taam") ||
    normalized.includes("tiv taam") ||
    normalized.includes("tivtaam") ||
    normalized.includes("טיב טעם")
  ) {
    return "tiv_taam";
  }
  if (
    normalized.includes("7290803800003") ||
    normalized.includes("yohananof") ||
    normalized.includes("yochananof") ||
    normalized.includes("יוחננוף")
  ) {
    return "yohananof";
  }
  if (
    normalized.includes("7290661400001") ||
    normalized.includes("mahsani_hashuk") ||
    normalized.includes("mahsanei_hashuk") ||
    normalized.includes("mahsanei hashuk") ||
    normalized.includes("מחסני השוק")
  ) {
    return "mahsani_hashuk";
  }
  if (
    normalized.includes("7290696200003") ||
    normalized.includes("victory") ||
    normalized.includes("ויקטורי")
  ) {
    return "victory";
  }
  if (
    normalized.includes("7290058173198") ||
    normalized.includes("zol_vebegadol") ||
    normalized.includes("zol vebegadol") ||
    normalized.includes("zol vegadol") ||
    normalized.includes("זול ובגדול") ||
    normalized.includes("זול בגדול")
  ) {
    return "zol_vebegadol";
  }
  return null;
}

async function loadLatestPriceLateralJoinSql() {
  const [effectivePricesAvailable, storeComparisonExclusionsAvailable] =
    await Promise.all([
      hasEffectiveStorePricesTable(),
      hasStoreComparisonExclusionsTable(),
    ]);
  const sql = effectivePricesAvailable
    ? EFFECTIVE_PRICE_LATERAL_JOIN_SQL
    : REGULAR_PRICE_LATERAL_JOIN_SQL;
  return sql.replace(
    STORE_COMPARISON_EXCLUSION_FILTER_MARKER,
    storeComparisonExclusionsAvailable ? STORE_COMPARISON_EXCLUSION_FILTER_SQL : "",
  );
}

async function hasEffectiveStorePricesTable() {
  try {
    const result = await queryDatabase<{ present: boolean }>(
      `
        SELECT to_regclass('public.effective_store_prices') IS NOT NULL AS present
      `,
    );
    return result.rows[0]?.present === true;
  } catch {
    return false;
  }
}

async function hasStoreComparisonExclusionsTable() {
  try {
    const result = await queryDatabase<{ present: boolean }>(
      `
        SELECT to_regclass('public.store_comparison_exclusions') IS NOT NULL AS present
      `,
    );
    return result.rows[0]?.present === true;
  } catch {
    return false;
  }
}

async function hasChainShortCodeCandidatesTable() {
  try {
    const result = await queryDatabase<{ present: boolean }>(
      `
        SELECT to_regclass('public.chain_short_code_candidates') IS NOT NULL AS present
      `,
    );
    return result.rows[0]?.present === true;
  } catch {
    return false;
  }
}

export async function saveScanSession(
  response: ScanResponse,
  executor?: DatabaseQueryExecutor,
): Promise<string> {
  const totals = calculateScanSessionTotals(response);
  const result = await repositoryQuery<{ id: string }>(
    executor,
    `
      INSERT INTO scan_sessions
        (
          chain_name,
          store_name,
          snapshot_date,
          receipt_paid_total,
          matched_paid_total,
          unmatched_paid_total,
          fair_total,
          frayer_tax,
          matched_products,
          unmatched_summary
        )
      VALUES
        ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10::jsonb)
      RETURNING id::text
    `,
    [
      response.store.chain,
      response.store.name,
      response.snapshotDate,
      totals.receiptPaidTotal,
      totals.matchedPaidTotal,
      totals.unmatchedPaidTotal,
      response.summary.fairTotal,
      response.summary.frayerTax,
      JSON.stringify(response.products),
      JSON.stringify({
        unmatchedProducts: response.unmatchedProducts ?? [],
        intake: response.intake ?? null,
        capabilityFlags: response.capabilityFlags ?? null,
      }),
    ],
  );

  return result.rows[0].id;
}

async function repositoryQuery<Row>(
  executor: DatabaseQueryExecutor | undefined,
  text: string,
  values: DatabaseQueryValue[] = [],
) {
  return executor
    ? executor.query<Row>(text, values)
    : queryDatabase<Row>(text, values);
}

export async function loadScanSession(sessionId: string): Promise<ScanResponse | null> {
  const result = await queryDatabase<{
    id: string;
    chain_name: string | null;
    store_name: string | null;
    snapshot_date: string | null;
    receipt_paid_total: string | null;
    matched_paid_total: string | null;
    fair_total: string | null;
    frayer_tax: string | null;
    matched_products: unknown;
    unmatched_summary: unknown;
  }>(
    `
      SELECT
        id::text,
        chain_name,
        store_name,
        snapshot_date::text,
        receipt_paid_total::text,
        matched_paid_total::text,
        fair_total::text,
        frayer_tax::text,
        matched_products,
        unmatched_summary
      FROM scan_sessions
      WHERE id = $1
        AND expires_at > now()
      LIMIT 1
    `,
    [sessionId],
  );

  const row = result.rows[0];
  if (!row) {
    await tryPurgeExpiredScanSessionById(sessionId);
    return null;
  }

  const products = prioritizeProductsWithInsights(
    Array.isArray(row.matched_products)
      ? (row.matched_products as ScanResponse["products"])
      : [],
  );
  const unmatchedSummary =
    row.unmatched_summary &&
    typeof row.unmatched_summary === "object" &&
    !Array.isArray(row.unmatched_summary)
      ? (row.unmatched_summary as {
          unmatchedProducts?: ScanResponse["unmatchedProducts"];
          intake?: ScanResponse["intake"] | null;
          capabilityFlags?: ScanResponse["capabilityFlags"] | null;
        })
      : {};
  const paidTotal =
    parseNullableNumber(row.matched_paid_total) ??
    parseNullableNumber(row.receipt_paid_total) ??
    0;
  const unmatchedPaidTotal = roundMoney(
    Math.max(0, (parseNullableNumber(row.receipt_paid_total) ?? paidTotal) - paidTotal),
  );
  const fairTotal = parseNullableNumber(row.fair_total) ?? paidTotal;
  const frayerTax = parseNullableNumber(row.frayer_tax) ?? 0;
  const unmatchedProducts = unmatchedSummary.unmatchedProducts ?? [];

  return {
    sessionId: row.id,
    snapshotDate: row.snapshot_date ?? new Date().toISOString().slice(0, 10),
    store: {
      name: row.store_name ?? "MVP proof store",
      chain: row.chain_name ?? "MVP proof chain",
      city: "",
    },
    summary: {
      paidTotal,
      receiptPaidTotal: roundMoney(paidTotal + unmatchedPaidTotal),
      matchedPaidTotal: paidTotal,
      unmatchedPaidTotal,
      fairTotal,
      frayerTax,
      frayerTaxPct: paidTotal > 0 ? roundMoney((frayerTax / paidTotal) * 100) : 0,
      itemCount: products.length,
      matchedCount: products.length,
      receiptLineCount: products.length + unmatchedProducts.length,
      unmatchedCount: unmatchedProducts.length,
      outlierCount: products.filter((product) => product.diff > 0).length,
      topOutliers: products
        .filter((product) => product.diff > 0)
        .sort((left, right) => right.diff - left.diff)
        .slice(0, 5)
        .map((product) => ({
          id: product.id,
          name: product.name,
          diff: product.diff,
        })),
      annualProjection: roundMoney(frayerTax * 52),
    },
    products,
    unmatchedProducts,
    intake: unmatchedSummary.intake ?? undefined,
    capabilityFlags: unmatchedSummary.capabilityFlags ?? undefined,
  };
}

export async function purgeExpiredScanSessions(): Promise<number> {
  const result = await queryDatabase(
    `
      DELETE FROM scan_sessions
      WHERE expires_at <= now()
    `,
  );
  return result.rowCount ?? 0;
}

export function calculateScanSessionTotals(response: ScanResponse) {
  const matchedPaidTotal = roundMoney(
    response.products.reduce((sum, product) => sum + product.pricePaid, 0),
  );
  const unmatchedPaidTotal = roundMoney(
    response.unmatchedProducts?.reduce(
      (sum, product) => sum + product.pricePaid,
      0,
    ) ?? 0,
  );

  return {
    matchedPaidTotal,
    unmatchedPaidTotal,
    receiptPaidTotal: roundMoney(matchedPaidTotal + unmatchedPaidTotal),
  };
}

async function tryPurgeExpiredScanSessionById(sessionId: string): Promise<void> {
  try {
    await queryDatabase(
      `
        DELETE FROM scan_sessions
        WHERE id = $1
          AND expires_at <= now()
      `,
      [sessionId],
    );
  } catch {
    // Session lookup should still fail closed as SESSION_LOST if cleanup fails.
  }
}

function parseNullableNumber(value: string | null): number | null {
  if (value === null) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function roundMoney(value: number) {
  return Math.round(value * 100) / 100;
}
