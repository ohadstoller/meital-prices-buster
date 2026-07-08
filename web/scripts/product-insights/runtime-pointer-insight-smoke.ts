#!/usr/bin/env tsx
import { createRequire } from "node:module";

import {
  matchInsightForProduct,
  type RuntimeInsightRow,
} from "../../src/lib/product-insights/insight-matcher";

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

interface PointerInsightDbRow {
  active: boolean;
  canonical_product_id: string;
  category: string;
  insight_text: string;
  match_scope: "exact_only" | "exact_or_broad" | null;
  normalized_product_name: string;
  pointer_term: string;
  product_barcode: string | null;
  product_name: string;
  reason_category: string | null;
  source_key: string;
}

async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("Set DATABASE_URL before running the pointer runtime smoke.");
  }

  const client = new Client({
    connectionString: databaseUrl,
    ssl: pgSslConfig(),
  });
  await client.connect();
  try {
    const result = await client.query<PointerInsightDbRow>(`
      SELECT DISTINCT ON (metadata->'seedNames'->>0)
        metadata->'seedNames'->>0 AS pointer_term,
        source_key,
        canonical_product_id::text AS canonical_product_id,
        product_barcode,
        product_name,
        normalized_product_name,
        category,
        insight_text,
        reason_category,
        active,
        match_scope
      FROM insights
      WHERE active = true
        AND source_key LIKE 'generated:v1:exact_product:%'
        AND source_key LIKE '%pointer_approved_copy_v1'
      ORDER BY metadata->'seedNames'->>0, source_key
    `);

    const failures: Array<{
      pointerTerm: string;
      sourceKey: string;
      reason: string;
    }> = [];

    for (const row of result.rows) {
      const insight: RuntimeInsightRow = {
        active: row.active,
        canonicalProductId: row.canonical_product_id,
        category: row.category,
        id: row.source_key,
        insightText: row.insight_text,
        matchScope: row.match_scope,
        normalizedProductName: row.normalized_product_name,
        productBarcode: row.product_barcode,
        productName: row.product_name,
        reasonCategory: row.reason_category,
      };
      const match = matchInsightForProduct(
        {
          barcode: null,
          canonicalProductId: row.canonical_product_id,
          normalizedProductName: row.normalized_product_name,
          productName: row.product_name,
        },
        [insight],
      );

      if (!match || match.method !== "canonical") {
        failures.push({
          pointerTerm: row.pointer_term,
          reason: match?.method ?? "no_match",
          sourceKey: row.source_key,
        });
      }
    }

    const passed = failures.length === 0;
    process.stdout.write(
      `${JSON.stringify(
        {
          artifactKind: "runtime_pointer_insight_smoke",
          databaseUrlRedacted: redactDatabaseUrl(databaseUrl),
          failed: failures.length,
          failures,
          passed,
          sampledPointers: result.rows.length,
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
