import type { ScanResponse } from "@/types/api";
import type {
  RuntimeActiveAliasRow,
  RuntimeCatalogRow,
} from "@/lib/backend/runtime-matcher";
import { queryDatabase } from "./db";

const MANUAL_SEED_DEMO_CHAIN_CODES = ["7290027600007", "7290058140886"];
const MANUAL_SEED_DEMO_ALIAS_POLICY =
  "inactive_candidate_only_until_evaluator_promotion";
const LATEST_PORTAL_STAGING_SNAPSHOT_DATE_SQL = `
          SELECT import_snapshots.snapshot_date::date
          FROM import_snapshots
          WHERE import_snapshots.source = 'portal'
            AND import_snapshots.status = 'completed'
            AND COALESCE((import_snapshots.row_counts->>'staging_rows')::int, 0) > 0
          ORDER BY import_snapshots.id DESC
          LIMIT 1
        `;

export async function loadManualSeedDemoCatalog(): Promise<RuntimeCatalogRow[]> {
  // This is an internal demo bridge over inactive seed aliases. Runtime alias
  // matching stays disabled until the evaluator/promotion gates explicitly move.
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
      LEFT JOIN LATERAL (
        SELECT
          store_prices.snapshot_date,
          store_prices.price,
          store_prices.unit_price,
          store_prices.price_update_date
        FROM store_prices
        WHERE store_prices.source_product_id = sp.id
          AND (stores.id IS NULL OR store_prices.store_id = stores.id)
          AND store_prices.snapshot_date = (${LATEST_PORTAL_STAGING_SNAPSHOT_DATE_SQL})
        ORDER BY store_prices.snapshot_date DESC, store_prices.imported_at DESC
        LIMIT 1
      ) latest_price ON true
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
    quantityValue: parseNullableNumber(row.quantity_value),
    quantityUnit: row.quantity_unit,
    unitOfMeasure: row.unit_of_measure,
    packCount: row.pack_count,
    customerFacingCheaperEligible: row.customer_facing_cheaper_eligible,
  }));
}

export async function loadActiveAliasCatalog(): Promise<RuntimeActiveAliasRow[]> {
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
      LEFT JOIN LATERAL (
        SELECT
          store_prices.snapshot_date,
          store_prices.price,
          store_prices.unit_price,
          store_prices.price_update_date
        FROM store_prices
        WHERE store_prices.source_product_id = sp.id
          AND (stores.id IS NULL OR store_prices.store_id = stores.id)
          AND store_prices.snapshot_date = (${LATEST_PORTAL_STAGING_SNAPSHOT_DATE_SQL})
        ORDER BY store_prices.snapshot_date DESC, store_prices.imported_at DESC
        LIMIT 1
      ) latest_price ON true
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
    quantityValue: parseNullableNumber(row.quantity_value),
    quantityUnit: row.quantity_unit,
    unitOfMeasure: row.unit_of_measure,
    packCount: row.pack_count,
    customerFacingCheaperEligible: row.customer_facing_cheaper_eligible,
  }));
}

export async function saveScanSession(response: ScanResponse): Promise<string> {
  const totals = calculateScanSessionTotals(response);
  const result = await queryDatabase<{ id: string }>(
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

  const products = Array.isArray(row.matched_products)
    ? (row.matched_products as ScanResponse["products"])
    : [];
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
