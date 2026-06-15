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

const DEFAULT_FIXTURE_PATH = path.join(REPO_ROOT, "docs/data/mvp-canonical-seed-fixture.json");
const DEFAULT_MAPPING_CONTRACT_PATH = path.join(
  REPO_ROOT,
  "docs/data/mvp-canonical-seed-import-mapping-contract.json",
);
const DEFAULT_APPROVAL_PATH = path.join(
  REPO_ROOT,
  "docs/data/mvp-2chain-seed-import-approval.json",
);

const SEED_LOCK_NAMESPACE = 539062602;
const SEED_LOCK_KEY = 2;

function parseArgs(argv) {
  const options = {
    approvalPath: DEFAULT_APPROVAL_PATH,
    dryRun: false,
    fixturePath: DEFAULT_FIXTURE_PATH,
    format: "json",
    mappingContractPath: DEFAULT_MAPPING_CONTRACT_PATH,
    verifyOnly: false,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];

    if (arg === "--") {
      continue;
    }

    if (arg === "--dry-run") {
      options.dryRun = true;
      continue;
    }

    if (arg === "--verify-only") {
      options.verifyOnly = true;
      continue;
    }

    if (arg === "--format=json") {
      options.format = "json";
      continue;
    }

    if (arg === "--format") {
      const value = requireNextArg(argv, index, arg);
      if (value !== "json") {
        throw new Error(`Unsupported --format value: ${value}`);
      }
      index += 1;
      continue;
    }

    if (arg === "--fixture") {
      options.fixturePath = requireNextArg(argv, index, arg);
      index += 1;
      continue;
    }

    if (arg === "--mapping-contract") {
      options.mappingContractPath = requireNextArg(argv, index, arg);
      index += 1;
      continue;
    }

    if (arg === "--approval") {
      options.approvalPath = requireNextArg(argv, index, arg);
      index += 1;
      continue;
    }

    throw new Error(`Unsupported argument: ${arg}`);
  }

  if (options.dryRun && options.verifyOnly) {
    throw new Error("Use either --dry-run or --verify-only, not both.");
  }

  return options;
}

function requireNextArg(argv, index, flag) {
  const value = argv[index + 1];

  if (!value || value.startsWith("--")) {
    throw new Error(`Missing value for ${flag}`);
  }

  return value;
}

