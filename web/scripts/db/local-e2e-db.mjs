#!/usr/bin/env node
import pg from "pg";

const { Client } = pg;

const DEFAULT_LOCAL_E2E_DATABASE_URL =
  "postgresql:///meital_runtime_candidate_e2e_20260619_2008";

function parseArgs(argv) {
  const options = {
    databaseUrl:
      process.env.MEITAL_LOCAL_E2E_DATABASE_URL ||
      process.env.DATABASE_URL ||
      DEFAULT_LOCAL_E2E_DATABASE_URL,
    format: "json",
    printEnvOnly: false,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--") continue;

    if (arg === "--database-url") {
      options.databaseUrl = requireNextArg(argv, index, arg);
      index += 1;
      continue;
    }

    if (arg === "--format=json" || arg === "--format") {
      if (arg === "--format") {
        const value = requireNextArg(argv, index, arg);
        if (value !== "json") throw new Error(`Unsupported --format value: ${value}`);
        index += 1;
      }
      continue;
    }

    if (arg === "--print-env") {
      options.printEnvOnly = true;
      continue;
    }

    if (arg === "--help" || arg === "-h") {
      printHelp();
      process.exit(0);
    }

    throw new Error(`Unsupported argument: ${arg}`);
  }

  return options;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.printEnvOnly) {
    printJson(buildReport({ databaseUrl: options.databaseUrl, status: "env_only" }));
    return;
  }

  const client = new Client({ connectionString: options.databaseUrl });
  await client.connect();
  try {
    const counts = await loadCounts(client);
    printJson(buildReport({ counts, databaseUrl: options.databaseUrl, status: "ready" }));
  } finally {
    await client.end();
  }
}

async function loadCounts(client) {
  const result = await client.query(`
    select 'chains' as key, count(*)::integer as count from chains
    union all select 'stores', count(*)::integer from stores
    union all select 'canonicalProducts', count(*)::integer from canonical_products
    union all select 'sourceProducts', count(*)::integer from source_products
    union all select 'storePrices', count(*)::integer from store_prices
  `);
  return Object.fromEntries(result.rows.map((row) => [row.key, Number(row.count)]));
}

function buildReport({ counts = null, databaseUrl, status }) {
  const blockers = [];
  if (counts) {
    for (const key of [
      "chains",
      "stores",
      "canonicalProducts",
      "sourceProducts",
      "storePrices",
    ]) {
      if (!Number.isInteger(counts[key]) || counts[key] <= 0) {
        blockers.push(`${key}_missing_from_local_e2e_database`);
      }
    }
  }

  return {
    artifact: "local_e2e_db_access_path",
    artifact_version: "1.0",
    status: blockers.length > 0 ? "blocked" : status,
    database_ref: sanitizeDatabaseUrl(databaseUrl),
    output_sanitized: true,
    recommended_env: {
      DATABASE_URL: sanitizeDatabaseUrl(databaseUrl),
      ENABLE_TEST_ONLY_GOOGLE_VISION_OCR: "true",
      NEXT_PUBLIC_ENABLE_MOCKS: "false",
      OCR_GOOGLE_VISION_TEST_ONLY_ENABLE_EXECUTION: "true",
      RUNTIME_CANDIDATE_GUARDRAIL_ACCEPTED: "true",
      RUNTIME_CANDIDATE_MATCHING_ENABLED: "true",
      OCR_NAME_ONLY_RUNTIME_FEED_ENABLED: "true",
    },
    counts,
    blockers,
  };
}

function sanitizeDatabaseUrl(value) {
  try {
    const url = new URL(value);
    if (url.password) url.password = "***";
    return url.toString();
  } catch {
    return value.includes("@") ? value.replace(/:\/\/([^:@]+):[^@]+@/, "://$1:***@") : value;
  }
}

function printJson(value) {
  process.stdout.write(`${JSON.stringify(value, null, 2)}\n`);
}

function printHelp() {
  process.stdout.write(`Usage: node scripts/db/local-e2e-db.mjs [--database-url URL] [--print-env] [--format=json]\n`);
}

function requireNextArg(argv, index, flagName) {
  const value = argv[index + 1];
  if (!value || value.startsWith("--")) {
    throw new Error(`${flagName} requires a value.`);
  }
  return value;
}

main().catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(1);
});
