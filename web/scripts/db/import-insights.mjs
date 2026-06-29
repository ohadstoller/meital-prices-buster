import { readFile } from "node:fs/promises";
import pg from "pg";

const { Client } = pg;

const SPREADSHEET_ID = "1yhM3kNsH3lff49xxgHwI9SoDwLhyMTv32aBhNkOF0Gs";
const SPREADSHEET_TITLE = "דגם למיטל";
const SHEET_NAME = "Sheet1";
const SHEET_RANGE = "A:L";
const DEFAULT_SOURCE_URL =
  `https://docs.google.com/spreadsheets/d/${SPREADSHEET_ID}/export?format=csv&gid=0`;
const REQUIRED_HEADERS = [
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

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const csvText = await loadSourceCsv(options);
  const report = buildImportReport(csvText, options);

  if (options.write) {
    assertSafeWriteReport(report, options);
    const client = createClient(options);
    await client.connect();
    try {
      await client.query("BEGIN");
      const resolvedCanonicalCount = await resolveCanonicalProductIdsForBarcodeRows(
        client,
        report.acceptedRows,
      );
      await upsertInsights(client, report.acceptedRows);
      const deactivatedStaleRows = await deactivateMissingSourceRows(
        client,
        report.acceptedRows,
      );
      await client.query("COMMIT");
      report.mode = "write";
      report.counts.writtenRows = report.acceptedRows.length;
      report.counts.exactCanonicalResolvedRows = resolvedCanonicalCount;
      report.counts.deactivatedStaleRows = deactivatedStaleRows;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      await client.end();
    }
  }

  if (options.verifyOnly) {
    const client = createClient(options);
    await client.connect();
    try {
      const resolvedCanonicalCount = await resolveCanonicalProductIdsForBarcodeRows(
        client,
        report.acceptedRows,
      );
      const persisted = await client.query(`
        SELECT
          source_key,
          canonical_product_id::text AS canonical_product_id,
          product_barcode,
          product_name,
          normalized_product_name,
          category,
          insight_text,
          reason_category,
          active,
          match_scope,
          metadata
        FROM insights
        WHERE source_key LIKE 'sheet1:%'
        ORDER BY source_key ASC
      `);
      const persistedRows = persisted.rows.filter((row) => typeof row.source_key === "string");
      const activeRows = persistedRows.filter((row) => row.active === true);
      const activeSourceKeys = activeRows.map((row) => row.source_key);
      const expectedSourceKeys = report.acceptedRows.map((row) => row.source_key);
      const activeSourceKeySet = new Set(activeSourceKeys);
      const expectedSourceKeySet = new Set(expectedSourceKeys);
      const persistedRowsBySourceKey = new Map(
        persistedRows.map((row) => [row.source_key, row]),
      );
      const missingActiveSourceKeys = expectedSourceKeys.filter(
        (sourceKey) => !activeSourceKeySet.has(sourceKey),
      );
      const staleActiveSourceKeys = activeSourceKeys.filter(
        (sourceKey) => !expectedSourceKeySet.has(sourceKey),
      );
      const mismatchedRows = comparePersistedRows(
        report.acceptedRows,
        persistedRowsBySourceKey,
      );
      report.mode = "verify-only";
      report.counts.exactCanonicalResolvedRows = resolvedCanonicalCount;
      report.persisted = {
        imported_count: activeRows.length,
        exact_barcode_count: activeRows.filter((row) => row.product_barcode).length,
        broad_only_count: activeRows.filter((row) => !row.product_barcode).length,
        missing_active_source_key_count: missingActiveSourceKeys.length,
        stale_active_source_key_count: staleActiveSourceKeys.length,
        mismatched_row_count: mismatchedRows.length,
        missingActiveSourceKeys,
        staleActiveSourceKeys,
        mismatchedRows,
      };
    } finally {
      await client.end();
    }
  }

  process.stdout.write(`${JSON.stringify(outputReport(report, options), null, 2)}\n`);
}

function parseArgs(args) {
  const options = {
    format: "json",
    reportDetail: "summary",
    allowEmptyDeactivate: false,
    databaseUrl: null,
    sourceCsv: null,
    sourceUrl: DEFAULT_SOURCE_URL,
    verifyOnly: false,
    write: false,
  };

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--source-csv") {
      options.sourceCsv = requireValue(args, index, arg);
      index += 1;
    } else if (arg === "--source-url") {
      options.sourceUrl = requireValue(args, index, arg);
      index += 1;
    } else if (arg === "--report-detail") {
      options.reportDetail = requireValue(args, index, arg);
      index += 1;
    } else if (arg === "--format") {
      options.format = requireValue(args, index, arg);
      index += 1;
    } else if (arg === "--database-url") {
      options.databaseUrl = requireValue(args, index, arg);
      index += 1;
    } else if (arg === "--write") {
      options.write = true;
    } else if (arg === "--verify-only") {
      options.verifyOnly = true;
    } else if (arg === "--allow-empty-deactivate") {
      options.allowEmptyDeactivate = true;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  if (options.format !== "json") {
    throw new Error("Only --format json is supported.");
  }
  if (options.reportDetail !== "summary" && options.reportDetail !== "full") {
    throw new Error("--report-detail must be summary or full.");
  }
  if (options.write && options.verifyOnly) {
    throw new Error("Use either --write or --verify-only, not both.");
  }
  if (options.allowEmptyDeactivate && !options.write) {
    throw new Error("--allow-empty-deactivate is only valid with --write.");
  }

  return options;
}

