import pg from "pg";

const { Client } = pg;

const REASON = "tax_free_eilat";
const REVIEWED_BY = "meital_store_policy_review_2026_06_29";
const SAMPLE_LIMIT = 25;

const REVIEWED_TARGETS = [
  {
    chainCode: "7290055700007",
    chainKey: "carrefour",
    externalStoreId: "030",
    evidence: {
      cityCode: "2600",
      source: "carrefour_stores_xml_and_branch_picker",
      storeName: "קרפור מרקט אילת",
    },
  },
  {
    chainCode: "7290055700007",
    chainKey: "carrefour",
    externalStoreId: "1252",
    evidence: {
      cityCode: "2600",
      source: "carrefour_stores_xml_and_branch_picker",
      storeName: "קרפור מעלה אילת (1252)",
    },
  },
  {
    chainCode: "7290055700007",
    chainKey: "carrefour",
    externalStoreId: "2150",
    evidence: {
      cityCode: "2600",
      source: "carrefour_stores_xml_and_branch_picker",
      storeName: "קרפור מרקט אילת (2150)",
    },
  },
  {
    chainCode: "7290027600007",
    chainKey: "shufersal",
    externalStoreId: "118",
    evidence: {
      branchLabel: "דיל אילת הסתת",
      source: "shufersal_pricefull_listing",
    },
  },
  {
    chainCode: "7290027600007",
    chainKey: "shufersal",
    externalStoreId: "208",
    evidence: {
      branchLabel: "דיל אילת נחל אורה",
      source: "shufersal_pricefull_listing",
    },
  },
  {
    chainCode: "7290027600007",
    chainKey: "shufersal",
    externalStoreId: "236",
    evidence: {
      branchLabel: "אקספרס אילת שחמון",
      source: "shufersal_pricefull_listing",
    },
  },
  {
    chainCode: "7290027600007",
    chainKey: "shufersal",
    externalStoreId: "266",
    evidence: {
      branchLabel: "שלי רזין אילת",
      source: "shufersal_pricefull_listing",
    },
  },
  {
    chainCode: "7290027600007",
    chainKey: "shufersal",
    externalStoreId: "437",
    evidence: {
      branchLabel: "BE אייס מול אילת",
      source: "shufersal_pricefull_listing",
    },
  },
  {
    chainCode: "7290027600007",
    chainKey: "shufersal",
    externalStoreId: "620",
    evidence: {
      branchLabel: "BE מלכת שבא אילת",
      source: "shufersal_pricefull_listing",
    },
  },
  {
    chainCode: "7290027600007",
    chainKey: "shufersal",
    externalStoreId: "748",
    evidence: {
      branchLabel: "BE שבעת הכוכבים אילת",
      source: "shufersal_pricefull_listing",
    },
  },
  {
    chainCode: "7290661400001",
    chainKey: "mahsani_hashuk",
    externalStoreId: "098",
    evidence: {
      address: "הספן 1",
      city: "אילת",
      source: "kaggle_store_file_mahsani_ashuk_new_source",
      storeName: "98 אילת",
    },
  },
  {
    chainCode: "7290661400001",
    chainKey: "mahsani_hashuk",
    externalStoreId: "274",
    evidence: {
      address: "ברקת 13",
      city: "אילת",
      source: "kaggle_store_file_mahsani_ashuk_new_source",
      storeName: "274 ברקת אילת מחסני השוק",
    },
  },
];

const REJECTED_CANDIDATES = [
  {
    chainCode: "7290055700007",
    chainKey: "carrefour",
    externalStoreId: "329",
    rejectionReason: "street_or_address_mentions_eilat_not_eilat_city_store",
    evidence: {
      address: "אילת 36",
      cityCode: "6600",
      storeName: "קרפור סיטי נאות רחל",
    },
  },
  {
    chainCode: "7290027600007",
    chainKey: "shufersal",
    externalStoreId: "313",
    rejectionReason: "street_or_address_mentions_eilat_not_eilat_city_store",
    evidence: {
      address: "אח\"י אילת",
      branchLabel: "שלי קרית חיים-אח\"י אילת",
      city: "קרית חיים",
    },
  },
  {
    chainCode: "7290661400001",
    chainKey: "mahsani_hashuk",
    externalStoreId: "096",
    rejectionReason: "ambiguous_online_eilat_label_blank_city_review_only",
    evidence: {
      address: "",
      city: "",
      source: "kaggle_store_file_mahsani_ashuk_new_source",
      storeName: "96 אינטרנט אילת",
    },
  },
];

