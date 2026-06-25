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
const RAMI_CHAIN_KEY = "rami_levy";
const RAMI_CHAIN_NAME = "rami_levy";
const RAMI_CHAIN_HEBREW_NAME = "רמי לוי";
const IMPORT_LOCK_NAMESPACE = 539062602;
const IMPORT_LOCK_KEY = 25;
const IMPORT_POLICY = "rami_levy_full_catalog_import_2026_06_25";
const SEED_ALIAS_POLICY = "inactive_candidate_only_until_evaluator_promotion";
const GLOBAL_CODE_KINDS = new Set(["global_ean13", "global_upca"]);
const SAMPLE_LIMIT = 25;

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const input = options.fixturePath
    ? await loadFixtureInput(options.fixturePath, options.collisionReportPath)
    : await loadDatabaseInput(options);
  const plan = buildImportPlan(input);

  if (options.verifyOnly || options.write) {
    const client = createClient();
    await client.connect();
    try {
      await configureDatabaseSession(client);
      if (options.verifyOnly) {
        const databaseCounts = await verifyImport(client, plan);
        process.stdout.write(
          `${JSON.stringify(buildResult({ databaseCounts, input, mode: "verify-only", options, plan }), null, 2)}\n`,
        );
        return;
      }

      await client.query("BEGIN");
      try {
        await acquireImportLock(client);
        const databaseCounts = await runImport(client, plan, input);
        await client.query("COMMIT");
        process.stdout.write(
          `${JSON.stringify(buildResult({ databaseCounts, input, mode: "write", options, plan }), null, 2)}\n`,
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
    `${JSON.stringify(buildResult({ databaseCounts: null, input, mode: "dry-run", options, plan }), null, 2)}\n`,
  );
}

function parseArgs(args) {
  const options = {
    collisionReportPath: null,
    fixturePath: null,
    reportDetail: "summary",
    snapshotId: null,
    verifyOnly: false,
    write: false,
  };

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--") continue;

    if (arg === "--fixture") {
      options.fixturePath = path.resolve(requireNextArg(args, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--collision-report") {
      options.collisionReportPath = path.resolve(requireNextArg(args, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--snapshot-id") {
      options.snapshotId = requireNextArg(args, index, arg);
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

  assert(options.collisionReportPath, "Provide --collision-report before importing Rami Levy full catalog rows.");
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

async function loadFixtureInput(fixturePath, collisionReportPath) {
  const [fixtureFile, collisionFile] = await Promise.all([
    loadJsonWithText(fixturePath),
    loadJsonWithText(collisionReportPath),
  ]);
  return {
    collisionReport: collisionFile.value,
    collisionReportRef: path.relative(REPO_ROOT, collisionReportPath),
    collisionReportSha256: sha256(collisionFile.text),
    inputRef: path.relative(REPO_ROOT, fixturePath),
    inputSha256: sha256(fixtureFile.text),
    mode: "fixture",
    snapshot: {
      id: String(fixtureFile.value.snapshot?.id ?? "fixture"),
      snapshot_date: nullableString(fixtureFile.value.snapshot?.snapshot_date),
      source: nullableString(fixtureFile.value.snapshot?.source) ?? "fixture",
    },
    stagingRows: normalizeStagingRows(fixtureFile.value.stagingRows ?? fixtureFile.value.staging_rows ?? []),
  };
}

async function loadDatabaseInput(options) {
  const collisionFile = await loadJsonWithText(options.collisionReportPath);
  const client = createClient();
  await client.connect();
  try {
    await configureDatabaseSession(client);
    const snapshot = await loadSnapshot(client, options.snapshotId);
    const stagingRows = await loadStagingRows(client, snapshot.id, snapshot.snapshot_date);
    return {
      collisionReport: collisionFile.value,
      collisionReportRef: path.relative(REPO_ROOT, options.collisionReportPath),
      collisionReportSha256: sha256(collisionFile.text),
      inputRef: "postgres_staging_price_rows",
      inputSha256: null,
      mode: "postgres",
      snapshot,
      stagingRows,
    };
  } finally {
    await client.end();
  }
}

async function loadJsonWithText(filePath) {
  const text = await readFile(filePath, "utf8");
  return {
    text,
    value: JSON.parse(text),
  };
}

async function loadSnapshot(client, snapshotId) {
  const result = snapshotId
    ? await client.query(
        `SELECT id::text, source, snapshot_date::text, row_counts
         FROM import_snapshots
         WHERE id = $1 AND status = 'completed'`,
        [snapshotId],
      )
    : await client.query(
        `SELECT id::text, source, snapshot_date::text, row_counts
         FROM import_snapshots
         WHERE source = 'portal'
           AND status = 'completed'
           AND chains @> ARRAY[$1]::text[]
           AND COALESCE((row_counts->>'staging_rows')::int, 0) > 0
         ORDER BY id DESC
         LIMIT 1`,
        [RAMI_CHAIN_KEY],
      );

  assert(
    result.rowCount === 1,
    snapshotId
      ? `No completed Rami Levy staging snapshot found for id ${snapshotId}.`
      : "No completed Rami Levy portal staging snapshot found.",
  );
  return result.rows[0];
}

async function loadStagingRows(client, snapshotId, snapshotDate) {
  const result = await client.query(
    `SELECT
       chain_key,
       chain_code,
       store_code,
       item_code,
       item_name,
       manufacturer_name,
       item_price::float8 AS item_price,
       unit_price::float8 AS unit_price,
       quantity_value::float8 AS quantity_value,
       quantity_unit,
       price_update_date::text AS price_update_date,
       source_file,
       raw,
       raw->>'normalized_name' AS normalized_name,
       raw->>'unit_of_measure' AS unit_of_measure
     FROM staging_price_rows
     WHERE import_snapshot_id = $1
       AND chain_key = $2
     ORDER BY store_code ASC, item_code ASC`,
    [snapshotId, RAMI_CHAIN_KEY],
  );
  return normalizeStagingRows(result.rows, snapshotDate);
}

function buildImportPlan(input) {
  assert(
    input.collisionReport?.artifactKind === "rami_levy_source_code_collision_report",
    "Collision report must be a rami_levy_source_code_collision_report artifact.",
  );
  const acceptedCodes = new Map(
    (input.collisionReport.acceptedCodes ?? []).map((code) => [String(code.itemCode), code]),
  );
  const blockedCodes = input.collisionReport.blockedCodes ?? [];
  const rowsByCode = groupBy(
    input.stagingRows.filter((row) => row.chain_key === RAMI_CHAIN_KEY && row.chain_code === RAMI_CHAIN_CODE),
    (row) => row.item_code,
  );
  const acceptedCandidates = [];
  const rejectedReasonCounts = {};

  for (const code of input.collisionReport.acceptedCodes ?? []) {
    const itemCode = String(code.itemCode);
    const rows = (rowsByCode.get(itemCode) ?? []).filter((row) => !rowRejectReason(row));
    if (rows.length === 0) {
      rejectedReasonCounts.accepted_code_missing_staging_rows =
        (rejectedReasonCounts.accepted_code_missing_staging_rows ?? 0) + 1;
      continue;
    }
    acceptedCandidates.push(buildCandidate(itemCode, code.status, rows));
  }

  for (const [itemCode, rows] of rowsByCode.entries()) {
    if (acceptedCodes.has(itemCode)) continue;
    for (const row of rows) {
      const reason = rowRejectReason(row) ?? "not_accepted_by_collision_report";
      rejectedReasonCounts[reason] = (rejectedReasonCounts[reason] ?? 0) + 1;
    }
  }

  return {
    acceptedCandidates,
    blockedCollisionCodes: blockedCodes,
    blockers: [
      "active_aliases_still_require_manifest_evaluator_gate",
      "runtime_fuzzy_matching_disabled",
      "private_codes_are_chain_scoped_source_identity_only",
    ],
    rejectedReasonCounts,
  };
}

function buildCandidate(itemCode, acceptedStatus, rows) {
  const orderedRows = rows
    .slice()
    .sort((left, right) => left.store_code.localeCompare(right.store_code) || left.source_row_ref.localeCompare(right.source_row_ref));
  const preferredRow = orderedRows[0];
  const isGlobal = acceptedStatus === "accepted_global" || GLOBAL_CODE_KINDS.has(preferredRow.code_classification.barcodeKind);
  const sourceRows = orderedRows.map(sourceRowForCandidate);

  return {
    alias_strategy: isGlobal ? "inactive_barcode_global_alias" : "source_bound_canonical_only",
    barcode_kind: preferredRow.code_classification.barcodeKind,
    canonical_key: isGlobal ? `cp_rami_levy_global_${itemCode}` : `cp_rami_levy_private_${itemCode}`,
    canonical_name: preferredRow.item_name,
    identity_rule: isGlobal
      ? "rami_levy_accepted_global_barcode"
      : "rami_levy_accepted_chain_private_source_code",
    manufacturer_name: commonValue(orderedRows.map((row) => row.manufacturer_name)),
    normalized_name: preferredRow.normalized_name,
    quantity_unit: commonValue(orderedRows.map((row) => row.quantity_unit)),
    quantity_value: commonValue(orderedRows.map((row) => row.quantity_value)),
    source_item_code: itemCode,
    source_rows: sourceRows,
    unit_of_measure: commonValue(orderedRows.map((row) => row.unit_of_measure)),
    write_barcode_global_alias: isGlobal,
  };
}

function sourceRowForCandidate(row) {
  return {
    barcode_kind: row.code_classification.barcodeKind,
    chain_code: row.chain_code,
    chain_key: row.chain_key,
    item_price: row.item_price,
    manufacturer_name: row.manufacturer_name,
    normalized_source_item_name: row.normalized_name,
    price_update_date: row.price_update_date,
    quantity_unit: row.quantity_unit,
    quantity_value: row.quantity_value,
    source_file: row.source_file,
    source_item_code: row.item_code,
    source_item_name: row.item_name,
    source_row_ref: row.source_row_ref,
    snapshot_date: row.snapshot_date,
    store_code: row.store_code,
    store_ref: `store_rami_levy_${row.store_code}`,
    unit_of_measure: row.unit_of_measure,
    unit_price: row.unit_price,
  };
}

function rowRejectReason(row) {
  if (row.code_classification.isWeighted) return "weighted_internal_code";
  if (!Number.isFinite(Number(row.item_price)) || Number(row.item_price) < 0) return "invalid_item_price";
  if (!row.item_name || !row.normalized_name) return "missing_name";
  if (!row.store_code) return "missing_store_code";
  if (!row.item_code) return "missing_item_code";
  return null;
}

async function runImport(client, plan, input) {
  if (plan.acceptedCandidates.length === 0) {
    return {
      ...(await verifyImport(client, plan)),
      write_strategy: "no_new_candidates_verify_only",
    };
  }

  const snapshotId = await upsertImportSnapshot(client, plan, input);
  await runBulkRamiLevyFullCatalogImport(client, plan.acceptedCandidates, snapshotId);

  return {
    ...(await verifyImport(client, plan)),
    write_strategy: "bulk_server_side_upsert",
  };
}

async function runBulkRamiLevyFullCatalogImport(client, candidates, importSnapshotId) {
  await client.query(`
    CREATE OR REPLACE FUNCTION pg_temp.import_rami_levy_full_catalog(
      candidates jsonb,
      import_snapshot_id bigint,
      import_policy text,
      seed_alias_policy text
    ) RETURNS void
    LANGUAGE plpgsql
    AS $$
    DECLARE
      candidate record;
      source_row record;
      canonical_id bigint;
      imported_source_product_id bigint;
      imported_store_price_id bigint;
      imported_chain_id integer;
      imported_store_id integer;
      alias_count integer;
    BEGIN
      INSERT INTO chains (name, hebrew_name, chain_code)
      VALUES ('${RAMI_CHAIN_NAME}', '${RAMI_CHAIN_HEBREW_NAME}', '${RAMI_CHAIN_CODE}')
      ON CONFLICT (chain_code) DO UPDATE SET
        name = EXCLUDED.name,
        hebrew_name = EXCLUDED.hebrew_name,
        updated_at = now()
      RETURNING id INTO imported_chain_id;

      FOR candidate IN
        SELECT *
        FROM jsonb_to_recordset(candidates) AS candidate(
          alias_strategy text,
          barcode_kind text,
          canonical_key text,
          canonical_name text,
          identity_rule text,
          manufacturer_name text,
          normalized_name text,
          quantity_unit text,
          quantity_value numeric,
          source_item_code text,
          source_rows jsonb,
          unit_of_measure text,
          write_barcode_global_alias boolean
        )
      LOOP
        canonical_id := NULL;

        IF candidate.write_barcode_global_alias IS TRUE THEN
          SELECT count(*)::integer
          INTO alias_count
          FROM product_aliases
          WHERE normalized_alias = candidate.source_item_code
            AND alias_type = 'barcode'
            AND alias_creation_method = 'barcode_global';

          IF alias_count > 1 THEN
            RAISE EXCEPTION 'Duplicate barcode alias identity exists for %.', candidate.source_item_code;
          END IF;

          SELECT canonical_product_id
          INTO canonical_id
          FROM product_aliases
          WHERE normalized_alias = candidate.source_item_code
            AND alias_type = 'barcode'
            AND alias_creation_method = 'barcode_global'
          ORDER BY id ASC
          LIMIT 1;
        ELSE
          SELECT store_prices.canonical_product_id
          INTO canonical_id
          FROM source_products
          JOIN store_prices ON store_prices.source_product_id = source_products.id
          WHERE source_products.chain_id = imported_chain_id
            AND source_products.source_item_code = candidate.source_item_code
            AND source_products.raw->>'canonical_key' = candidate.canonical_key
          ORDER BY store_prices.imported_at DESC, store_prices.id DESC
          LIMIT 1;
        END IF;

        IF canonical_id IS NULL THEN
          INSERT INTO canonical_products
            (canonical_name, normalized_name, brand, manufacturer_name, category, quantity_value, quantity_unit, pack_count, review_status)
          VALUES
            (candidate.canonical_name, candidate.normalized_name, NULL, candidate.manufacturer_name, NULL, candidate.quantity_value, candidate.quantity_unit, NULL, 'needs_review')
          RETURNING id INTO canonical_id;
        END IF;

        IF candidate.write_barcode_global_alias IS TRUE AND alias_count = 0 THEN
          INSERT INTO product_aliases
            (canonical_product_id, source_product_id, alias_name, normalized_alias, alias_type, alias_creation_method, confidence, active, reasons, reviewed_at)
          VALUES (
            canonical_id,
            NULL,
            candidate.source_item_code,
            candidate.source_item_code,
            'barcode',
            'barcode_global',
            0,
            false,
            jsonb_build_object(
              'activation_blockers', jsonb_build_array(
                'active_aliases_require_manifest_evaluator_gate',
                'fuzzy_matching_disabled'
              ),
              'barcode_kind', candidate.barcode_kind,
              'import_policy', import_policy,
              'identity_rule', candidate.identity_rule,
              'private_code_alias_strategy', 'not_applicable_global_barcode',
              'seed_policy', seed_alias_policy
            ),
            NULL
          );
        END IF;

        FOR source_row IN
          SELECT *
          FROM jsonb_to_recordset(candidate.source_rows) AS source_row(
            barcode_kind text,
            chain_code text,
            chain_key text,
            item_price numeric,
            manufacturer_name text,
            normalized_source_item_name text,
            price_update_date date,
            quantity_unit text,
            quantity_value numeric,
            source_file text,
            source_item_code text,
            source_item_name text,
            source_row_ref text,
            snapshot_date date,
            store_code text,
            store_ref text,
            unit_of_measure text,
            unit_price numeric
          )
        LOOP
          INSERT INTO stores
            (chain_id, external_store_id, name, address, city, store_type, raw)
          VALUES (
            imported_chain_id,
            source_row.store_code,
            NULL,
            NULL,
            NULL,
            NULL,
            jsonb_build_object(
              'import_policy', import_policy,
              'metadata_status', 'official_metadata_missing',
              'store_ref', source_row.store_ref
            )
          )
          ON CONFLICT (chain_id, external_store_id) DO UPDATE SET
            raw = stores.raw || EXCLUDED.raw,
            updated_at = now()
          RETURNING id INTO imported_store_id;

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
            (
              imported_chain_id,
              source_row.source_item_code,
              source_row.source_item_name,
              source_row.normalized_source_item_name,
              source_row.manufacturer_name,
              NULL,
              NULL,
              source_row.quantity_value,
              source_row.quantity_unit,
              source_row.unit_of_measure,
              NULL,
              source_row.barcode_kind,
              false,
              source_row.snapshot_date,
              source_row.snapshot_date,
              jsonb_build_object(
                'canonical_key', candidate.canonical_key,
                'import_policy', import_policy,
                'identity_rule', candidate.identity_rule,
                'private_code_alias_strategy',
                  CASE
                    WHEN candidate.write_barcode_global_alias IS TRUE
                      THEN 'not_applicable_global_barcode'
                    ELSE 'source_bound_canonical_no_barcode_global_alias'
                  END,
                'price_update_date', source_row.price_update_date,
                'source_file', source_row.source_file,
                'source_row_ref', source_row.source_row_ref
              )
            )
          ON CONFLICT (chain_id, source_item_code) DO UPDATE SET
            source_item_name = EXCLUDED.source_item_name,
            normalized_name = EXCLUDED.normalized_name,
            manufacturer_name = EXCLUDED.manufacturer_name,
            quantity_value = EXCLUDED.quantity_value,
            quantity_unit = EXCLUDED.quantity_unit,
            unit_of_measure = EXCLUDED.unit_of_measure,
            barcode_kind = EXCLUDED.barcode_kind,
            is_weighted = false,
            first_snapshot_date = LEAST(source_products.first_snapshot_date, EXCLUDED.first_snapshot_date),
            last_snapshot_date = GREATEST(source_products.last_snapshot_date, EXCLUDED.last_snapshot_date),
            raw = EXCLUDED.raw,
            updated_at = now()
          RETURNING id INTO imported_source_product_id;

          INSERT INTO store_prices
            (store_id, source_product_id, canonical_product_id, import_snapshot_id, price, unit_price, price_update_date, snapshot_date, source)
          VALUES
            (imported_store_id, imported_source_product_id, canonical_id, import_snapshot_id, source_row.item_price, source_row.unit_price, source_row.price_update_date, source_row.snapshot_date, 'portal')
          ON CONFLICT (store_id, source_product_id, snapshot_date) DO UPDATE SET
            canonical_product_id = EXCLUDED.canonical_product_id,
            import_snapshot_id = EXCLUDED.import_snapshot_id,
            price = EXCLUDED.price,
            unit_price = EXCLUDED.unit_price,
            price_update_date = EXCLUDED.price_update_date,
            source = 'portal',
            imported_at = now()
          RETURNING id INTO imported_store_price_id;

          INSERT INTO effective_store_prices
            (
              store_price_id,
              store_id,
              source_product_id,
              canonical_product_id,
              price_import_snapshot_id,
              promo_import_snapshot_id,
              promo_staging_row_id,
              snapshot_date,
              regular_price,
              safe_promo_unit_price,
              safe_promo_min_qty,
              effective_price,
              effective_price_source,
              promo_status,
              reasons
            )
          VALUES
            (
              imported_store_price_id,
              imported_store_id,
              imported_source_product_id,
              canonical_id,
              import_snapshot_id,
              import_snapshot_id,
              NULL,
              source_row.snapshot_date,
              source_row.item_price,
              NULL,
              NULL,
              source_row.item_price,
              'regular_price',
              'regular_price',
              jsonb_build_object(
                'import_policy', import_policy,
                'promo_materialization', 'regular_price_only',
                'safe_effective_price', false
              )
            )
          ON CONFLICT (store_price_id, promo_import_snapshot_id) DO UPDATE SET
            store_id = EXCLUDED.store_id,
            source_product_id = EXCLUDED.source_product_id,
            canonical_product_id = EXCLUDED.canonical_product_id,
            price_import_snapshot_id = EXCLUDED.price_import_snapshot_id,
            snapshot_date = EXCLUDED.snapshot_date,
            regular_price = EXCLUDED.regular_price,
            safe_promo_unit_price = NULL,
            safe_promo_min_qty = NULL,
            effective_price = EXCLUDED.effective_price,
            effective_price_source = 'regular_price',
            promo_status = 'regular_price',
            reasons = EXCLUDED.reasons,
            updated_at = now();
        END LOOP;
      END LOOP;
    END;
    $$;
  `);

  await client.query(
    "SELECT pg_temp.import_rami_levy_full_catalog($1::jsonb, $2, $3, $4)",
    [JSON.stringify(candidates), importSnapshotId, IMPORT_POLICY, SEED_ALIAS_POLICY],
  );
}

async function upsertImportSnapshot(client, plan, input) {
  const snapshotDate = maxDate(plan.acceptedCandidates.flatMap((candidate) => candidate.source_rows.map((row) => row.snapshot_date)));
  const sourceMetadata = {
    collision_report_ref: input.collisionReportRef,
    collision_report_sha256: input.collisionReportSha256,
    import_policy: IMPORT_POLICY,
    input_ref: input.inputRef,
    input_sha256: input.inputSha256,
    rami_levy_full_catalog_import_id: importId(input),
  };
  const rowCounts = {
    accepted_candidates: plan.acceptedCandidates.length,
    accepted_source_rows: sourceRowCount(plan.acceptedCandidates),
    accepted_store_prices: sourceRowCount(plan.acceptedCandidates),
    blocked_collision_codes: plan.blockedCollisionCodes.length,
  };

  const existing = await client.query(
    `
      SELECT id
      FROM import_snapshots
      WHERE source = 'portal'
        AND source_metadata->>'rami_levy_full_catalog_import_id' = $1
      ORDER BY id ASC
    `,
    [importId(input)],
  );
  assert(existing.rowCount <= 1, "Duplicate Rami Levy full catalog import snapshot found.");

  if (existing.rowCount === 0) {
    const inserted = await client.query(
      `
        INSERT INTO import_snapshots
          (source, snapshot_date, completed_at, status, chains, row_counts, warnings, source_metadata)
        VALUES ('portal', $1, now(), 'completed', $2, $3::jsonb, $4::jsonb, $5::jsonb)
        RETURNING id
      `,
      [
        snapshotDate,
        [RAMI_CHAIN_KEY],
        JSON.stringify(rowCounts),
        JSON.stringify(plan.blockers),
        JSON.stringify(sourceMetadata),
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
      snapshotDate,
      [RAMI_CHAIN_KEY],
      JSON.stringify(rowCounts),
      JSON.stringify(plan.blockers),
      JSON.stringify(sourceMetadata),
      id,
    ],
  );
  return id;
}

async function verifyImport(client, plan) {
  const sourceTargets = plan.acceptedCandidates.flatMap((candidate) =>
    candidate.source_rows.map((row) => ({
      canonical_key: candidate.canonical_key,
      source_item_code: row.source_item_code,
      store_code: row.store_code,
    })),
  );
  const aliasTargets = plan.acceptedCandidates
    .filter((candidate) => candidate.write_barcode_global_alias)
    .map((candidate) => candidate.source_item_code);
  const privateAliasTargets = plan.acceptedCandidates
    .filter((candidate) => !candidate.write_barcode_global_alias)
    .map((candidate) => candidate.source_item_code);

  const result = await client.query(
    `
      WITH source_targets AS (
        SELECT *
        FROM jsonb_to_recordset($1::jsonb) AS target(
          canonical_key text,
          source_item_code text,
          store_code text
        )
      ),
      resolved AS (
        SELECT
          source_targets.source_item_code,
          source_targets.store_code,
          source_products.id AS source_product_id,
          store_prices.id AS store_price_id,
          effective_store_prices.id AS effective_store_price_id
        FROM source_targets
        JOIN chains ON chains.chain_code = $2
        LEFT JOIN source_products
          ON source_products.chain_id = chains.id
         AND source_products.source_item_code = source_targets.source_item_code
         AND source_products.raw->>'canonical_key' = source_targets.canonical_key
        LEFT JOIN stores
          ON stores.chain_id = chains.id
         AND stores.external_store_id = source_targets.store_code
        LEFT JOIN store_prices
          ON store_prices.source_product_id = source_products.id
         AND store_prices.store_id = stores.id
        LEFT JOIN effective_store_prices
          ON effective_store_prices.store_price_id = store_prices.id
         AND effective_store_prices.promo_status = 'regular_price'
      )
      SELECT
        count(source_product_id)::int AS source_products,
        count(store_price_id)::int AS store_prices,
        count(effective_store_price_id)::int AS regular_effective_store_prices,
        coalesce(jsonb_agg(concat(store_code, ':', source_item_code)) FILTER (WHERE source_product_id IS NULL), '[]'::jsonb) AS missing_sources,
        coalesce(jsonb_agg(concat(store_code, ':', source_item_code)) FILTER (WHERE store_price_id IS NULL), '[]'::jsonb) AS missing_prices,
        coalesce(jsonb_agg(concat(store_code, ':', source_item_code)) FILTER (WHERE effective_store_price_id IS NULL), '[]'::jsonb) AS missing_effective_prices
      FROM resolved
    `,
    [JSON.stringify(sourceTargets), RAMI_CHAIN_CODE],
  );
  const counts = result.rows[0];
  assert((counts.missing_sources ?? []).length === 0, `Missing Rami source rows: ${(counts.missing_sources ?? []).join(", ")}.`);
  assert((counts.missing_prices ?? []).length === 0, `Missing Rami store prices: ${(counts.missing_prices ?? []).join(", ")}.`);
  assert(
    (counts.missing_effective_prices ?? []).length === 0,
    `Missing Rami regular effective prices: ${(counts.missing_effective_prices ?? []).join(", ")}.`,
  );

  const aliasResult = await client.query(
    `
      SELECT
        count(*) FILTER (WHERE normalized_alias = ANY($1::text[]))::int AS global_aliases,
        count(*) FILTER (WHERE normalized_alias = ANY($2::text[]))::int AS private_barcode_global_aliases
      FROM product_aliases
      WHERE alias_type = 'barcode'
        AND alias_creation_method = 'barcode_global'
    `,
    [aliasTargets, privateAliasTargets],
  );
  const aliasCounts = aliasResult.rows[0];
  assert(
    aliasCounts.private_barcode_global_aliases === 0,
    "Rami private source codes must not be written as barcode_global aliases.",
  );

  return {
    global_barcode_aliases: aliasCounts.global_aliases,
    private_barcode_global_aliases: aliasCounts.private_barcode_global_aliases,
    regular_effective_store_prices: counts.regular_effective_store_prices,
    source_products: counts.source_products,
    store_prices: counts.store_prices,
  };
}

function buildResult({ databaseCounts, input, mode, options, plan }) {
  const fullDetail = options.reportDetail === "full";
  const wroteTruthRows = mode === "write" && databaseCounts?.write_strategy === "bulk_server_side_upsert";
  const acceptedGlobal = plan.acceptedCandidates.filter((candidate) => candidate.write_barcode_global_alias).length;
  const acceptedPrivate = plan.acceptedCandidates.length - acceptedGlobal;

  return {
    artifactKind: "rami_levy_full_catalog_import_report",
    artifactVersion: "1.0",
    capabilityFlags: {
      activeAliasesWritten: false,
      aliasActivationAllowed: false,
      canonicalProductsWritten: wroteTruthRows,
      fuzzyMatchingAllowed: false,
      liveProofPromoted: false,
      privateCodesWrittenAsBarcodeGlobalAliases: false,
      sourceProductsWritten: wroteTruthRows,
      storePricesWritten: wroteTruthRows,
    },
    counts: {
      accepted_candidates: plan.acceptedCandidates.length,
      accepted_chain_private_codes: acceptedPrivate,
      accepted_global_codes: acceptedGlobal,
      accepted_source_rows: sourceRowCount(plan.acceptedCandidates),
      accepted_store_prices: sourceRowCount(plan.acceptedCandidates),
      blocked_collision_codes: plan.blockedCollisionCodes.length,
      rejected_rows: Object.values(plan.rejectedReasonCounts).reduce((sum, count) => sum + count, 0),
    },
    databaseCounts,
    generatedAt: new Date().toISOString(),
    inputRefs: {
      collision_report_ref: input.collisionReportRef,
      input_ref: input.inputRef,
      input_type: input.mode,
    },
    mode,
    policy: {
      chain_key: RAMI_CHAIN_KEY,
      customer_facing_cheaper_claims_enabled: false,
      fuzzy_matching_enabled: false,
      import_policy: IMPORT_POLICY,
      private_code_alias_strategy: "source_bound_canonical_no_barcode_global_alias",
      promo_status_for_regular_rows: "regular_price",
    },
    rejectedReasonCounts: plan.rejectedReasonCounts,
    reportDetail: options.reportDetail,
    ...(fullDetail
      ? {
          acceptedCandidates: plan.acceptedCandidates,
          blockedCollisionCodes: plan.blockedCollisionCodes,
        }
      : {
          acceptedCandidatesSample: plan.acceptedCandidates.slice(0, SAMPLE_LIMIT),
          blockedCollisionCodesSample: plan.blockedCollisionCodes.slice(0, SAMPLE_LIMIT),
        }),
    status:
      mode === "dry-run"
        ? "dry_run_valid"
        : mode === "verify-only"
          ? "verification_completed"
          : "write_completed",
  };
}

function normalizeStagingRows(rows, snapshotDate = null) {
  return rows.map((row, index) => {
    const raw = isRecord(row.raw) ? row.raw : {};
    const sourceFile = nullableString(row.source_file);
    const sourceFileSnapshotDate = snapshotDateFromPriceFullFileName(sourceFile);
    const codeClassification = isRecord(row.code_classification)
      ? row.code_classification
      : isRecord(raw.code_classification)
        ? raw.code_classification
        : {};
    return {
      chain_code: nullableString(row.chain_code) ?? RAMI_CHAIN_CODE,
      chain_key: nullableString(row.chain_key) ?? RAMI_CHAIN_KEY,
      code_classification: {
        barcodeKind: nullableString(codeClassification.barcodeKind) ?? "unknown",
        isGlobalBarcode: codeClassification.isGlobalBarcode === true,
        isWeighted: codeClassification.isWeighted === true,
      },
      item_code: nullableString(row.item_code) ?? "",
      item_name: nullableString(row.item_name) ?? "",
      item_price: nullableNumber(row.item_price),
      manufacturer_name: nullableString(row.manufacturer_name),
      normalized_name: nullableString(row.normalized_name) ?? nullableString(raw.normalized_name) ?? nullableString(row.item_name) ?? "",
      price_update_date: nullableString(row.price_update_date),
      quantity_unit: nullableString(row.quantity_unit),
      quantity_value: nullableNumber(row.quantity_value),
      snapshot_date:
        nullableString(row.snapshot_date) ??
        sourceFileSnapshotDate ??
        nullableString(raw.snapshot_date) ??
        nullableString(snapshotDate),
      source_file: sourceFile,
      source_row_ref:
        nullableString(row.source_row_ref) ??
        `${sourceFile ?? "staging_price_rows"}#${nullableString(row.store_code) ?? "unknown"}:${nullableString(row.item_code) ?? index}`,
      store_code: nullableString(row.store_code) ?? "",
      unit_of_measure: nullableString(row.unit_of_measure) ?? nullableString(raw.unit_of_measure),
      unit_price: nullableNumber(row.unit_price),
    };
  });
}

function snapshotDateFromPriceFullFileName(fileName) {
  const basename = nullableString(fileName) ? path.basename(fileName) : "";
  const match = basename.match(/(?:^|[-_])([12][0-9]{7})(?:[0-9]{0,6})?(?=\.|[-_])/u);
  if (!match) return null;
  return compactDateToIso(match[1]);
}

function compactDateToIso(value) {
  const year = Number(value.slice(0, 4));
  const month = Number(value.slice(4, 6));
  const day = Number(value.slice(6, 8));
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return `${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6, 8)}`;
}

async function configureDatabaseSession(client) {
  await client.query("SET statement_timeout = '10min'");
}

async function acquireImportLock(client) {
  const result = await client.query("SELECT pg_try_advisory_xact_lock($1, $2) AS acquired", [
    IMPORT_LOCK_NAMESPACE,
    IMPORT_LOCK_KEY,
  ]);
  assert(result.rows[0]?.acquired === true, "Another Rami Levy full catalog import is already running.");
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
      "Set TEST_DATABASE_URL or DATABASE_URL before running Rami Levy full catalog import write/verify mode.",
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

function groupBy(values, keyFn) {
  const groups = new Map();
  for (const value of values) {
    const key = keyFn(value);
    const group = groups.get(key) ?? [];
    group.push(value);
    groups.set(key, group);
  }
  return groups;
}

function commonValue(values) {
  const unique = [...new Set(values.filter((value) => value !== null && value !== undefined && value !== ""))];
  return unique.length === 1 ? unique[0] : null;
}

function sourceRowCount(candidates) {
  return candidates.reduce((sum, candidate) => sum + candidate.source_rows.length, 0);
}

function maxDate(values) {
  const dates = values.filter(Boolean).sort();
  assert(dates.length > 0, "Cannot import Rami Levy full catalog without a snapshot date.");
  return dates.at(-1);
}

function importId(input) {
  return sha256(
    JSON.stringify({
      collisionReportSha256: input.collisionReportSha256,
      inputRef: input.inputRef,
      inputSha256: input.inputSha256,
      policy: IMPORT_POLICY,
      snapshot: input.snapshot,
    }),
  );
}

function nullableNumber(value) {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function nullableString(value) {
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  return text.length > 0 ? text : null;
}

function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function sha256(text) {
  return createHash("sha256").update(text).digest("hex");
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function printHelp() {
  console.log(`Usage: node scripts/db/import-rami-levy-full-catalog.mjs --collision-report FILE [options]

Options:
  --fixture PATH             Run against stagingRows fixture instead of Postgres.
  --collision-report PATH    Required pre-import collision report.
  --snapshot-id ID           Completed staging snapshot to inspect. Defaults to latest Rami portal snapshot.
  --write                    Write canonical/source/store/effective-price rows.
  --verify-only              Verify previously written rows.
  --report-detail full       Include full accepted candidate details.
`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  });
}

export const __testExports = {
  buildImportPlan,
  loadSnapshot,
  loadStagingRows,
  normalizeStagingRows,
  runBulkRamiLevyFullCatalogImport,
  verifyImport,
};