function requireValue(args, index, flag) {
  const value = args[index + 1];
  if (!value || value.startsWith("--")) {
    throw new Error(`${flag} requires a value.`);
  }
  return value;
}

async function loadSourceCsv(options) {
  if (options.sourceCsv) {
    return readFile(options.sourceCsv, "utf8");
  }

  const response = await fetch(options.sourceUrl);
  if (!response.ok) {
    throw new Error(`Failed to fetch insights sheet CSV: ${response.status} ${response.statusText}`);
  }
  return response.text();
}

function buildImportReport(csvText, options) {
  const rows = parseCsv(csvText).filter((row) => row.some((cell) => cell.trim()));
  const [headers, ...dataRows] = rows;
  verifyHeaders(headers ?? []);

  const acceptedRows = [];
  const blockedRows = [];
  const seenSourceKeys = new Set();
  let sourceRows = 0;

  for (let rowIndex = 0; rowIndex < dataRows.length; rowIndex += 1) {
    const row = padRow(dataRows[rowIndex], REQUIRED_HEADERS.length);
    const rowNumber = rowIndex + 2;
    const productName = cleanCell(row[0]);
    const insightText = cleanCell(row[1]);
    if (!productName || !insightText) continue;
    sourceRows += 1;

    const productBarcode = normalizeBarcode(row[3]);
    const normalizedProductName = normalizeProductName(productName);
    const sourceKey = sourceKeyForInsightRow(productBarcode, normalizedProductName);

    if (seenSourceKeys.has(sourceKey)) {
      blockedRows.push({
        rowNumber,
        product_name: productName,
        normalized_product_name: normalizedProductName,
        source_key: sourceKey,
        reason: productBarcode ? "duplicate_source_key" : "duplicate_broad_match_key",
      });
      continue;
    }
    seenSourceKeys.add(sourceKey);

    acceptedRows.push({
      source_key: sourceKey,
      canonical_product_id: null,
      product_barcode: productBarcode,
      product_name: productName,
      normalized_product_name: normalizedProductName,
      category: "למה זה יקר",
      insight_text: insightText,
      reason_category: "government_or_regulation",
      active: true,
      match_scope: "exact_or_broad",
      metadata: {
        spreadsheetId: SPREADSHEET_ID,
        sheetName: SHEET_NAME,
        range: SHEET_RANGE,
        rowNumber,
        cheapestNote: cleanCell(row[2]) || null,
        matchStatus: cleanCell(row[4]) || null,
        sourceProductFound: cleanCell(row[5]) || null,
        barcodeDbStatus: cleanCell(row[6]) || null,
        dbChains: cleanCell(row[7]) || null,
        dbProductName: cleanCell(row[8]) || null,
        minEffectivePrice: cleanCell(row[9]) || null,
        latestSnapshot: cleanCell(row[10]) || null,
        verificationNote: cleanCell(row[11]) || null,
      },
    });
  }

  const counts = {
    sourceRows,
    acceptedRows: acceptedRows.length,
    importedRows: acceptedRows.length,
    exactBarcodeRows: acceptedRows.filter((row) => row.product_barcode).length,
    broadMatchOnlyRows: acceptedRows.filter((row) => !row.product_barcode).length,
    blockedAmbiguousRows: blockedRows.length,
  };

  return {
    artifactKind: "insight_import_report",
    mode: options.write ? "write" : options.verifyOnly ? "verify-only" : "dry-run",
    source: {
      spreadsheetId: SPREADSHEET_ID,
      spreadsheetTitle: SPREADSHEET_TITLE,
      sheetName: SHEET_NAME,
      range: SHEET_RANGE,
      sourceUrl: options.sourceCsv ? null : options.sourceUrl,
    },
    counts,
    capabilityFlags: {
      customerFacingPriceClaimsWritten: false,
      fuzzyPriceMatchingEnabled: false,
      storePricesWritten: false,
    },
    acceptedRows,
    blockedRows,
  };
}

function outputReport(report, options) {
  if (options.reportDetail === "full") return report;
  return {
    ...report,
    acceptedRows: [],
    blockedRows: [],
  };
}

