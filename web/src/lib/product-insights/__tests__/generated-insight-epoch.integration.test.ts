// @vitest-environment node

import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

import {
  acquireGeneratedInsightPromotionEpoch,
  acquireGeneratedInsightScanEpoch,
  releaseGeneratedInsightPromotionEpoch,
} from "../generated-insight-epoch";

interface EpochPgClient {
  connect(): Promise<void>;
  end(): Promise<void>;
  query<Row = Record<string, unknown>>(
    text: string,
    values?: unknown[],
  ): Promise<{ rowCount: number | null; rows: Row[] }>;
}

interface EpochPgClientConfig {
  connectionString?: string;
  connectionTimeoutMillis: number;
  database?: string;
  host?: string;
  password?: string;
  ssl: false;
  user?: string;
}

const require = createRequire(import.meta.url);
const { Client } = require("pg") as {
  Client: new (config: EpochPgClientConfig) => EpochPgClient;
};
const configuredDatabaseUrl =
  process.env.MEITAL_SCAN_EPOCH_TEST_DATABASE_URL ?? null;

if (
  configuredDatabaseUrl !== null &&
  !isExplicitLocalTestDatabase(configuredDatabaseUrl)
) {
  throw new Error(
    "MEITAL_SCAN_EPOCH_TEST_DATABASE_URL must target an explicit local/test database.",
  );
}

const describeWithLocalDatabase = configuredDatabaseUrl
  ? describe
  : describe.skip;

describeWithLocalDatabase("generated insight scan/promotion epoch", () => {
  it(
    "waits for an older scan before opening the serializable snapshot and blocks newer scans until release",
    async () => {
      const databaseUrl = configuredDatabaseUrl!;
      const scanClient = new Client(localClientConfig(databaseUrl));
      const promotionClient = new Client(localClientConfig(databaseUrl));
      let pendingPromotionLock: Promise<void> | null = null;
      let pendingScanLock: Promise<void> | null = null;
      let promotionLockHeld = false;
      let promotionTransactionOpen = false;
      let scanTransactionOpen = false;

      await Promise.all([scanClient.connect(), promotionClient.connect()]);
      try {
        await Promise.all([
          scanClient.query(
            "SET SESSION CHARACTERISTICS AS TRANSACTION ISOLATION LEVEL SERIALIZABLE",
          ),
          promotionClient.query("SET statement_timeout = '5s'"),
        ]);
        await scanClient.query("SET statement_timeout = '5s'");
        const scanPid = await backendPid(scanClient);
        const promotionPid = await backendPid(promotionClient);
        const events: string[] = [];

        await scanClient.query("BEGIN ISOLATION LEVEL READ COMMITTED");
        scanTransactionOpen = true;
        const scanIsolation = await scanClient.query<{ isolation: string }>(
          "SELECT current_setting('transaction_isolation') AS isolation",
        );
        expect(scanIsolation.rows[0]?.isolation).toBe("read committed");
        await acquireGeneratedInsightScanEpoch(scanClient);
        events.push("scan:shared-lock");
        const scanXidResult = await scanClient.query<{ xid: string }>(
          "SELECT pg_current_xact_id()::text AS xid",
        );
        const scanXid = scanXidResult.rows[0]?.xid;
        expect(scanXid).toMatch(/^[0-9]+$/u);
        events.push("scan:insights-read");

        pendingPromotionLock = acquireGeneratedInsightPromotionEpoch(
          promotionClient,
        );
        await waitForBlockedBy(scanClient, promotionPid, scanPid);
        events.push("promotion:waiting-for-scan");

        await scanClient.query("SELECT 1 AS session_persisted");
        events.push("scan:session-persisted");
        await scanClient.query("COMMIT");
        scanTransactionOpen = false;
        events.push("scan:committed");

        await within(pendingPromotionLock, "promotion exclusive lock");
        pendingPromotionLock = null;
        promotionLockHeld = true;
        events.push("promotion:exclusive-lock");

        await promotionClient.query("BEGIN ISOLATION LEVEL SERIALIZABLE");
        promotionTransactionOpen = true;
        events.push("promotion:serializable-begin");
        const visibility = await promotionClient.query<{ visible: boolean }>(
          "SELECT pg_visible_in_snapshot($1::xid8, pg_current_snapshot()) AS visible",
          [scanXid],
        );
        expect(visibility.rows[0]?.visible).toBe(true);
        events.push("promotion:scan-commit-visible");

        await scanClient.query("BEGIN ISOLATION LEVEL READ COMMITTED");
        scanTransactionOpen = true;
        pendingScanLock = acquireGeneratedInsightScanEpoch(scanClient);
        await waitForBlockedBy(promotionClient, scanPid, promotionPid);
        events.push("new-scan:waiting-for-promotion");

        await promotionClient.query("COMMIT");
        promotionTransactionOpen = false;
        events.push("promotion:committed");
        await waitForBlockedBy(promotionClient, scanPid, promotionPid);
        events.push("new-scan:still-waiting-for-session-lock");

        await releaseGeneratedInsightPromotionEpoch(promotionClient);
        promotionLockHeld = false;
        events.push("promotion:released");
        await within(pendingScanLock, "new scan shared lock");
        pendingScanLock = null;
        events.push("new-scan:shared-lock");
        await scanClient.query("ROLLBACK");
        scanTransactionOpen = false;

        expect(events).toEqual([
          "scan:shared-lock",
          "scan:insights-read",
          "promotion:waiting-for-scan",
          "scan:session-persisted",
          "scan:committed",
          "promotion:exclusive-lock",
          "promotion:serializable-begin",
          "promotion:scan-commit-visible",
          "new-scan:waiting-for-promotion",
          "promotion:committed",
          "new-scan:still-waiting-for-session-lock",
          "promotion:released",
          "new-scan:shared-lock",
        ]);
      } finally {
        if (pendingPromotionLock) {
          if (scanTransactionOpen && !pendingScanLock) {
            await scanClient.query("ROLLBACK").catch(() => undefined);
            scanTransactionOpen = false;
          }
          await pendingPromotionLock
            .then(() => {
              promotionLockHeld = true;
            })
            .catch(() => undefined);
          pendingPromotionLock = null;
        }
        if (promotionTransactionOpen) {
          await promotionClient.query("ROLLBACK").catch(() => undefined);
          promotionTransactionOpen = false;
        }
        if (promotionLockHeld || pendingScanLock) {
          await promotionClient
            .query("SELECT pg_advisory_unlock_all()")
            .catch(() => undefined);
          promotionLockHeld = false;
        }
        if (pendingScanLock) {
          await pendingScanLock.catch(() => undefined);
          pendingScanLock = null;
        }
        if (scanTransactionOpen) {
          await scanClient.query("ROLLBACK").catch(() => undefined);
        }
        await Promise.allSettled([scanClient.end(), promotionClient.end()]);
      }
    },
    15_000,
  );
});