function databaseUrl() {
  const url = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      "Set TEST_DATABASE_URL or DATABASE_URL before running MVP proof-scope seed import.",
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

  if (!sslRequested) {
    return undefined;
  }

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

async function loadJsonWithText(filePath) {
  const text = await readFile(filePath, "utf8");
  return {
    text,
    value: JSON.parse(text),
  };
}

function sha256(text) {
  return createHash("sha256").update(text).digest("hex");
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

async function loadSeedArtifacts(options) {
  const [approvalFile, fixtureFile, mappingFile] = await Promise.all([
    loadJsonWithText(options.approvalPath),
    loadJsonWithText(options.fixturePath),
    loadJsonWithText(options.mappingContractPath),
  ]);

  const artifacts = {
    approval: approvalFile.value,
    fixture: fixtureFile.value,
    fixtureSha256: sha256(fixtureFile.text),
    mappingContract: mappingFile.value,
    paths: {
      approvalPath: path.relative(REPO_ROOT, options.approvalPath),
      fixturePath: path.relative(REPO_ROOT, options.fixturePath),
      mappingContractPath: path.relative(REPO_ROOT, options.mappingContractPath),
    },
  };

  validateSeedArtifacts(artifacts);

  return artifacts;
}

function validateSeedArtifacts(artifacts) {
  const { approval, fixture, fixtureSha256, mappingContract } = artifacts;

  assert(
    approval?.artifact_kind === "mvp_2chain_seed_import_approval",
    "Unsupported seed approval artifact: expected mvp_2chain_seed_import_approval.",
  );
  assert(
    approval.status === "approved_for_phase1a_seed_import",
    `Unsupported seed approval status: ${approval.status ?? "<missing>"}.`,
  );
  assert(
    approval.source_fixture_contract?.dry_run_role_rejected_as_seed_payload ===
      "policy_resolution_artifact_not_seed_payload",
    "Seed approval must explicitly reject dry-run artifacts as seed payloads.",
  );
  assert(
    approval.source_fixture_contract?.fixture_sha256 === fixtureSha256,
    "Seed approval fixture checksum does not match the current fixture.",
  );
  assert(
    approval.target_db_policy?.destructive_reset_allowed === false,
    "Seed approval must forbid destructive reset.",
  );
  assert(
    approval.target_db_policy?.non_destructive_idempotent_seed_only === true,
    "Seed approval must allow only non-destructive idempotent seed writes.",
  );

  const flags = approval.capability_flags ?? {};
  assert(flags.may_connect_to_database === true, "Seed approval must permit DB connection.");
  assert(flags.may_seed_db === true, "Seed approval must permit DB seed writes.");
  assert(flags.may_run_import_script === true, "Seed approval must permit this import script.");
  assert(flags.may_read_seed_payload === true, "Seed approval must permit reading seed payload.");
  assert(flags.may_use_dry_run_as_seed_payload === false, "Dry-run role cannot become a seed payload.");
  assert(flags.may_activate_aliases === false, "Seed approval must not activate aliases.");
  assert(flags.may_write_store_prices === false, "Seed approval must not write store prices.");
  assert(flags.may_match_runtime === false, "Seed approval must not enable runtime matching.");
  assert(flags.may_evaluate_runtime === false, "Seed approval must not enable evaluator readiness.");
  assert(flags.may_run_ocr === false, "Seed approval must not enable OCR.");
  assert(flags.may_use_api_or_frontend === false, "Seed approval must not enable API/frontend use.");
  assert(flags.may_use_railway_config === false, "Seed approval must not change Railway config.");
  assert(flags.may_promote_live_proof === false, "Seed approval must not promote live proof.");

  assert(fixture.status === "draft_seed_fixture_not_import_ready", "Unexpected seed fixture status.");
  assert(fixture.readiness?.ready_for_db_seed === false, "Fixture readiness must remain false.");
  assert(
    mappingContract.status === "draft_mapping_not_seed_ready",
    "Unexpected mapping contract status.",
  );

  assert(Array.isArray(fixture.canonical_products), "Fixture is missing canonical products.");
  assert(Array.isArray(fixture.source_product_rows), "Fixture is missing source product rows.");
  assert(Array.isArray(fixture.barcode_alias_candidates), "Fixture is missing barcode aliases.");
  assert(
    Array.isArray(mappingContract.chain_store_prerequisites),
    "Mapping contract is missing chain/store prerequisites.",
  );

  const expected = approval.row_counts ?? {};
  assert(fixture.canonical_products.length === expected.canonical_products, "Canonical count drift.");
  assert(fixture.source_product_rows.length === expected.source_products, "Source row count drift.");
  assert(
    fixture.barcode_alias_candidates.length === expected.inactive_product_aliases,
    "Alias count drift.",
  );
  assert(
    mappingContract.chain_store_prerequisites.length === expected.chains &&
      mappingContract.chain_store_prerequisites.length === expected.stores,
    "Chain/store prerequisite count drift.",
  );
  assert(expected.store_prices === 0, "Store price writes are out of scope.");
  assert(expected.import_snapshots === 1, "Seed import must create one audit snapshot.");

  const fixtureKeys = fixture.canonical_products.map((product) => product.canonical_key);
  assert(
    JSON.stringify(fixtureKeys) === JSON.stringify(approval.canonical_keys),
    "Approval canonical keys do not match fixture order.",
  );
  assert(
    fixture.barcode_alias_candidates.every((alias) => alias.runtime_active === false),
    "All imported alias candidates must be inactive.",
  );
}

function buildSeedPlan(artifacts) {
  const { approval, fixture, mappingContract } = artifacts;
  const canonicalByKey = new Map(
    fixture.canonical_products.map((product) => [product.canonical_key, product]),
  );
  const storesByRef = new Map(
    mappingContract.chain_store_prerequisites.map((store) => [store.store_ref, store]),
  );

  const chains = mappingContract.chain_store_prerequisites.map((store) => ({
    chainKey: store.chain_key,
    chainCode: store.chain_code,
    hebrewName: null,
    name: store.chain_key,
  }));

  const stores = mappingContract.chain_store_prerequisites.map((store) => ({
    address: store.source_row_address,
    chainCode: store.chain_code,
    chainKey: store.chain_key,
    city: store.candidate_city,
    externalStoreId: store.external_store_id,
    name: store.source_row_name,
    raw: {
      address_match_status: store.address_match_status ?? null,
      candidate_address: store.candidate_address ?? null,
      candidate_store_name: store.candidate_store_name ?? null,
      source_candidate_id: store.source_candidate_id,
      source_row_city: store.source_row_city ?? null,
      source_row_presence: store.source_row_presence ?? null,
      source_row_ref: store.source_row_ref,
      store_ref: store.store_ref,
    },
    storeRef: store.store_ref,
    storeType: "mvp_proof_scope",
  }));

  const canonicalProducts = fixture.canonical_products.map((product) => ({
    brand: nullable(product.brand),
    canonicalKey: product.canonical_key,
    canonicalName: product.canonical_name,
    category: nullable(product.category),
    manufacturerName: nullable(product.manufacturer_name),
    normalizedName: product.normalized_name,
    packCount: product.pack_count,
    quantityUnit: nullable(product.quantity_unit),
    quantityValue: product.quantity_value,
    reviewStatus: "needs_review",
    sharedGlobalBarcode: product.shared_global_barcode,
    sourceRowRefs: product.source_row_refs,
  }));

  const sourceProducts = fixture.source_product_rows.map((row) => {
    const canonical = canonicalByKey.get(row.canonical_key);
    const store = storesByRef.get(row.store_ref);
    assert(canonical, `Missing canonical product for ${row.canonical_key}.`);
    assert(store, `Missing store prerequisite for ${row.store_ref}.`);

    return {
      barcodeKind: row.barcode_kind,
      brand: nullable(row.brand),
      canonicalKey: row.canonical_key,
      category: nullable(canonical.category),
      chainCode: store.chain_code,
      chainKey: row.chain_key,
      firstSnapshotDate: datePart(row.price_update_date),
      isWeighted: false,
      lastSnapshotDate: datePart(row.price_update_date),
      manufacturerName: nullable(row.manufacturer_name),
      normalizedName: row.normalized_source_item_name,
      packCount: row.pack_count,
      quantityUnit: nullable(row.quantity_unit),
      quantityValue: row.quantity_value,
      raw: {
        canonical_key: row.canonical_key,
        candidate_rank: row.candidate_rank,
        identity_evidence_notes: row.identity_evidence_notes,
        identity_field_status: row.identity_field_status,
        price_update_date: row.price_update_date,
        source_candidate_id: row.source_candidate_id,
        source_row_ref: row.source_row_ref,
        store_ref: row.store_ref,
      },
      sourceItemCode: row.source_item_code,
      sourceItemName: row.source_item_name,
      storeRef: row.store_ref,
      unitOfMeasure: null,
    };
  });

  const aliases = fixture.barcode_alias_candidates.map((alias) => ({
    active: false,
    aliasCreationMethod: alias.alias_creation_method,
    aliasName: alias.normalized_alias,
    aliasType: alias.alias_type,
    canonicalKey: alias.canonical_key,
    confidence: 0,
    normalizedAlias: alias.normalized_alias,
    reasons: {
      activation_blockers: alias.activation_blockers,
      barcode_kind: alias.barcode_kind,
      seed_import_id: approval.seed_import_id,
      seed_policy: "inactive_candidate_only_until_evaluator_promotion",
      supporting_store_refs: alias.supporting_store_refs,
    },
    sourceProductId: null,
  }));

  const snapshot = {
    chains: chains.map((chain) => chain.chainKey),
    rowCounts: {
      chains: chains.length,
      stores: stores.length,
      canonical_products: canonicalProducts.length,
      source_products: sourceProducts.length,
      inactive_product_aliases: aliases.length,
      store_prices: 0,
    },
    snapshotDate: approval.generated_at.slice(0, 10),
    source: "manual",
    sourceMetadata: {
      approval_artifact: artifacts.paths.approvalPath,
      fixture_artifact: artifacts.paths.fixturePath,
      fixture_sha256: artifacts.fixtureSha256,
      mapping_contract_artifact: artifacts.paths.mappingContractPath,
      seed_import_id: approval.seed_import_id,
    },
    status: "completed",
    warnings: approval.post_import_blockers,
  };

  const plan = {
    aliases,
    canonicalProducts,
    chains,
    snapshot,
    sourceProducts,
    stores,
  };

  validatePlannedCounts(plan, approval.row_counts);

  return plan;
}

function nullable(value) {
  return value === undefined ? null : value;
}

function datePart(value) {
  if (!value) {
    return null;
  }

  const match = String(value).match(/^\d{4}-\d{2}-\d{2}/u);
  return match ? match[0] : null;
}

function validatePlannedCounts(plan, expected) {
  const planned = plannedCounts(plan);

  for (const [key, value] of Object.entries(planned)) {
    assert(value === expected[key], `Planned row count drift for ${key}: expected ${expected[key]}, got ${value}.`);
  }
}

function plannedCounts(plan) {
  return {
    chains: plan.chains.length,
    stores: plan.stores.length,
    canonical_products: plan.canonicalProducts.length,
    source_products: plan.sourceProducts.length,
    inactive_product_aliases: plan.aliases.filter((alias) => alias.active === false).length,
    store_prices: 0,
    import_snapshots: 1,
    total_non_price_seed_rows:
      plan.chains.length +
      plan.stores.length +
      plan.canonicalProducts.length +
      plan.sourceProducts.length +
      plan.aliases.length +
      1,
  };
}

async function configureDatabaseSession(client) {
  await client.query("SET lock_timeout = '10s'");
  await client.query("SET statement_timeout = '5min'");
}

async function acquireSeedLock(client) {
  await client.query("SELECT pg_advisory_xact_lock($1, $2)", [
    SEED_LOCK_NAMESPACE,
    SEED_LOCK_KEY,
  ]);
}

async function runSeedImport(client, plan, seedImportId) {
  const chainIdsByKey = await upsertChains(client, plan.chains);
  await upsertStores(client, plan.stores, chainIdsByKey);
  const canonicalIdsByKey = await upsertCanonicalProducts(client, plan.canonicalProducts);
  const sourceProductIds = await upsertSourceProducts(client, plan.sourceProducts, chainIdsByKey);
  await upsertInactiveAliases(client, plan.aliases, canonicalIdsByKey);
  const snapshotId = await upsertImportSnapshot(client, plan.snapshot, seedImportId);

  return {
    chainIdsByKey,
    canonicalIdsByKey,
    snapshotId,
    sourceProductIds,
  };
}

async function upsertChains(client, chains) {
  const idsByKey = {};

  for (const chain of chains) {
    const result = await client.query(
      `
        INSERT INTO chains (name, hebrew_name, chain_code)
        VALUES ($1, $2, $3)
        ON CONFLICT (chain_code) DO UPDATE SET
          name = EXCLUDED.name,
          hebrew_name = EXCLUDED.hebrew_name,
          updated_at = now()
        RETURNING id
      `,
      [chain.name, chain.hebrewName, chain.chainCode],
    );

    idsByKey[chain.chainKey] = result.rows[0].id;
  }

  return idsByKey;
}

async function upsertStores(client, stores, chainIdsByKey) {
  for (const store of stores) {
    const chainId = chainIdsByKey[store.chainKey];
    assert(chainId, `Missing chain id for ${store.chainKey}.`);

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
          raw = EXCLUDED.raw,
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
  }
}

async function upsertCanonicalProducts(client, products) {
  const idsByKey = {};

  for (const product of products) {
    const existing = await client.query(
      `
        SELECT id, review_status
        FROM canonical_products
        WHERE canonical_name = $1
          AND normalized_name = $2
          AND brand IS NOT DISTINCT FROM $3
          AND manufacturer_name IS NOT DISTINCT FROM $4
          AND category IS NOT DISTINCT FROM $5
          AND quantity_value IS NOT DISTINCT FROM $6::numeric
          AND quantity_unit IS NOT DISTINCT FROM $7
          AND pack_count IS NOT DISTINCT FROM $8::integer
        ORDER BY id ASC
      `,
      [
        product.canonicalName,
        product.normalizedName,
        product.brand,
        product.manufacturerName,
        product.category,
        product.quantityValue,
        product.quantityUnit,
        product.packCount,
      ],
    );

    assert(
      existing.rowCount <= 1,
      `Duplicate canonical seed identity found for ${product.canonicalKey}.`,
    );

    if (existing.rowCount === 0) {
      const inserted = await client.query(
        `
          INSERT INTO canonical_products
            (canonical_name, normalized_name, brand, manufacturer_name, category, quantity_value, quantity_unit, pack_count, review_status)
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'needs_review')
          RETURNING id
        `,
        [
          product.canonicalName,
          product.normalizedName,
          product.brand,
          product.manufacturerName,
          product.category,
          product.quantityValue,
          product.quantityUnit,
          product.packCount,
        ],
      );

      idsByKey[product.canonicalKey] = inserted.rows[0].id;
      continue;
    }

    const existingId = existing.rows[0].id;
    await client.query(
      `
        UPDATE canonical_products
        SET
          canonical_name = $1,
          normalized_name = $2,
          brand = $3,
          manufacturer_name = $4,
          category = $5,
          quantity_value = $6,
          quantity_unit = $7,
          pack_count = $8,
          review_status = CASE
            WHEN review_status = 'manual' THEN review_status
            ELSE 'needs_review'
          END,
          updated_at = now()
        WHERE id = $9
      `,
      [
        product.canonicalName,
        product.normalizedName,
        product.brand,
        product.manufacturerName,
        product.category,
        product.quantityValue,
        product.quantityUnit,
        product.packCount,
        existingId,
      ],
    );

    idsByKey[product.canonicalKey] = existingId;
  }

  return idsByKey;
}

async function upsertSourceProducts(client, sourceProducts, chainIdsByKey) {
  const ids = [];

  for (const product of sourceProducts) {
    const chainId = chainIdsByKey[product.chainKey];
    assert(chainId, `Missing chain id for ${product.chainKey}.`);

    const result = await client.query(
      `
        INSERT INTO source_products
          (
            chain_id,
            source_item_code,
            source_item_name,
            normalized_name,
            manufacturer_name,
            brand,
            category,
            quantity_value,
            quantity_unit,
            unit_of_measure,
            pack_count,
            barcode_kind,
            is_weighted,
            first_snapshot_date,
            last_snapshot_date,
            raw
          )
        VALUES
          ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16::jsonb)
        ON CONFLICT (chain_id, source_item_code) DO UPDATE SET
          source_item_name = EXCLUDED.source_item_name,
          normalized_name = EXCLUDED.normalized_name,
          manufacturer_name = EXCLUDED.manufacturer_name,
          brand = EXCLUDED.brand,
          category = EXCLUDED.category,
          quantity_value = EXCLUDED.quantity_value,
          quantity_unit = EXCLUDED.quantity_unit,
          unit_of_measure = EXCLUDED.unit_of_measure,
          pack_count = EXCLUDED.pack_count,
          barcode_kind = EXCLUDED.barcode_kind,
          is_weighted = EXCLUDED.is_weighted,
          first_snapshot_date = EXCLUDED.first_snapshot_date,
          last_snapshot_date = EXCLUDED.last_snapshot_date,
          raw = EXCLUDED.raw,
          updated_at = now()
        RETURNING id
      `,
      [
        chainId,
        product.sourceItemCode,
        product.sourceItemName,
        product.normalizedName,
        product.manufacturerName,
        product.brand,
        product.category,
        product.quantityValue,
        product.quantityUnit,
        product.unitOfMeasure,
        product.packCount,
        product.barcodeKind,
        product.isWeighted,
        product.firstSnapshotDate,
        product.lastSnapshotDate,
        JSON.stringify(product.raw),
      ],
    );

    ids.push(result.rows[0].id);
  }

  return ids;
}

async function upsertInactiveAliases(client, aliases, canonicalIdsByKey) {
  for (const alias of aliases) {
    const canonicalProductId = canonicalIdsByKey[alias.canonicalKey];
    assert(canonicalProductId, `Missing canonical id for ${alias.canonicalKey}.`);

    const existing = await client.query(
      `
        SELECT id, active
        FROM product_aliases
        WHERE canonical_product_id = $1
          AND source_product_id IS NULL
          AND normalized_alias = $2
          AND alias_type = $3
          AND alias_creation_method = $4
        ORDER BY id ASC
      `,
      [
        canonicalProductId,
        alias.normalizedAlias,
        alias.aliasType,
        alias.aliasCreationMethod,
      ],
    );

    assert(
      existing.rowCount <= 1,
      `Duplicate barcode alias seed identity found for ${alias.canonicalKey}.`,
    );

    if (existing.rowCount === 0) {
      await client.query(
        `
          INSERT INTO product_aliases
            (
              canonical_product_id,
              source_product_id,
              alias_name,
              normalized_alias,
              alias_type,
              alias_creation_method,
              confidence,
              active,
              reasons,
              reviewed_at
            )
          VALUES ($1, NULL, $2, $3, $4, $5, $6, false, $7::jsonb, NULL)
        `,
        [
          canonicalProductId,
          alias.aliasName,
          alias.normalizedAlias,
          alias.aliasType,
          alias.aliasCreationMethod,
          alias.confidence,
          JSON.stringify(alias.reasons),
        ],
      );
      continue;
    }

    assert(
      existing.rows[0].active === false,
      `Existing active barcode alias found for ${alias.canonicalKey}; seed import must not run after alias promotion.`,
    );

    await client.query(
      `
        UPDATE product_aliases
        SET
          alias_name = $1,
          reasons = $2::jsonb,
          confidence = $3
        WHERE id = $4
      `,
      [alias.aliasName, JSON.stringify(alias.reasons), alias.confidence, existing.rows[0].id],
    );
  }
}

async function upsertImportSnapshot(client, snapshot, seedImportId) {
  const existing = await client.query(
    `
      SELECT id
      FROM import_snapshots
      WHERE source = 'manual'
        AND source_metadata->>'seed_import_id' = $1
      ORDER BY id ASC
    `,
    [seedImportId],
  );

  assert(existing.rowCount <= 1, `Duplicate import snapshot found for ${seedImportId}.`);

  if (existing.rowCount === 0) {
    const inserted = await client.query(
      `
        INSERT INTO import_snapshots
          (source, snapshot_date, completed_at, status, chains, row_counts, warnings, source_metadata)
        VALUES ('manual', $1, now(), 'completed', $2, $3::jsonb, $4::jsonb, $5::jsonb)
        RETURNING id
      `,
      [
        snapshot.snapshotDate,
        snapshot.chains,
        JSON.stringify(snapshot.rowCounts),
        JSON.stringify(snapshot.warnings),
        JSON.stringify(snapshot.sourceMetadata),
      ],
    );

    return inserted.rows[0].id;
  }

  const id = existing.rows[0].id;
  await client.query(
    `
      UPDATE import_snapshots
      SET
        snapshot_date = $1,
        completed_at = now(),
        status = 'completed',
        chains = $2,
        row_counts = $3::jsonb,
        warnings = $4::jsonb,
        source_metadata = $5::jsonb
      WHERE id = $6
    `,
    [
      snapshot.snapshotDate,
      snapshot.chains,
      JSON.stringify(snapshot.rowCounts),
      JSON.stringify(snapshot.warnings),
      JSON.stringify(snapshot.sourceMetadata),
      id,
    ],
  );

  return id;
}

async function verifySeedImport(client, plan, seedImportId) {
  const chainIdsByKey = {};
  for (const chain of plan.chains) {
    const result = await client.query("SELECT id FROM chains WHERE chain_code = $1", [
      chain.chainCode,
    ]);
    assert(result.rowCount === 1, `Expected one chain row for ${chain.chainKey}.`);
    chainIdsByKey[chain.chainKey] = result.rows[0].id;
  }

  for (const store of plan.stores) {
    const result = await client.query(
      `
        SELECT stores.id
        FROM stores
        JOIN chains ON chains.id = stores.chain_id
        WHERE chains.chain_code = $1
          AND stores.external_store_id = $2
      `,
      [store.chainCode, store.externalStoreId],
    );
    assert(result.rowCount === 1, `Expected one store row for ${store.storeRef}.`);
  }

  const canonicalIdsByKey = {};
  for (const product of plan.canonicalProducts) {
    const result = await client.query(
      `
        SELECT id
        FROM canonical_products
        WHERE canonical_name = $1
          AND normalized_name = $2
          AND brand IS NOT DISTINCT FROM $3
          AND manufacturer_name IS NOT DISTINCT FROM $4
          AND category IS NOT DISTINCT FROM $5
          AND quantity_value IS NOT DISTINCT FROM $6::numeric
          AND quantity_unit IS NOT DISTINCT FROM $7
          AND pack_count IS NOT DISTINCT FROM $8::integer
      `,
      [
        product.canonicalName,
        product.normalizedName,
        product.brand,
        product.manufacturerName,
        product.category,
        product.quantityValue,
        product.quantityUnit,
        product.packCount,
      ],
    );
    assert(result.rowCount === 1, `Expected one canonical row for ${product.canonicalKey}.`);
    canonicalIdsByKey[product.canonicalKey] = result.rows[0].id;
  }

  const sourceProductIds = [];
  for (const product of plan.sourceProducts) {
    const result = await client.query(
      `
        SELECT source_products.id
        FROM source_products
        JOIN chains ON chains.id = source_products.chain_id
        WHERE chains.chain_code = $1
          AND source_products.source_item_code = $2
      `,
      [product.chainCode, product.sourceItemCode],
    );
    assert(
      result.rowCount === 1,
      `Expected one source product for ${product.chainKey}:${product.sourceItemCode}.`,
    );
    sourceProductIds.push(result.rows[0].id);
  }

  let inactiveAliasCount = 0;
  let activeAliasCount = 0;
  for (const alias of plan.aliases) {
    const result = await client.query(
      `
        SELECT id, active
        FROM product_aliases
        WHERE canonical_product_id = $1
          AND source_product_id IS NULL
          AND normalized_alias = $2
          AND alias_type = $3
          AND alias_creation_method = $4
      `,
      [
        canonicalIdsByKey[alias.canonicalKey],
        alias.normalizedAlias,
        alias.aliasType,
        alias.aliasCreationMethod,
      ],
    );
    assert(result.rowCount === 1, `Expected one barcode alias for ${alias.canonicalKey}.`);
    if (result.rows[0].active) {
      activeAliasCount += 1;
    } else {
      inactiveAliasCount += 1;
    }
  }

  const storePrices = await client.query(
    "SELECT count(*)::int AS count FROM store_prices WHERE source_product_id = ANY($1::bigint[])",
    [sourceProductIds],
  );
  const snapshots = await client.query(
    `
      SELECT count(*)::int AS count
      FROM import_snapshots
      WHERE source = 'manual'
        AND source_metadata->>'seed_import_id' = $1
    `,
    [seedImportId],
  );

  const counts = {
    active_product_aliases_for_seed_barcodes: activeAliasCount,
    chains: plan.chains.length,
    canonical_products: plan.canonicalProducts.length,
    import_snapshots: snapshots.rows[0].count,
    inactive_product_aliases: inactiveAliasCount,
    source_products: sourceProductIds.length,
    store_prices: storePrices.rows[0].count,
    stores: plan.stores.length,
  };

  assert(counts.import_snapshots === 1, "Expected one seed import snapshot.");
  assert(counts.inactive_product_aliases === plan.aliases.length, "Expected all seed aliases inactive.");
  assert(counts.store_prices === 0, "Seeded source products must not have store price rows yet.");

  return counts;
}

function buildResult({ artifacts, databaseCounts, mode, plan }) {
  return {
    artifactKind: "mvp_2chain_seed_import_result",
    artifactVersion: "1.0",
    mode,
    status:
      mode === "dry-run"
        ? "dry_run_valid"
        : mode === "verify-only"
          ? "seed_import_verified"
          : "seed_import_completed",
    approvalArtifact: artifacts.paths.approvalPath,
    fixtureArtifact: artifacts.paths.fixturePath,
    fixtureSha256: artifacts.fixtureSha256,
    mappingContractArtifact: artifacts.paths.mappingContractPath,
    plannedCounts: plannedCounts(plan),
    databaseCounts,
    capabilityFlags: {
      aliasesActivated: false,
      apiFrontendEnabled: false,
      evaluatorReady: false,
      liveProofReady: false,
      ocrEnabled: false,
      runtimeMatchingEnabled: false,
      storePricesWritten: false,
    },
    postImportBlockers: artifacts.approval.post_import_blockers,
  };
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const artifacts = await loadSeedArtifacts(options);
  const plan = buildSeedPlan(artifacts);

  if (options.dryRun) {
    process.stdout.write(
      `${JSON.stringify(buildResult({ artifacts, databaseCounts: null, mode: "dry-run", plan }), null, 2)}\n`,
    );
    return;
  }

  const client = createClient();
  await client.connect();

  try {
    await configureDatabaseSession(client);

    if (options.verifyOnly) {
      const databaseCounts = await verifySeedImport(
        client,
        plan,
        artifacts.approval.seed_import_id,
      );
      process.stdout.write(
        `${JSON.stringify(buildResult({ artifacts, databaseCounts, mode: "verify-only", plan }), null, 2)}\n`,
      );
      return;
    }

    await client.query("BEGIN");
    try {
      await acquireSeedLock(client);
      await runSeedImport(client, plan, artifacts.approval.seed_import_id);
      const databaseCounts = await verifySeedImport(
        client,
        plan,
        artifacts.approval.seed_import_id,
      );
      await client.query("COMMIT");
      process.stdout.write(
        `${JSON.stringify(buildResult({ artifacts, databaseCounts, mode: "write", plan }), null, 2)}\n`,
      );
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }
  } finally {
    await client.end();
  }
}

try {
  await main();
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
}
