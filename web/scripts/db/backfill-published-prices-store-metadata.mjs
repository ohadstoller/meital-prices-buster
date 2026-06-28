#!/usr/bin/env node

import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const { Client } = pg;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WEB_ROOT = path.resolve(__dirname, "../..");
const REPO_ROOT = path.resolve(WEB_ROOT, "..");

const CHAIN_CONFIGS = {
  osher_ad: {
    chainCode: "7290103152017",
    chainKey: "osher_ad",
    hebrewName: "אושר עד",
    importPolicy: "osher_ad_store_metadata_backfill_2026_06_27",
    name: "osher_ad",
  },
  rami_levy: {
    chainCode: "7290058140886",
    chainKey: "rami_levy",
    hebrewName: "רמי לוי",
    importPolicy: "rami_levy_store_metadata_backfill_2026_06_27",
    name: "rami_levy",
  },
  tiv_taam: {
    chainCode: "7290873255550",
    chainKey: "tiv_taam",
    hebrewName: "טיב טעם",
    importPolicy: "tiv_taam_store_metadata_backfill_2026_06_28",
    name: "tiv_taam",
  },
};

const ALLOWED_LOCAL_STORE_METADATA_DATABASES = new Set([
  "meital_combined_catalog_local_20260625",
  "meital_combined_osher_ad_local_20260627",
  "meital_combined_tiv_taam_local_20260628",
  "meital_osher_ad_catalog_local_20260627",
  "meital_prices_buster_test",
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
const SAMPLE_LIMIT = 25;

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const input = await loadInput(options);

  if (options.write || options.verifyOnly) {
    const client = createClient(options);
    await client.connect();
    try {
      if (options.verifyOnly) {
        const databaseResult = await verifyStores(client, input);
        process.stdout.write(
          `${JSON.stringify(buildReport({ databaseResult, input, mode: "verify-only", options }), null, 2)}\n`,
        );
        return;
      }

      await client.query("BEGIN");
      try {
        const databaseResult = await applyStoreBackfill(client, input);
        await client.query("COMMIT");
        process.stdout.write(
          `${JSON.stringify(buildReport({ databaseResult, input, mode: "write", options }), null, 2)}\n`,
        );
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      }
    } finally {
      await client.end();
    }
    return;
  }

  process.stdout.write(
    `${JSON.stringify(buildReport({ databaseResult: null, input, mode: "dry-run", options }), null, 2)}\n`,
  );
}

function parseArgs(args) {
  const options = {
    chainKey: null,
    databaseUrl: null,
    manifestPath: null,
    reportDetail: "summary",
    storesFilePath: null,
    verifyOnly: false,
    write: false,
  };

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--") continue;

    if (arg === "--chain") {
      const value = requireNextArg(args, index, arg);
      assert(CHAIN_CONFIGS[value], `Unsupported --chain value: ${value}`);
      options.chainKey = value;
      index += 1;
      continue;
    }

    if (arg === "--stores-file") {
      options.storesFilePath = path.resolve(requireNextArg(args, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--manifest") {
      options.manifestPath = path.resolve(requireNextArg(args, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--database-url") {
      options.databaseUrl = requireNextArg(args, index, arg);
      index += 1;
      continue;
    }

    if (arg === "--report-detail") {
      const value = requireNextArg(args, index, arg);
      assert(value === "summary" || value === "full", `Unsupported --report-detail value: ${value}`);
      options.reportDetail = value;
      index += 1;
      continue;
    }

    if (arg === "--write") {
      options.write = true;
      continue;
    }

    if (arg === "--verify-only") {
      options.verifyOnly = true;
      continue;
    }

    if (arg === "--help" || arg === "-h") {
      printHelp();
      process.exit(0);
    }

    throw new Error(`Unsupported argument: ${arg}`);
  }

  assert(options.chainKey, "Provide --chain.");
  assert(options.storesFilePath, "Provide --stores-file.");
  assert(options.manifestPath, "Provide --manifest.");
  assert(!(options.write && options.verifyOnly), "Use either --write or --verify-only, not both.");
  if ((options.write || options.verifyOnly) && !options.databaseUrl) {
    throw new Error(`${options.write ? "--write" : "--verify-only"} requires --database-url.`);
  }
  if (options.write || options.verifyOnly) {
    assertAllowedLocalStoreMetadataDatabase(options.databaseUrl);
  }

  return options;
}

function requireNextArg(args, index, flag) {
  const value = args[index + 1];
  if (!value || value.startsWith("--")) {
    throw new Error(`${flag} requires a value.`);
  }
  return value;
}

async function loadInput(options) {
  const chainConfig = CHAIN_CONFIGS[options.chainKey];
  const [storesBuffer, manifestFile] = await Promise.all([
    readFile(options.storesFilePath),
    loadJsonWithText(options.manifestPath),
  ]);
  const storesXml = decodePublishedPricesXmlBuffer(storesBuffer);
  const storesDocument = parsePublishedPricesStoresXml(storesXml, chainConfig);
  const manifest = manifestFile.value;

  assert(
    manifest?.chain?.chainCode === chainConfig.chainCode,
    `Manifest chain code mismatch: expected ${chainConfig.chainCode}, got ${manifest?.chain?.chainCode ?? "missing"}.`,
  );
  assert(
    manifest?.chain?.chainKey === chainConfig.chainKey,
    `Manifest chain key mismatch: expected ${chainConfig.chainKey}, got ${manifest?.chain?.chainKey ?? "missing"}.`,
  );

  const priceFullStoreEntries = priceFullStoreEntriesFromManifest(manifest);
  const storesWithManifestSubChains = inferMissingStoreSubChains(storesDocument.stores, priceFullStoreEntries);
  const storeIdStrategy = chooseStoreIdStrategy([
    ...storesWithManifestSubChains,
    ...priceFullStoreEntries,
  ]);
  const portalStores = buildPortalStoreRows(storesWithManifestSubChains, chainConfig, storeIdStrategy);
  const priceFullStores = buildPriceFullStoreRows(manifest, chainConfig, storeIdStrategy);
  const coverage = buildCoverage(portalStores, priceFullStores);

  return {
    chainConfig,
    coverage,
    inputRefs: {
      manifest_ref: path.relative(REPO_ROOT, options.manifestPath),
      manifest_sha256: sha256(manifestFile.text),
      stores_file_ref: path.relative(REPO_ROOT, options.storesFilePath),
      stores_file_sha256: sha256(storesBuffer),
    },
    manifest,
    portalStores,
    priceFullStores,
    storeIdStrategy,
    storesDocument,
  };
}

async function loadJsonWithText(filePath) {
  const text = await readFile(filePath, "utf8");
  return {
    text,
    value: JSON.parse(text),
  };
}

function decodePublishedPricesXmlBuffer(buffer) {
  const text =
    buffer[0] === 0xff && buffer[1] === 0xfe
      ? buffer.toString("utf16le")
      : looksLikeUtf16Le(buffer)
        ? buffer.toString("utf16le")
        : buffer.toString("utf8");
  return text.replace(/^\uFEFF/u, "");
}

function looksLikeUtf16Le(buffer) {
  const sampleLength = Math.min(buffer.length, 200);
  let zeroOddBytes = 0;
  for (let index = 1; index < sampleLength; index += 2) {
    if (buffer[index] === 0) zeroOddBytes += 1;
  }
  return zeroOddBytes > sampleLength / 6;
}

function parsePublishedPricesStoresXml(xmlText, chainConfig) {
  const xml = xmlText.replace(/^\uFEFF/u, "");
  const chainCode = tagValue(xml, "ChainID") ?? tagValue(xml, "ChainId");
  assert(
    chainCode === chainConfig.chainCode,
    `Published-prices Stores chain mismatch: expected ${chainConfig.chainCode}, got ${chainCode ?? "missing"}.`,
  );
  const stores = [];
  for (const match of xml.matchAll(/<Store\b[^>]*>([\s\S]*?)<\/Store>/giu)) {
    const block = match[1];
    const storeId = tagValue(block, "StoreID") ?? tagValue(block, "StoreId");
    if (!storeId) continue;
    const subChainId = tagValue(block, "SubChainID") ?? tagValue(block, "SubChainId");
    const storeName = tagValue(block, "StoreName");
    const address = tagValue(block, "Address");
    const cityCode = tagValue(block, "City");
    const storeType = tagValue(block, "StoreType");
    const bikoretNo = tagValue(block, "BikoretNo");
    const zipCode = tagValue(block, "ZIPCode") ?? tagValue(block, "ZipCode");
    stores.push({
      address,
      bikoretNo,
      cityCode,
      storeId,
      storeName,
      storeType,
      subChainId,
      zipCode,
    });
  }
  return {
    chainCode,
    chainName: tagValue(xml, "ChainName"),
    stores: stores.sort((left, right) => compareStoreEntries(left, right)),
  };
}

function chooseStoreIdStrategy(entries) {
  const subChainsByStoreId = new Map();
  for (const entry of entries) {
    const storeId = nullableString(entry.storeId);
    if (!storeId) continue;
    const subChains = subChainsByStoreId.get(storeId) ?? new Set();
    subChains.add(nullableString(entry.subChainId) ?? "");
    subChainsByStoreId.set(storeId, subChains);
  }
  return [...subChainsByStoreId.values()].some((subChains) => subChains.size > 1)
    ? "sub_chain_store_id"
    : "store_id";
}

function inferMissingStoreSubChains(stores, priceFullEntries) {
  const subChainsByStoreId = new Map();
  const allPriceFullSubChains = new Set();

  for (const entry of priceFullEntries) {
    const storeId = nullableString(entry.storeId);
    const subChainId = nullableString(entry.subChainId);
    if (!storeId || !subChainId) continue;

    const subChains = subChainsByStoreId.get(storeId) ?? new Set();
    subChains.add(subChainId);
    subChainsByStoreId.set(storeId, subChains);
    allPriceFullSubChains.add(subChainId);
  }

  const globalSubChainId = allPriceFullSubChains.size === 1 ? [...allPriceFullSubChains][0] : null;

  return stores.map((store) => {
    if (nullableString(store.subChainId)) return store;

    const storeSpecificSubChains = subChainsByStoreId.get(nullableString(store.storeId)) ?? new Set();
    const storeSpecificSubChainId = storeSpecificSubChains.size === 1 ? [...storeSpecificSubChains][0] : null;
    const inferredSubChainId = storeSpecificSubChainId ?? globalSubChainId;

    if (!inferredSubChainId) return store;

    return {
      ...store,
      rawSubChainId: nullableString(store.subChainId),
      subChainId: inferredSubChainId,
      subChainIdInferenceSource: storeSpecificSubChainId
        ? "pricefull_manifest_store_unique_sub_chain"
        : "pricefull_manifest_chain_unique_sub_chain",
      subChainIdInferredFromManifest: true,
    };
  });
}

function buildPortalStoreRows(stores, chainConfig, storeIdStrategy) {
  return stores.map((store) => {
    const externalStoreId = externalStoreIdFor(store, storeIdStrategy);
    const storeRef = `store_${chainConfig.chainKey}_${externalStoreId.replace(/[^A-Za-z0-9]+/gu, "_")}`;
    const rawSubChainId = rawStoreSubChainId(store);
    return {
      address: nullableString(store.address),
      city: null,
      externalStoreId,
      metadata_status: "official_metadata_available",
      name: nullableString(store.storeName),
      raw: {
        Address: nullableString(store.address),
        BikoretNo: nullableString(store.bikoretNo),
        City: nullableString(store.cityCode),
        StoreID: nullableString(store.storeId),
        StoreName: nullableString(store.storeName),
        StoreType: nullableString(store.storeType),
        SubChainID: rawSubChainId,
        ZIPCode: nullableString(store.zipCode),
        city_code: nullableString(store.cityCode),
        ...(store.subChainIdInferredFromManifest
          ? {
              SubChainIDInferredFromManifest: nullableString(store.subChainId),
              sub_chain_id_source: store.subChainIdInferenceSource,
            }
          : {}),
        import_policy: chainConfig.importPolicy,
        metadata_status: "official_metadata_available",
        source_kind: "published_prices_stores_xml",
        store_id_strategy: storeIdStrategy,
        store_ref: storeRef,
      },
      storeRef,
      storeType: nullableString(store.storeType),
      subChainId: nullableString(store.subChainId),
    };
  });
}

function rawStoreSubChainId(store) {
  return Object.prototype.hasOwnProperty.call(store, "rawSubChainId")
    ? nullableString(store.rawSubChainId)
    : nullableString(store.subChainId);
}

function buildPriceFullStoreRows(manifest, chainConfig, storeIdStrategy) {
  const storesById = new Map();
  for (const entry of priceFullStoreEntriesFromManifest(manifest)) {
    const externalStoreId = externalStoreIdFor(entry, storeIdStrategy);
    if (storesById.has(externalStoreId)) continue;
    storesById.set(externalStoreId, {
      externalStoreId,
      fileName: nullableString(entry.fileName),
      storeRef: `store_${chainConfig.chainKey}_${externalStoreId.replace(/[^A-Za-z0-9]+/gu, "_")}`,
      subChainId: nullableString(entry.subChainId),
    });
  }
  return [...storesById.values()].sort((left, right) => left.externalStoreId.localeCompare(right.externalStoreId));
}

function priceFullStoreEntriesFromManifest(manifest) {
  return (manifest.selectedFiles ?? [])
    .map((file) => ({
      fileName: nullableString(file.fileName),
      storeId: nullableString(file.storeId),
      subChainId: nullableString(file.subChainId),
    }))
    .filter((file) => file.storeId);
}

function buildCoverage(portalStores, priceFullStores) {
  const metadataStoreIds = new Set(portalStores.map((store) => store.externalStoreId));
  const priceFullStoreIds = new Set(priceFullStores.map((store) => store.externalStoreId));
  return {
    extraMetadataStores: [...metadataStoreIds].filter((storeId) => !priceFullStoreIds.has(storeId)).sort(),
    missingMetadataStores: [...priceFullStoreIds].filter((storeId) => !metadataStoreIds.has(storeId)).sort(),
  };
}

async function applyStoreBackfill(client, input) {
  const chain = await client.query(
    `
      INSERT INTO chains (name, hebrew_name, chain_code)
      VALUES ($1, $2, $3)
      ON CONFLICT (chain_code) DO UPDATE SET
        name = EXCLUDED.name,
        hebrew_name = EXCLUDED.hebrew_name,
        updated_at = now()
      RETURNING id
    `,
    [input.chainConfig.name, input.chainConfig.hebrewName, input.chainConfig.chainCode],
  );
  const chainId = chain.rows[0].id;

  let upsertedStores = 0;
  for (const store of input.portalStores) {
    await client.query(
      `
        INSERT INTO stores
          (chain_id, external_store_id, name, address, city, store_type, raw)
        VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)
        ON CONFLICT (chain_id, external_store_id) DO UPDATE SET
          name = EXCLUDED.name,
          address = EXCLUDED.address,
          city = EXCLUDED.city,
          store_type = EXCLUDED.store_type,
          raw = stores.raw || EXCLUDED.raw,
          updated_at = now()
      `,
      [
        chainId,
        store.externalStoreId,
        store.name,
        store.address,
        store.city,
        store.storeType,
        JSON.stringify(store.raw),
      ],
    );
    upsertedStores += 1;
  }

  return {
    upsertedStores,
  };
}

async function verifyStores(client, input) {
  const result = await client.query(
    `
      WITH targets AS (
        SELECT *
        FROM jsonb_to_recordset($1::jsonb) AS target(
          external_store_id text,
          metadata_status text
        )
      )
      SELECT
        count(stores.id)::int AS stores,
        coalesce(jsonb_agg(targets.external_store_id) FILTER (WHERE stores.id IS NULL), '[]'::jsonb) AS missing_stores
      FROM targets
      JOIN chains ON chains.chain_code = $2
      LEFT JOIN stores
        ON stores.chain_id = chains.id
       AND stores.external_store_id = targets.external_store_id
       AND stores.raw->>'metadata_status' = targets.metadata_status
    `,
    [
      JSON.stringify(
        input.portalStores.map((store) => ({
          external_store_id: store.externalStoreId,
          metadata_status: store.metadata_status,
        })),
      ),
      input.chainConfig.chainCode,
    ],
  );
  const row = result.rows[0];
  assert(
    (row.missing_stores ?? []).length === 0,
    `Missing published-prices store metadata rows: ${(row.missing_stores ?? []).join(", ")}.`,
  );
  return {
    verifiedStores: row.stores,
  };
}

function buildReport({ databaseResult, input, mode, options }) {
  const fullDetail = options.reportDetail === "full";
  const missingCount = input.coverage.missingMetadataStores.length;
  const extraCount = input.coverage.extraMetadataStores.length;
  return {
    artifactKind: "published_prices_store_metadata_backfill_report",
    artifactVersion: "1.0",
    capabilityFlags: {
      storeMetadataWritten: mode === "write",
    },
    chain: {
      chainCode: input.chainConfig.chainCode,
      chainKey: input.chainConfig.chainKey,
      hebrewName: input.chainConfig.hebrewName,
    },
    counts: {
      extraMetadataStores: extraCount,
      missingMetadataStores: missingCount,
      parsedPriceFullStores: input.priceFullStores.length,
      parsedStoresMetadata: input.portalStores.length,
    },
    coverage: input.coverage,
    databaseResult,
    executionScope: buildExecutionScope(options, mode),
    generatedAt: new Date().toISOString(),
    inputRefs: {
      ...input.inputRefs,
      input_type: "published_prices_stores_xml",
    },
    metadataSourceProof: {
      official_metadata_source_proven: input.portalStores.length > 0,
      source: "published_prices_stores_xml",
    },
    mode,
    ...(fullDetail
      ? { portalStores: input.portalStores, priceFullStores: input.priceFullStores }
      : {
          portalStoresSample: input.portalStores.slice(0, SAMPLE_LIMIT),
          priceFullStoresSample: input.priceFullStores.slice(0, SAMPLE_LIMIT),
        }),
    status:
      mode === "verify-only"
        ? "verify_valid"
        : mode === "write"
          ? "write_completed"
          : missingCount > 0 || extraCount > 0
            ? "dry_run_metadata_coverage_gap"
            : "dry_run_valid",
    storeIdStrategy: input.storeIdStrategy,
  };
}

function buildExecutionScope(options, mode) {
  if (!options.databaseUrl) {
    return {
      targetDatabase: null,
      targetHost: null,
      writeScope: "no_database_write",
    };
  }

  const target = parsePostgresDatabaseTarget(options.databaseUrl);
  return {
    targetDatabase: target.database,
    targetHost: target.host,
    writeScope: mode === "dry-run" ? "no_database_write" : "local_db_only",
  };
}

function createClient(options) {
  return new Client({
    connectionString: databaseUrl(options),
    ssl: pgSslConfig(),
  });
}

function databaseUrl(options) {
  assert(options.databaseUrl, `${options.write ? "--write" : "--verify-only"} requires --database-url.`);
  assertAllowedLocalStoreMetadataDatabase(options.databaseUrl);
  return options.databaseUrl;
}

function assertAllowedLocalStoreMetadataDatabase(databaseUrl) {
  const target = parsePostgresDatabaseTarget(databaseUrl);
  if (!ALLOWED_LOCAL_STORE_METADATA_DATABASES.has(target.database)) {
    throw new Error(
      `Refusing published-prices store metadata write to database "${target.database}". Allowed local DBs: ${[
        ...ALLOWED_LOCAL_STORE_METADATA_DATABASES,
      ].join(", ")}.`,
    );
  }
  if (!isLocalPostgresHost(target.host)) {
    throw new Error(
      `Refusing published-prices store metadata write to non-local Postgres host "${target.host}". Use local Postgres only.`,
    );
  }
  return { ...target, localOnlyEnforced: true };
}

function parsePostgresDatabaseTarget(databaseUrl) {
  let parsed;
  try {
    parsed = new URL(databaseUrl);
  } catch {
    throw new Error(
      `Unsupported database URL for published-prices store metadata. Use a postgresql:///local_db URL, got: ${databaseUrl}`,
    );
  }
  if (parsed.protocol !== "postgresql:" && parsed.protocol !== "postgres:") {
    throw new Error(`Unsupported database protocol for published-prices store metadata: ${parsed.protocol}`);
  }
  assertNoWriteDatabaseUrlTargetOverrideParams(parsed);
  const database = decodeURIComponent(parsed.pathname.replace(/^\/+/u, ""));
  if (!database) {
    throw new Error("Published-prices store metadata database URL must include a database name.");
  }
  return {
    database,
    host: parsed.hostname || "local-socket",
  };
}

function assertNoWriteDatabaseUrlTargetOverrideParams(parsed) {
  for (const parameter of parsed.searchParams.keys()) {
    const normalized = parameter.toLowerCase();
    if (
      DISALLOWED_WRITE_DATABASE_URL_PARAMS.has(normalized) ||
      normalized.startsWith("ssl")
    ) {
      throw new Error(
        `Refusing published-prices store metadata write database URL target override parameter "${parameter}". Use a plain local Postgres URL.`,
      );
    }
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

  if (!sslRequested) return undefined;

  const ca = process.env.DATABASE_SSL_CA?.replace(/\\n/gu, "\n");
  return {
    ...(ca ? { ca } : {}),
    rejectUnauthorized: !insecure,
  };
}

function isLocalPostgresHost(host) {
  return ["local-socket", "localhost", "127.0.0.1", "::1"].includes(host);
}

function externalStoreIdFor(entry, storeIdStrategy) {
  const storeId = nullableString(entry.storeId);
  assert(storeId, "Missing store id.");
  if (storeIdStrategy === "sub_chain_store_id") {
    const subChainId = nullableString(entry.subChainId) ?? "unknown";
    return `${subChainId}:${storeId}`;
  }
  return storeId;
}

function compareStoreEntries(left, right) {
  return `${left.subChainId ?? ""}:${left.storeId}`.localeCompare(`${right.subChainId ?? ""}:${right.storeId}`);
}

function tagValue(xml, tagName) {
  const match = xml.match(new RegExp(`<${tagName}\\b[^>]*>([\\s\\S]*?)<\\/${tagName}>`, "iu"));
  if (!match) return null;
  return decodeXmlEntities(match[1].trim());
}

function decodeXmlEntities(value) {
  return value
    .replace(/&amp;/gu, "&")
    .replace(/&quot;/gu, "\"")
    .replace(/&apos;/gu, "'")
    .replace(/&lt;/gu, "<")
    .replace(/&gt;/gu, ">");
}

function nullableString(value) {
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  return text.length > 0 ? text : null;
}

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function printHelp() {
  console.log(`Usage: node scripts/db/backfill-published-prices-store-metadata.mjs --chain osher_ad --stores-file FILE --manifest FILE [options]

Options:
  --chain osher_ad|rami_levy|tiv_taam
                              Published-prices chain key.
  --stores-file FILE          Stores*.xml downloaded from the published-prices portal.
  --manifest FILE             Full-catalog manifest with selected PriceFull files.
  --database-url URL          Explicit local Postgres URL required with write/verify.
  --write                     Upsert store rows.
  --verify-only               Verify previously written rows.
  --report-detail full        Include every parsed store row.
`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  });
}

export const __testExports = {
  chooseStoreIdStrategy,
  decodePublishedPricesXmlBuffer,
  inferMissingStoreSubChains,
  parsePublishedPricesStoresXml,
};
