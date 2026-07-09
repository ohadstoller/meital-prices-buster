#!/usr/bin/env tsx
import { createRequire } from "node:module";

import { POST } from "../../src/app/api/scan/route";

const require = createRequire(import.meta.url);
const { Client } = require("pg") as {
  Client: new (config: PgClientConfig) => PgClient;
};

interface PgClientConfig {
  connectionString: string;
  ssl?: {
    ca?: string;
    rejectUnauthorized: boolean;
  };
}

interface PgClient {
  connect(): Promise<void>;
  end(): Promise<void>;
  query<Row = Record<string, unknown>>(
    text: string,
    values?: unknown[],
  ): Promise<{ rows: Row[] }>;
}

interface PointerScanSampleRow {
  item_code: string;
  pointer_term: string;
  product_name: string;
}

interface ScanSmokeProduct {
  barcode?: string | null;
  insight?: unknown;
  name?: string;
}

interface ScanSmokeResponseBody {
  products?: ScanSmokeProduct[];
  sessionId?: string;
  debugTrace?: {
    summary?: {
      barcodeMatches?: number;
      unmatchedRows?: number;
    };
  };
  unmatchedProducts?: unknown[];
}

async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("Set DATABASE_URL before running the scan pointer smoke.");
  }

  const client = new Client({
    connectionString: databaseUrl,
    ssl: pgSslConfig(),
  });
  await client.connect();
  try {
    const sampleRows = await client.query<PointerScanSampleRow>(`
      SELECT DISTINCT ON (insights.metadata->'seedNames'->>0)
        insights.metadata->'seedNames'->>0 AS pointer_term,
        source_products.source_item_name AS product_name,
        source_products.source_item_code AS item_code
      FROM insights
      JOIN effective_store_prices
        ON effective_store_prices.canonical_product_id = insights.canonical_product_id
      JOIN source_products
        ON source_products.id = effective_store_prices.source_product_id
      WHERE insights.active = true
        AND insights.source_key LIKE 'generated:v1:exact_product:%'
        AND insights.source_key LIKE '%pointer_approved_copy_v1'
        AND source_products.source_item_code IS NOT NULL
        AND source_products.barcode_kind IN ('global_ean13', 'global_upca')
        AND source_products.source_item_code ~ '^[0-9]{12,14}$'
      ORDER BY
        insights.metadata->'seedNames'->>0,
        insights.source_key,
        source_products.source_item_code
    `);

    const lines = sampleRows.rows.map((row, index) => ({
      id: `pointer_scan_${index + 1}`,
      itemCode: row.item_code,
      lineTotal: 999,
      priceComparisonBasis: "line_total",
      quantity: 1,
      rawName: row.product_name,
      unitPrice: 999,
    }));
    const scanRequestBody = {
      debug: true,
      lines,
      store: {
        chain: "manual-demo",
        city: "Ramat Gan",
        name: "Pointer smoke",
      },
    };
    const liveScanUrl = resolveLiveScanUrl();
    const { body, status } = liveScanUrl
      ? await postLiveScan(liveScanUrl, scanRequestBody)
      : await postInProcessScan(scanRequestBody);
    const products = body.products ?? [];
    const productsWithInsights = products.filter((product) => product.insight);
    const productsByBarcode = new Map(
      products.map((product) => [product.barcode ?? null, product]),
    );
    const pointerResults = sampleRows.rows.map((row) => {
      const product = productsByBarcode.get(row.item_code);
      return {
        itemCode: row.item_code,
        matched: Boolean(product),
        pointerTerm: row.pointer_term,
        productName: row.product_name,
        hasInsight: Boolean(product?.insight),
      };
    });

    const passed =
      status === 200 &&
      products.length === lines.length &&
      productsWithInsights.length === lines.length;

    process.stdout.write(
      `${JSON.stringify(
        {
          artifactKind: "scan_pointer_insight_smoke",
          databaseUrlRedacted: redactDatabaseUrl(databaseUrl),
          scanMode: liveScanUrl ? "live_http" : "in_process",
          scanUrl: liveScanUrl ?? null,
          httpStatus: status,
          inputLines: lines.length,
          matchedProducts: products.length,
          productsWithInsights: productsWithInsights.length,
          sampledPointers: sampleRows.rows.length,
          sessionId: body.sessionId ?? null,
          debugSummary: body.debugTrace?.summary ?? null,
          missingInsightPointers: pointerResults
            .filter((row) => row.matched && !row.hasInsight)
            .map((row) => row.pointerTerm),
          unmatchedPointers: pointerResults
            .filter((row) => !row.matched)
            .map((row) => row.pointerTerm),
          pointerResults,
          unmatchedProducts: body.unmatchedProducts ?? [],
          passed,
        },
        null,
        2,
      )}\n`,
    );
    if (!passed) process.exitCode = 1;
  } finally {
    await client.end();
  }
}

async function postInProcessScan(body: unknown) {
  const request = new Request("http://localhost/api/scan", {
    body: JSON.stringify(body),
    headers: { "content-type": "application/json" },
    method: "POST",
  });
  const response = await POST(request);
  return {
    body: (await response.json()) as ScanSmokeResponseBody,
    status: response.status,
  };
}

async function postLiveScan(scanUrl: string, body: unknown) {
  const response = await fetch(scanUrl, {
    body: JSON.stringify(body),
    headers: { "content-type": "application/json" },
    method: "POST",
  });
  return {
    body: (await response.json()) as ScanSmokeResponseBody,
    status: response.status,
  };
}

function resolveLiveScanUrl() {
  const raw = process.env.SCAN_POINTER_SMOKE_API_URL?.trim();
  if (!raw) return null;

  const url = new URL(raw);
  if (!url.pathname || url.pathname === "/") {
    url.pathname = "/api/scan";
  }
  return url.toString();
}

main()
  .then(() => process.exit(process.exitCode ?? 0))
  .catch((error: unknown) => {
    process.stderr.write(
      error instanceof Error
        ? `${process.env.DEBUG_STACK ? (error.stack ?? error.message) : error.message}\n`
        : `${error}\n`,
    );
    process.exit(1);
  });

function pgSslConfig() {
  const sslMode = process.env.PGSSLMODE;
  const insecure = process.env.DATABASE_SSL_INSECURE === "true";
  const sslRequested =
    insecure ||
    process.env.DATABASE_SSL === "true" ||
    sslMode === "require" ||
    sslMode === "verify-ca" ||
    sslMode === "verify-full";

  if (!sslRequested) return undefined;

  const ca = process.env.DATABASE_SSL_CA?.replace(/\\n/gu, "\n");
  return {
    ...(ca ? { ca } : {}),
    rejectUnauthorized: !insecure,
  };
}

function redactDatabaseUrl(value: string): string {
  try {
    const parsed = new URL(value);
    if (parsed.username) parsed.username = "redacted";
    if (parsed.password) parsed.password = "redacted";
    return parsed.toString();
  } catch {
    return "redacted";
  }
}