function parseArgs(argv) {
  const options = {
    apply: false,
    reviewedTargetsOnly: false,
    reportDetail: "summary",
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--apply") {
      options.apply = true;
      continue;
    }
    if (arg === "--reviewed-targets-only") {
      options.reviewedTargetsOnly = true;
      continue;
    }
    if (arg === "--report-detail") {
      options.reportDetail = argv[index + 1] ?? "";
      index += 1;
      continue;
    }
    if (arg === "--help" || arg === "-h") {
      options.help = true;
      continue;
    }
    throw new Error(`Unknown argument: ${arg}`);
  }

  if (!["summary", "full"].includes(options.reportDetail)) {
    throw new Error("--report-detail must be summary or full.");
  }

  return options;
}

function databaseUrl() {
  const url = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL;
  if (!url) {
    throw new Error("Set TEST_DATABASE_URL or DATABASE_URL before running Eilat store comparison exclusions.");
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

  if (!sslRequested) return undefined;

  const ca = process.env.DATABASE_SSL_CA?.replace(/\\n/gu, "\n");
  return {
    ...(ca ? { ca } : {}),
    rejectUnauthorized: !insecure,
  };
}

function createClient() {
  return new Client({
    connectionString: databaseUrl(),
    ssl: pgSslConfig(),
  });
}

function reviewedTargetsReport() {
  return {
    artifactKind: "eilat_store_comparison_exclusion_reviewed_targets",
    artifactVersion: "1.0",
    reason: REASON,
    generatedAt: new Date().toISOString(),
    counts: {
      rejectedCandidates: REJECTED_CANDIDATES.length,
      reviewedTargets: REVIEWED_TARGETS.length,
    },
    reviewedTargets: REVIEWED_TARGETS,
    rejectedCandidates: REJECTED_CANDIDATES,
  };
}

async function assertSchemaReady(client) {
  const exists = await client.query(
    "SELECT to_regclass('public.store_comparison_exclusions') IS NOT NULL AS present",
  );
  if (exists.rows[0]?.present !== true) {
    throw new Error("Missing store_comparison_exclusions. Run database migrations before applying Eilat exclusions.");
  }
}

async function loadTargetRows(client) {
  const result = await client.query(
    `
      WITH targets AS (
        SELECT *
        FROM jsonb_to_recordset($1::jsonb) AS target(
          chain_code text,
          chain_key text,
          external_store_id text,
          evidence jsonb
        )
      )
      SELECT
        targets.chain_code,
        targets.chain_key,
        targets.external_store_id,
        targets.evidence,
        chains.id AS chain_id,
        chains.name AS chain_name,
        chains.hebrew_name AS chain_hebrew_name,
        stores.id AS store_id,
        stores.name AS store_name,
        stores.city AS store_city,
        stores.address AS store_address,
        stores.raw AS store_raw,
        COUNT(store_prices.id)::integer AS store_prices,
        COUNT(effective_store_prices.id)::integer AS effective_store_prices,
        COUNT(DISTINCT store_prices.source_product_id)::integer AS source_products
      FROM targets
      LEFT JOIN chains ON chains.chain_code = targets.chain_code
      LEFT JOIN stores
        ON stores.chain_id = chains.id
       AND stores.external_store_id = targets.external_store_id
      LEFT JOIN store_prices ON store_prices.store_id = stores.id
      LEFT JOIN effective_store_prices
        ON effective_store_prices.store_price_id = store_prices.id
      GROUP BY
        targets.chain_code,
        targets.chain_key,
        targets.external_store_id,
        targets.evidence,
        chains.id,
        chains.name,
        chains.hebrew_name,
        stores.id,
        stores.name,
        stores.city,
        stores.address,
        stores.raw
      ORDER BY targets.chain_key ASC, targets.external_store_id ASC
    `,
    [JSON.stringify(REVIEWED_TARGETS.map(dbTargetRow))],
  );

  return result.rows.map((row) => ({
    chainCode: row.chain_code,
    chainHebrewName: row.chain_hebrew_name,
    chainKey: row.chain_key,
    chainName: row.chain_name,
    evidence: row.evidence,
    externalStoreId: row.external_store_id,
    effectiveStorePrices: row.effective_store_prices,
    sourceProducts: row.source_products,
    status: row.store_id ? "ready" : "missing_store",
    storeAddress: row.store_address,
    storeCity: row.store_city,
    storeId: row.store_id === null || row.store_id === undefined ? null : Number(row.store_id),
    storeName: row.store_name,
    storePrices: row.store_prices,
    storeRaw: row.store_raw,
  }));
}

async function applyExclusions(client, rows) {
  const missing = rows.filter((row) => row.status !== "ready");
  if (missing.length > 0) {
    throw new Error(
      `Refusing to apply Eilat exclusions with missing stores: ${missing
        .map((row) => `${row.chainKey}:${row.externalStoreId}`)
        .join(", ")}`,
    );
  }

  await client.query("BEGIN");
  try {
    for (const row of rows) {
      await client.query(
        `
          INSERT INTO store_comparison_exclusions
            (store_id, reason, active, evidence, reviewed_by, reviewed_at)
          VALUES ($1, $2, true, $3::jsonb, $4, now())
          ON CONFLICT (store_id, reason) DO UPDATE SET
            active = true,
            evidence = EXCLUDED.evidence,
            reviewed_by = EXCLUDED.reviewed_by,
            reviewed_at = EXCLUDED.reviewed_at,
            updated_at = now()
        `,
        [
          row.storeId,
          REASON,
          JSON.stringify({
            ...row.evidence,
            chainCode: row.chainCode,
            chainKey: row.chainKey,
            externalStoreId: row.externalStoreId,
            storeAddress: row.storeAddress,
            storeCity: row.storeCity,
            storeName: row.storeName,
          }),
          REVIEWED_BY,
        ],
      );
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  }
}

function dbTargetRow(target) {
  return {
    chain_code: target.chainCode,
    chain_key: target.chainKey,
    evidence: target.evidence,
    external_store_id: target.externalStoreId,
  };
}

function reportForRows({ mode, rows, reportDetail }) {
  const missing = rows.filter((row) => row.status !== "ready");
  const ready = rows.filter((row) => row.status === "ready");
  const totals = rows.reduce(
    (acc, row) => ({
      effectiveStorePrices: acc.effectiveStorePrices + row.effectiveStorePrices,
      sourceProducts: acc.sourceProducts + row.sourceProducts,
      storePrices: acc.storePrices + row.storePrices,
    }),
    { effectiveStorePrices: 0, sourceProducts: 0, storePrices: 0 },
  );

  return {
    artifactKind: "eilat_store_comparison_exclusion_report",
    artifactVersion: "1.0",
    generatedAt: new Date().toISOString(),
    mode,
    reason: REASON,
    status:
      missing.length > 0
        ? "blocked_missing_reviewed_stores"
        : mode === "apply"
          ? "applied"
          : "dry_run_ready",
    counts: {
      rejectedCandidates: REJECTED_CANDIDATES.length,
      reviewedTargets: REVIEWED_TARGETS.length,
      readyTargets: ready.length,
      missingTargets: missing.length,
      ...totals,
    },
    capabilityFlags: {
      customerFacingComparisonExclusionsWritten: mode === "apply" && missing.length === 0,
      rawStorePricesDeleted: false,
      reviewedTargetsOnly: true,
    },
    reviewedTargets: reportDetail === "full" ? rows : rows.slice(0, SAMPLE_LIMIT),
    rejectedCandidates: REJECTED_CANDIDATES,
  };
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    process.stdout.write(`Usage: node scripts/db/apply-eilat-store-comparison-exclusions.mjs [options]

Options:
  --reviewed-targets-only       Print the reviewed Carrefour/Shufersal/Mahsanei Hashuk target list without DB access
  --apply                       Upsert active store_comparison_exclusions rows
  --report-detail summary|full  Include all reviewed DB rows in reports (default: summary)
`);
    return;
  }

  if (options.reviewedTargetsOnly) {
    process.stdout.write(`${JSON.stringify(reviewedTargetsReport(), null, 2)}\n`);
    return;
  }

  const client = createClient();
  await client.connect();
  try {
    await assertSchemaReady(client);
    const rows = await loadTargetRows(client);
    if (options.apply) {
      await applyExclusions(client, rows);
    }
    process.stdout.write(
      `${JSON.stringify(
        reportForRows({
          mode: options.apply ? "apply" : "dry-run",
          reportDetail: options.reportDetail,
          rows,
        }),
        null,
        2,
      )}\n`,
    );
  } finally {
    await client.end();
  }
}

try {
  await main();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
