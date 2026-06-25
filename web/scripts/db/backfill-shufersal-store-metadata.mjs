#!/usr/bin/env node

import { readFile } from "node:fs/promises";
import path from "node:path";
import pg from "pg";

const { Client } = pg;

const SHUFERSAL_CHAIN_CODE = "7290027600007";
const SHUFERSAL_LISTING_URL =
  "https://prices.shufersal.co.il/FileObject/UpdateCategory?catID=2";
const DEFAULT_NETWORK_TIMEOUT_MS = 45_000;
const REPORT_SAMPLE_LIMIT = 25;
const IMPORT_POLICY = "shufersal_store_metadata_backfill_2026_06_25";

const BRANCH_PREFIXES = [
  "יש חסד",
  "שערי רווחה",
  "המפיץ סיטונאות",
  "שופרסל דיל",
  "אקספרס",
  "שופרסל",
  "שלי",
  "דיל",
];

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const portalResult = await loadPortalStores(options);
  const input = {
    options,
    portalPageCount: portalResult.portalPageCount,
    portalStores: portalResult.records,
  };

  if (options.write || options.verifyOnly) {
    const client = createClient();
    await client.connect();
    try {
      const databaseStores = await loadExistingStores(client);
      const plan = buildUpdatePlan({ databaseStores, portalStores: input.portalStores });

      if (options.verifyOnly) {
        const report = buildReport({
          databaseResult: verifyPlan(plan),
          input,
          mode: "verify-only",
          plan,
        });
        process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
        if (report.status !== "verify_valid") process.exitCode = 1;
        return;
      }

      await client.query("BEGIN");
      try {
        const databaseResult = await applyUpdates(client, plan);
        await client.query("COMMIT");
        process.stdout.write(
          `${JSON.stringify(buildReport({ databaseResult, input, mode: "write", plan }), null, 2)}\n`,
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
    `${JSON.stringify(buildReport({ databaseResult: null, input, mode: "dry-run", plan: null }), null, 2)}\n`,
  );
}

function parseArgs(args) {
  const options = {
    listingHtmlPath: null,
    maxPages: null,
    networkTimeoutMs: DEFAULT_NETWORK_TIMEOUT_MS,
    reportDetail: "summary",
    storeIds: [],
    verifyOnly: false,
    write: false,
  };

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--") continue;

    if (arg === "--listing-html") {
      options.listingHtmlPath = path.resolve(requireNextArg(args, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--store-id") {
      const storeId = normalizeStoreId(requireNextArg(args, index, arg));
      assert(storeId, `${arg} requires a numeric Shufersal store id.`);
      options.storeIds.push(storeId);
      index += 1;
      continue;
    }

    if (arg === "--max-pages") {
      const value = Number(requireNextArg(args, index, arg));
      assert(Number.isInteger(value) && value > 0, `Unsupported --max-pages value: ${args[index + 1]}`);
      options.maxPages = value;
      index += 1;
      continue;
    }

    if (arg === "--network-timeout-ms") {
      const value = Number(requireNextArg(args, index, arg));
      assert(
        Number.isInteger(value) && value > 0,
        `Unsupported --network-timeout-ms value: ${args[index + 1]}`,
      );
      options.networkTimeoutMs = value;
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

  assert(!(options.write && options.verifyOnly), "Use only one of --write or --verify-only.");
  return options;
}

function requireNextArg(args, index, flag) {
  const value = args[index + 1];
  if (!value || value.startsWith("--")) {
    throw new Error(`${flag} requires a value.`);
  }
  return value;
}

async function loadPortalStores(options) {
  const htmlPages = options.listingHtmlPath
    ? [await readFile(options.listingHtmlPath, "utf8")]
    : await fetchPortalListingPages(options);
  const records = htmlPages.flatMap((html) => parsePortalListingHtml(html));
  const filtered = options.storeIds.length > 0
    ? records.filter((record) => options.storeIds.includes(record.externalStoreId))
    : records;

  return {
    portalPageCount: Math.max(...htmlPages.map(maxPageFromHtml), 1),
    records: dedupePortalStores(filtered),
  };
}

async function fetchPortalListingPages(options) {
  if (options.storeIds.length > 0) {
    const pages = [];
    for (const storeId of options.storeIds) {
      pages.push(await fetchText(listingUrl({ page: 1, storeId }), options.networkTimeoutMs));
    }
    return pages;
  }

  const firstPage = await fetchText(listingUrl({ page: 1 }), options.networkTimeoutMs);
  const maxPage = Math.min(options.maxPages ?? maxPageFromHtml(firstPage), maxPageFromHtml(firstPage));
  const pages = [firstPage];
  for (let page = 2; page <= maxPage; page += 1) {
    pages.push(await fetchText(listingUrl({ page }), options.networkTimeoutMs));
  }
  return pages;
}

function listingUrl({ page, storeId = null }) {
  const url = new URL(SHUFERSAL_LISTING_URL);
  url.searchParams.set("page", String(page));
  if (storeId) url.searchParams.set("storeId", storeId);
  return url.toString();
}

function parsePortalListingHtml(html) {
  const records = [];
  for (const rowMatch of html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/giu)) {
    const cells = [...rowMatch[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/giu)].map((match) =>
      textFromHtml(match[1]),
    );
    if (cells.length < 7) continue;

    const category = cells[4].toLowerCase();
    const branchCell = cells[5];
    const fileBaseName = cells[6];
    if (category !== "pricefull" || !fileBaseName.startsWith(`PriceFull${SHUFERSAL_CHAIN_CODE}`)) {
      continue;
    }

    const branch = parseBranchCell(branchCell);
    const fileStoreId = storeIdFromPriceFileName(fileBaseName);
    if (!branch.storeId || !fileStoreId || branch.storeId !== fileStoreId) continue;

    records.push({
      ...metadataFromBranchLabel(branch.label),
      externalStoreId: branch.storeId,
      fileBaseName,
      portalBranchLabel: branch.label,
      portalUpdatedAt: cells[1] || null,
      rawBranchCell: branchCell,
    });
  }
  return records;
}

function parseBranchCell(value) {
  const match = value.match(/^([0-9]+)\s*-\s*(.+)$/u);
  return {
    label: normalizeWhitespace(match ? match[2] : value),
    storeId: match ? normalizeStoreId(match[1]) : null,
  };
}

function metadataFromBranchLabel(label) {
  const normalized = normalizeBranchLabel(label);
  const [leftPart, ...restParts] = normalized.split(/\s+-\s+/u);
  const address = normalizeNullable(restParts.join(" - "));
  const prefix = BRANCH_PREFIXES.find((candidate) => leftPart.startsWith(`${candidate} `) || leftPart === candidate);

  if (!prefix) {
    return {
      address,
      city: null,
      name: `שופרסל ${normalized}`,
      subChainName: null,
    };
  }

  const city = normalizeNullable(leftPart.slice(prefix.length));
  return {
    address,
    city,
    name: normalizeWhitespace(["שופרסל", prefix, address].filter(Boolean).join(" ")),
    subChainName: prefix,
  };
}

function normalizeBranchLabel(value) {
  return normalizeWhitespace(value)
    .replace(/\s*-\s*/gu, " - ")
    .replace(/\s+/gu, " ")
    .trim();
}

function dedupePortalStores(records) {
  const byStoreId = new Map();
  for (const record of records) {
    const existing = byStoreId.get(record.externalStoreId);
    if (!existing || record.fileBaseName.localeCompare(existing.fileBaseName) > 0) {
      byStoreId.set(record.externalStoreId, record);
    }
  }
  return [...byStoreId.values()].sort((left, right) =>
    Number(left.externalStoreId) - Number(right.externalStoreId),
  );
}

function buildUpdatePlan({ databaseStores, portalStores }) {
  const databaseByStoreId = new Map(databaseStores.map((store) => [store.externalStoreId, store]));
  const portalByStoreId = new Map(portalStores.map((store) => [store.externalStoreId, store]));
  const targets = [];
  const missingDatabaseStores = [];

  for (const portalStore of portalStores) {
    const databaseStore = databaseByStoreId.get(portalStore.externalStoreId);
    if (!databaseStore) {
      missingDatabaseStores.push(portalStore);
      continue;
    }

    const next = {
      address: portalStore.address,
      city: portalStore.city,
      name: portalStore.name,
    };
    targets.push({
      changes: changedFields(databaseStore, next),
      current: databaseStore,
      next,
      portal: portalStore,
    });
  }

  return {
    missingDatabaseStores,
    missingPortalStores: databaseStores.filter((store) => !portalByStoreId.has(store.externalStoreId)),
    targets,
  };
}

function changedFields(current, next) {
  const fields = [];
  for (const key of ["name", "city", "address"]) {
    if ((current[key] ?? null) !== (next[key] ?? null)) fields.push(key);
  }
  return fields;
}

async function loadExistingStores(client) {
  const result = await client.query(
    `
      SELECT
        stores.id,
        stores.external_store_id,
        stores.name,
        stores.city,
        stores.address,
        stores.raw
      FROM stores
      JOIN chains ON chains.id = stores.chain_id
      WHERE chains.chain_code = $1
      ORDER BY stores.external_store_id ASC
    `,
    [SHUFERSAL_CHAIN_CODE],
  );

  return result.rows.map((row) => ({
    address: normalizeNullable(row.address),
    city: normalizeNullable(row.city),
    externalStoreId: normalizeStoreId(row.external_store_id),
    id: row.id,
    name: normalizeNullable(row.name),
    raw: row.raw ?? {},
  }));
}

async function applyUpdates(client, plan) {
  const changedTargets = plan.targets.filter((target) => target.changes.length > 0);
  for (const target of changedTargets) {
    await client.query(
      `
        UPDATE stores
        SET
          name = $1,
          city = $2,
          address = $3,
          raw = COALESCE(raw, '{}'::jsonb) || $4::jsonb,
          updated_at = now()
        WHERE id = $5
      `,
      [
        target.next.name,
        target.next.city,
        target.next.address,
        JSON.stringify({
          shufersal_store_metadata: {
            backfill_policy: IMPORT_POLICY,
            branch_label: target.portal.portalBranchLabel,
            file_name: target.portal.fileBaseName,
            portal_updated_at: target.portal.portalUpdatedAt,
            source: SHUFERSAL_LISTING_URL,
            sub_chain_name: target.portal.subChainName,
          },
        }),
        target.current.id,
      ],
    );
  }

  return {
    changedStores: changedTargets.length,
    matchedStores: plan.targets.length,
    missingDatabaseStores: plan.missingDatabaseStores.length,
    missingPortalStores: plan.missingPortalStores.length,
  };
}

function verifyPlan(plan) {
  const changedStores = plan.targets.filter((target) => target.changes.length > 0).length;
  return {
    changedStores,
    matchedStores: plan.targets.length,
    missingDatabaseStores: plan.missingDatabaseStores.length,
    missingPortalStores: plan.missingPortalStores.length,
  };
}

function buildReport({ databaseResult, input, mode, plan }) {
  const writeMode = mode === "write";
  const verifyMode = mode === "verify-only";
  const counts = {
    parsedPortalStores: input.portalStores.length,
    ...(plan
      ? {
          matchedStores: plan.targets.length,
          missingDatabaseStores: plan.missingDatabaseStores.length,
          missingPortalStores: plan.missingPortalStores.length,
          storesWithChanges: plan.targets.filter((target) => target.changes.length > 0).length,
        }
      : {}),
    detectedPortalPages: input.portalPageCount,
    ...(databaseResult
      ? {
          changedStores: databaseResult.changedStores,
        }
      : {}),
  };
  const status = writeMode
    ? "write_complete"
    : verifyMode
      ? databaseResult.changedStores === 0
        ? "verify_valid"
        : "verify_out_of_date"
      : "dry_run_valid";

  const report = {
    artifactKind: "shufersal_store_metadata_backfill_report",
    capabilityFlags: {
      liveProofPromoted: false,
      storeMetadataWritten: writeMode,
    },
    counts,
    inputRefs: {
      listing_html: input.options.listingHtmlPath,
      portal_url: input.options.listingHtmlPath ? null : SHUFERSAL_LISTING_URL,
      store_ids: input.options.storeIds,
    },
    mode,
    policy: {
      data_source: "prices.shufersal.co.il branch listing",
      updates_existing_stores_only: true,
    },
    status,
  };

  if (input.options.reportDetail === "full") {
    report.portalStores = input.portalStores;
    if (plan) {
      report.updateTargets = plan.targets.slice(0, REPORT_SAMPLE_LIMIT).map((target) => ({
        changes: target.changes,
        current: {
          address: target.current.address,
          city: target.current.city,
          externalStoreId: target.current.externalStoreId,
          name: target.current.name,
        },
        next: target.next,
        portalBranchLabel: target.portal.portalBranchLabel,
      }));
      report.missingDatabaseStores = plan.missingDatabaseStores.slice(0, REPORT_SAMPLE_LIMIT);
      report.missingPortalStores = plan.missingPortalStores.slice(0, REPORT_SAMPLE_LIMIT);
    }
  } else {
    report.portalStoresSample = input.portalStores.slice(0, REPORT_SAMPLE_LIMIT);
  }

  return report;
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
      "Set TEST_DATABASE_URL or DATABASE_URL before running Shufersal store metadata write/verify mode.",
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

function storeIdFromPriceFileName(fileName) {
  const match = fileName.match(/^PriceFull7290027600007-[0-9]+-([0-9]+)-/u);
  return match ? normalizeStoreId(match[1]) : null;
}

function maxPageFromHtml(html) {
  const pages = [...html.matchAll(/(?:[?&]|&amp;)page=([0-9]+)/giu)]
    .map((match) => Number(match[1]))
    .filter((value) => Number.isInteger(value) && value > 0);
  return pages.length > 0 ? Math.max(...pages) : 1;
}

function textFromHtml(html) {
  return normalizeWhitespace(
    decodeHtmlEntities(
      html
        .replace(/<script\b[\s\S]*?<\/script>/giu, " ")
        .replace(/<style\b[\s\S]*?<\/style>/giu, " ")
        .replace(/<[^>]+>/gu, " "),
    ),
  );
}

function decodeHtmlEntities(value) {
  return value
    .replace(/&amp;/gu, "&")
    .replace(/&quot;/gu, "\"")
    .replace(/&#39;/gu, "'")
    .replace(/&lt;/gu, "<")
    .replace(/&gt;/gu, ">")
    .replace(/&#(\d+);/gu, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/giu, (_, code) => String.fromCodePoint(Number.parseInt(code, 16)));
}

function normalizeStoreId(value) {
  const digits = String(value ?? "").replace(/\D/gu, "");
  return digits.length > 0 ? String(Number(digits)) : null;
}

function normalizeNullable(value) {
  const normalized = normalizeWhitespace(value ?? "");
  return normalized.length > 0 ? normalized : null;
}

function normalizeWhitespace(value) {
  return String(value ?? "").replace(/\s+/gu, " ").trim();
}

async function fetchText(url, timeoutMs) {
  const response = await fetchWithTimeout(url, timeoutMs);
  assert(response.ok, `HTTP ${response.status} while fetching ${url}.`);
  return response.text();
}

async function fetchWithTimeout(url, timeoutMs) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timeout);
  }
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function printHelp() {
  process.stdout.write(`Usage: node scripts/db/backfill-shufersal-store-metadata.mjs [options]

Backfills existing Shufersal stores.name/city/address from prices.shufersal.co.il branch listings.

Options:
  --listing-html PATH       Parse a saved listing HTML fixture instead of fetching the portal.
  --store-id ID             Limit portal fetch/report to one store id. Repeatable.
  --max-pages N             Limit unfiltered portal pagination.
  --network-timeout-ms N    Network timeout in milliseconds. Default: ${DEFAULT_NETWORK_TIMEOUT_MS}
  --report-detail MODE      summary or full. Default: summary.
  --write                   Update existing stores rows.
  --verify-only             Exit non-zero if matching DB rows are out of date.
  -h, --help                Show this help.
`);
}

main().catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(1);
});
