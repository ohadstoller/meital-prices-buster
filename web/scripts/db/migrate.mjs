import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const { Client } = pg;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WEB_ROOT = path.resolve(__dirname, "../..");
const MIGRATIONS_DIR = path.join(WEB_ROOT, "db/migrations");
const LEDGER_TABLE = "schema_migrations";
const MIGRATION_LOCK_NAMESPACE = 539062602;
const MIGRATION_LOCK_KEY = 1;

const command = process.argv[2] ?? "status";

function databaseUrl({ testOnly = false } = {}) {
  const url = testOnly ? process.env.TEST_DATABASE_URL : process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL;

  if (!url) {
    throw new Error(
      testOnly
        ? "Set TEST_DATABASE_URL before resetting. Reset never falls back to DATABASE_URL."
        : "Set TEST_DATABASE_URL or DATABASE_URL before running database migrations.",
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

function createClient(options = {}) {
  return new Client({
    connectionString: databaseUrl(options),
    ssl: pgSslConfig(),
  });
}

function checksum(contents) {
  return createHash("sha256").update(contents).digest("hex");
}

function migrationId(filename) {
  return filename.replace(/\.sql$/u, "");
}

async function readMigrations() {
  const filenames = (await readdir(MIGRATIONS_DIR))
    .filter((filename) => /^\d+_.+\.sql$/u.test(filename))
    .sort();

  const seen = new Set();
  const migrations = [];

  for (const filename of filenames) {
    const id = migrationId(filename);
    if (seen.has(id)) {
      throw new Error(`Duplicate migration id: ${id}`);
    }
    seen.add(id);

    const filePath = path.join(MIGRATIONS_DIR, filename);
    const sql = await readFile(filePath, "utf8");
    migrations.push({ id, filename, filePath, sql, checksum: checksum(sql) });
  }

  return migrations;
}

async function ensureLedger(client) {
  await client.query(`
    CREATE TABLE IF NOT EXISTS ${LEDGER_TABLE} (
      id         TEXT PRIMARY KEY,
      checksum   CHAR(64) NOT NULL,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `);
}

async function configureDatabaseSession(client) {
  await client.query("SET lock_timeout = '10s'");
  await client.query("SET statement_timeout = '5min'");
}

async function acquireMigrationLock(client) {
  await client.query("SELECT pg_advisory_lock($1, $2)", [MIGRATION_LOCK_NAMESPACE, MIGRATION_LOCK_KEY]);
}

async function releaseMigrationLock(client) {
  await client.query("SELECT pg_advisory_unlock($1, $2)", [MIGRATION_LOCK_NAMESPACE, MIGRATION_LOCK_KEY]);
}

async function appliedMigrations(client) {
  const result = await client.query(`SELECT id, checksum, applied_at FROM ${LEDGER_TABLE} ORDER BY id ASC`);
  return new Map(result.rows.map((row) => [row.id, row]));
}

async function status() {
  const client = createClient();
  await client.connect();
  try {
    await configureDatabaseSession(client);
    await ensureLedger(client);
    const migrations = await readMigrations();
    const applied = await appliedMigrations(client);
    const rows = migrations.map((migration) => {
      const appliedRow = applied.get(migration.id);
      return {
        id: migration.id,
        filename: migration.filename,
        status: appliedRow ? "applied" : "pending",
        checksum: migration.checksum,
        appliedAt: appliedRow?.applied_at ?? null,
        checksumMatches: appliedRow ? appliedRow.checksum === migration.checksum : null,
      };
    });
    console.log(JSON.stringify(rows, null, 2));
  } finally {
    await client.end();
  }
}

async function applyMigrations(client) {
  await ensureLedger(client);
  const migrations = await readMigrations();
  const applied = await appliedMigrations(client);

  for (const migration of migrations) {
    const appliedRow = applied.get(migration.id);
    if (appliedRow) {
      if (appliedRow.checksum !== migration.checksum) {
        throw new Error(`Migration ${migration.id} was already applied with a different checksum.`);
      }
      continue;
    }

    await client.query("BEGIN");
    try {
      await client.query(migration.sql);
      await client.query(
        `INSERT INTO ${LEDGER_TABLE} (id, checksum) VALUES ($1, $2)`,
        [migration.id, migration.checksum],
      );
      await client.query("COMMIT");
      console.log(`Applied ${migration.filename}`);
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }
  }

  console.log("Database migrations are up to date.");
}

async function up() {
  const client = createClient();
  let hasLock = false;
  await client.connect();
  try {
    await configureDatabaseSession(client);
    await acquireMigrationLock(client);
    hasLock = true;
    await applyMigrations(client);
  } finally {
    if (hasLock) {
      await releaseMigrationLock(client);
    }
    await client.end();
  }
}

async function reset() {
  if (process.env.ALLOW_DB_RESET !== "true" && process.env.NODE_ENV !== "test") {
    throw new Error("Refusing to reset database. Set ALLOW_DB_RESET=true or NODE_ENV=test for test databases.");
  }

  const client = createClient({ testOnly: true });
  let hasLock = false;
  await client.connect();
  try {
    await configureDatabaseSession(client);
    await acquireMigrationLock(client);
    hasLock = true;
    await client.query("DROP SCHEMA IF EXISTS public CASCADE");
    await client.query("CREATE SCHEMA public");
    console.log("Reset public schema.");
    await applyMigrations(client);
  } finally {
    if (hasLock) {
      await releaseMigrationLock(client);
    }
    await client.end();
  }
}

try {
  if (command === "up") {
    await up();
  } else if (command === "status") {
    await status();
  } else if (command === "reset") {
    await reset();
  } else {
    throw new Error(`Unknown command "${command}". Use up, status, or reset.`);
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