function verifyHeaders(headers) {
  const normalizedHeaders = padRow(headers, REQUIRED_HEADERS.length).map(cleanCell);
  const mismatch = REQUIRED_HEADERS.findIndex(
    (header, index) => normalizedHeaders[index] !== header,
  );
  if (mismatch !== -1) {
    throw new Error(
      `Unexpected Sheet1 A:L header at column ${mismatch + 1}: expected ${REQUIRED_HEADERS[mismatch]}, got ${normalizedHeaders[mismatch] || "(blank)"}`,
    );
  }
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let inQuotes = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    const next = text[index + 1];

    if (inQuotes) {
      if (char === '"' && next === '"') {
        cell += '"';
        index += 1;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        cell += char;
      }
      continue;
    }

    if (char === '"') {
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

function padRow(row, length) {
  return Array.from({ length }, (_, index) => row[index] ?? "");
}

function cleanCell(value) {
  return String(value ?? "").trim().replace(/\s+/gu, " ");
}

function normalizeProductName(value) {
  return cleanCell(value)
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[״״"]/gu, "")
    .replace(/[׳']/gu, "")
    .replace(/[^\p{Letter}\p{Number}%]+/gu, " ")
    .trim()
    .replace(/\s+/gu, " ");
}

function normalizeBarcode(value) {
  const digits = String(value ?? "").replace(/\D/gu, "");
  return digits.length >= 8 && digits.length <= 14 ? digits : null;
}

function slug(value) {
  return normalizeProductName(value).replace(/\s+/gu, "-");
}

function sourceKeyForInsightRow(productBarcode, normalizedProductName) {
  if (productBarcode) return `sheet1:barcode:${productBarcode}`;
  return `sheet1:broad:${slug(normalizedProductName)}`;
}

async function upsertInsights(client, rows) {
  for (const row of rows) {
    await client.query(
      `
        INSERT INTO insights
          (
            source_key,
            canonical_product_id,
            product_barcode,
            product_name,
            normalized_product_name,
            category,
            insight_text,
            reason_category,
            active,
            match_scope,
            metadata,
            updated_at
          )
        VALUES
          ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb, now())
        ON CONFLICT (source_key) WHERE source_key IS NOT NULL
        DO UPDATE SET
          canonical_product_id = EXCLUDED.canonical_product_id,
          product_barcode = EXCLUDED.product_barcode,
          product_name = EXCLUDED.product_name,
          normalized_product_name = EXCLUDED.normalized_product_name,
          category = EXCLUDED.category,
          insight_text = EXCLUDED.insight_text,
          reason_category = EXCLUDED.reason_category,
          active = EXCLUDED.active,
          match_scope = EXCLUDED.match_scope,
          metadata = EXCLUDED.metadata,
          updated_at = now()
      `,
      [
        row.source_key,
        row.canonical_product_id,
        row.product_barcode,
        row.product_name,
        row.normalized_product_name,
        row.category,
        row.insight_text,
        row.reason_category,
        row.active,
        row.match_scope,
        JSON.stringify(row.metadata),
      ],
    );
  }
}

async function deactivateMissingSourceRows(client, rows) {
  const sourceKeys = rows.map((row) => row.source_key);
  const result = await client.query(
    `
      UPDATE insights
      SET
        active = false,
        metadata = metadata || jsonb_build_object(
          'deactivatedBy', 'import-insights',
          'deactivatedReason', 'missing_from_sheet',
          'deactivatedAt', now()::text
        ),
        updated_at = now()
      WHERE source_key LIKE 'sheet1:%'
        AND active = true
        AND NOT (source_key = ANY($1::text[]))
    `,
    [sourceKeys],
  );
  return result.rowCount ?? 0;
}

async function resolveCanonicalProductIdsForBarcodeRows(client, rows) {
  const barcodeRows = rows.filter((row) => row.product_barcode);
  if (barcodeRows.length === 0) return 0;

  const inputRows = barcodeRows.flatMap((row) =>
    globalBarcodeVariants(row.product_barcode).map((variant) => ({
      source_barcode: row.product_barcode,
      variant,
    })),
  );
  const result = await client.query(
    `
      WITH input AS (
        SELECT source_barcode, variant
        FROM jsonb_to_recordset($1::jsonb)
          AS input(source_barcode text, variant text)
      ),
      canonical_hits AS (
        SELECT
          input.source_barcode,
          store_prices.canonical_product_id::text AS canonical_product_id
        FROM input
        JOIN source_products
          ON source_products.source_item_code = input.variant
        JOIN store_prices
          ON store_prices.source_product_id = source_products.id
         AND store_prices.canonical_product_id IS NOT NULL
        WHERE source_products.barcode_kind IN ('global_ean13', 'global_upca')
          AND source_products.source_item_code ~ '^[0-9]{8,14}$'
      )
      SELECT
        source_barcode,
        array_agg(DISTINCT canonical_product_id ORDER BY canonical_product_id)
          AS canonical_product_ids
      FROM canonical_hits
      GROUP BY source_barcode
    `,
    [JSON.stringify(inputRows)],
  );
  const canonicalIdsByBarcode = new Map(
    result.rows.map((row) => [
      row.source_barcode,
      Array.isArray(row.canonical_product_ids) ? row.canonical_product_ids : [],
    ]),
  );
  let resolvedCount = 0;

  for (const row of barcodeRows) {
    const canonicalIds = canonicalIdsByBarcode.get(row.product_barcode) ?? [];
    if (canonicalIds.length !== 1) continue;
    row.canonical_product_id = canonicalIds[0];
    resolvedCount += 1;
  }

  return resolvedCount;
}

function globalBarcodeVariants(value) {
  const barcode = normalizeBarcode(value);
  if (!barcode) return [];
  const variants = new Set([barcode]);
  if (barcode.length === 12) variants.add(`0${barcode}`);
  if (barcode.length === 13 && barcode.startsWith("0")) {
    variants.add(barcode.slice(1));
  }
  return Array.from(variants);
}

function assertSafeWriteReport(report, options) {
  if (report.acceptedRows.length > 0 || options.allowEmptyDeactivate) return;
  throw new Error(
    "Refusing to deactivate Sheet1 insights from an empty import. Pass --allow-empty-deactivate only after intentionally verifying an empty source.",
  );
}

function comparePersistedRows(expectedRows, persistedRowsBySourceKey) {
  const mismatches = [];

  for (const expectedRow of expectedRows) {
    const persistedRow = persistedRowsBySourceKey.get(expectedRow.source_key);
    if (!persistedRow) {
      mismatches.push({
        source_key: expectedRow.source_key,
        fields: ["missing_row"],
      });
      continue;
    }

    const expected = persistedComparableRow(expectedRow);
    const persisted = persistedComparableRow(persistedRow);
    const fields = Object.keys(expected).filter(
      (field) => !sameComparableValue(expected[field], persisted[field]),
    );

    if (fields.length > 0) {
      mismatches.push({
        source_key: expectedRow.source_key,
        fields,
      });
    }
  }

  return mismatches;
}

function persistedComparableRow(row) {
  return {
    canonical_product_id: row.canonical_product_id ?? null,
    product_barcode: row.product_barcode ?? null,
    product_name: row.product_name ?? null,
    normalized_product_name: row.normalized_product_name ?? null,
    category: row.category,
    insight_text: row.insight_text,
    reason_category: row.reason_category ?? null,
    active: row.active === true,
    match_scope: row.match_scope,
    metadata: row.metadata ?? {},
  };
}

function sameComparableValue(left, right) {
  if (isJsonObject(left) || isJsonObject(right)) {
    return stableJson(left ?? {}) === stableJson(right ?? {});
  }
  return left === right;
}

function isJsonObject(value) {
  return Boolean(value) && typeof value === "object";
}

function stableJson(value) {
  if (Array.isArray(value)) {
    return `[${value.map(stableJson).join(",")}]`;
  }
  if (!isJsonObject(value)) {
    return JSON.stringify(value);
  }
  return `{${Object.keys(value)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${stableJson(value[key])}`)
    .join(",")}}`;
}

function databaseUrl(options) {
  const url = options.databaseUrl;
  if (!url) {
    throw new Error(
      "Pass --database-url explicitly before writing or verifying insights. Ambient DATABASE_URL is intentionally ignored.",
    );
  }
  assertLocalDatabaseUrl(url);
  return url;
}

function assertLocalDatabaseUrl(value) {
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error("--database-url must be a valid postgres connection string.");
  }

  if (parsed.protocol !== "postgres:" && parsed.protocol !== "postgresql:") {
    throw new Error("--database-url must use postgres:// or postgresql://.");
  }

  const localHosts = new Set(["", "localhost", "127.0.0.1", "::1", "[::1]"]);
  if (!localHosts.has(parsed.hostname)) {
    throw new Error(
      "Refusing to import insights into a non-local database. Use a local Postgres database for this importer.",
    );
  }

  const databaseName = decodeURIComponent(parsed.pathname.replace(/^\//u, ""));
  if (!databaseName) {
    throw new Error("--database-url must include a database name.");
  }
  if (/(?:prod|production|railway)/iu.test(databaseName)) {
    throw new Error("Refusing to import insights into a production-like database name.");
  }
  if (!/(^|_)(?:local|test)(?:_|$)/iu.test(databaseName)) {
    throw new Error(
      "Refusing to import insights unless the database name contains _local_ or _test_.",
    );
  }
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

function createClient(options) {
  return new Client({
    connectionString: databaseUrl(options),
    ssl: pgSslConfig(),
  });
}

main().catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