type PgClient = EpochPgClient;

async function backendPid(client: PgClient): Promise<number> {
  const result = await client.query<{ pid: number }>(
    "SELECT pg_backend_pid() AS pid",
  );
  const pid = result.rows[0]?.pid;
  if (!Number.isInteger(pid)) throw new Error("PostgreSQL backend PID unavailable.");
  return pid;
}

async function waitForBlockedBy(
  observer: PgClient,
  blockedPid: number,
  expectedBlockingPid: number,
): Promise<void> {
  for (let attempt = 0; attempt < 200; attempt += 1) {
    const result = await observer.query<{ blocking_pids: number[] }>(
      "SELECT pg_blocking_pids($1::integer) AS blocking_pids",
      [blockedPid],
    );
    if (result.rows[0]?.blocking_pids.includes(expectedBlockingPid)) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error(
    `Backend ${blockedPid} was not observed waiting for backend ${expectedBlockingPid}.`,
  );
}

async function within<Value>(
  promise: Promise<Value>,
  label: string,
): Promise<Value> {
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_resolve, reject) => {
        timeout = setTimeout(
          () => reject(new Error(`Timed out waiting for ${label}.`)),
          5_000,
        );
      }),
    ]);
  } finally {
    if (timeout) clearTimeout(timeout);
  }
}

function isExplicitLocalTestDatabase(value: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    return false;
  }
  if (parsed.protocol !== "postgresql:" && parsed.protocol !== "postgres:") {
    return false;
  }
  const localHost =
    parsed.hostname === "" ||
    parsed.hostname === "localhost" ||
    parsed.hostname === "127.0.0.1" ||
    parsed.hostname === "[::1]";
  const databaseName = decodeURIComponent(parsed.pathname.replace(/^\//u, ""));
  return (
    localHost && /(?:^|_)(?:local|test)(?:_|$)/iu.test(databaseName)
  );
}

function localClientConfig(value: string) {
  const parsed = new URL(value);
  const common = {
    connectionTimeoutMillis: 3_000,
    ssl: false as const,
  };
  if (parsed.hostname !== "") {
    return { ...common, connectionString: value };
  }
  return {
    ...common,
    database: decodeURIComponent(parsed.pathname.replace(/^\//u, "")),
    host: "/tmp",
    ...(parsed.username
      ? { user: decodeURIComponent(parsed.username) }
      : {}),
    ...(parsed.password
      ? { password: decodeURIComponent(parsed.password) }
      : {}),
  };
}
