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

const RAMI_CHAIN_CODE = "7290058140886";
const RAMI_CHAIN_NAME = "rami_levy";
const RAMI_CHAIN_HEBREW_NAME = "רמי לוי";
const IMPORT_POLICY = "rami_levy_store_metadata_backfill_2026_06_25";

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const input = await loadInput(options);

  if (options.write || options.verifyOnly) {
    const client = createClient();
    await client.connect();
    try {
      if (options.verifyOnly) {
        const databaseResult = await verifyStores(client, input.portalStores);
        process.stdout.write(
          `${JSON.stringify(buildReport({ databaseResult, input, mode: "verify-only", options }), null, 2)}\n`,
        );
        return;
      }

      await client.query("BEGIN");
      try {
        const databaseResult = await applyStoreBackfill(client, input.portalStores);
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
    manifestPath: null,
    reportDetail: "summary",
    verifyOnly: false,
    write: false,
  };

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--") continue;

    if (arg === "--manifest") {
      options.manifestPath = path.resolve(requireNextArg(args, index, arg));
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

  assert(options.manifestPath, "Provide --manifest with a Rami Levy full catalog manifest.");
  assert(!(options.write && options.verifyOnly), "Use either --write or --verify-only, not both.");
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
  const manifestText = await readFile(options.manifestPath, "utf8");
  const manifest = JSON.parse(manifestText);
  assert(
    manifest?.artifactKind === "rami_levy_full_catalog_manifest",
    "Manifest must be a rami_levy_full_catalog_manifest artifact.",
  );

  return {
    inputRef: path.relative(REPO_ROOT, options.manifestPath),
    inputSha256: sha256(manifestText),
    manifest,
    portalStores: storesFromManifest(manifest),
  };
}

function storesFromManifest(manifest) {
  const storesById = new Map();
  for (const file of manifest.selectedFiles ?? []) {
    const storeId = normalizeStoreId(file.storeId);
    if (!storeId || storesById.has(storeId)) continue;
    storesById.set(storeId, {
      address: null,
      city: null,
      externalStoreId: storeId,
      metadata_status: "official_metadata_missing",
      name: null,
      raw: {
        import_policy: IMPORT_POLICY,
        metadata_status: "official_metadata_missing",
        source_file: nullableString(file.fileName),
        source_kind: "pricefull_manifest_store_ids_only",
        store_ref: `store_rami_levy_${storeId}`,
      },
      storeType: null,
    });
  }
  return [...storesById.values()].sort((left, right) => left.externalStoreId.localeCompare(right.externalStoreId));
}

async function applyStoreBackfill(client, portalStores) {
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
    [RAMI_CHAIN_NAME, RAMI_CHAIN_HEBREW_NAME, RAMI_CHAIN_CODE],
  );
  const chainId = chain.rows[0].id;

  let upsertedStores = 0;
  for (const store of portalStores) {
    await client.query(
      `
        INSERT INTO stores
          (chain_id, external_store_id, name, address, city, store_type, raw)
        VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)
        ON CONFLICT (chain_id, external_store_id) DO UPDATE SET
          name = COALESCE(stores.name, EXCLUDED.name),
          address = COALESCE(stores.address, EXCLUDED.address),
          city = COALESCE(stores.city, EXCLUDED.city),
          store_type = COALESCE(stores.store_type, EXCLUDED.store_type),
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

async function verifyStores(client, portalStores) {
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
        portalStores.map((store) => ({
          external_store_id: store.externalStoreId,
          metadata_status: store.metadata_status,
        })),
      ),
      RAMI_CHAIN_CODE,
    ],
  );
  const row = result.rows[0];
  assert((row.missing_stores ?? []).length === 0, `Missing Rami store metadata rows: ${(row.missing_stores ?? []).join(", ")}.`);
  return {
    verifiedStores: row.stores,
  };
}

function buildReport({ databaseResult, input, mode, options }) {
  const officialMetadataStores = input.portalStores.filter(
    (store) => store.metadata_status === "official_metadata_available",
  ).length;
  const placeholderMetadataStores = input.portalStores.length - officialMetadataStores;
  const fullDetail = options.reportDetail === "full";

  return {
    artifactKind: "rami_levy_store_metadata_backfill_report",
    artifactVersion: "1.0",
    capabilityFlags: {
      storeMetadataWritten: mode === "write",
    },
    counts: {
      officialMetadataStores,
      parsedManifestStores: input.portalStores.length,
      placeholderMetadataStores,
    },
    databaseResult,
    generatedAt: new Date().toISOString(),
    inputRefs: {
      input_ref: input.inputRef,
      input_sha256: input.inputSha256,
      input_type: "rami_levy_full_catalog_manifest",
    },
    metadataSourceProof: {
      official_metadata_source_proven: officialMetadataStores > 0,
      source: officialMetadataStores > 0
        ? "official_store_metadata"
        : "pricefull_manifest_store_ids_only",
    },
    mode,
    ...(fullDetail
      ? { portalStores: input.portalStores }
      : { portalStoresSample: input.portalStores.slice(0, 25) }),
    status:
      mode === "dry-run" && placeholderMetadataStores > 0
        ? "dry_run_metadata_gap"
        : mode === "verify-only"
          ? "verify_valid"
          : mode === "write"
            ? "write_completed"
            : "dry_run_valid",
  };
}

function normalizeStoreId(value) {
  const text = nullableString(value);
  if (!text || !/^[0-9]+$/u.test(text)) return null;
  return text;
}

function nullableString(value) {
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  return text.length > 0 ? text : null;
}

function sha256(text) {
  return createHash("sha256").update(text).digest("hex");
}

function createClient() {
  return new Client({
    connectionString: databaseUrl(),
    ssl: pgSslConfig(),
  });
}

function databaseUrl() {
  const url = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      "Set TEST_DATABASE_URL or DATABASE_URL before running Rami Levy store metadata write/verify mode.",
    );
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

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function printHelp() {
  console.log(`Usage: node scripts/db/backfill-rami-levy-store-metadata.mjs --manifest FILE [options]

Options:
  --manifest FILE       Rami Levy full catalog manifest.
  --write               Upsert store rows.
  --verify-only         Verify previously written rows.
  --report-detail full  Include every parsed store row.
`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  });
}

export const __testExports = {
  storesFromManifest,
  verifyStores,
};
