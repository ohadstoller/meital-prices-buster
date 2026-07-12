import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { withDatabaseTransaction } from "../db";

const runtimeGlobal = globalThis as unknown as {
  __meitalPgPool?: unknown;
};

describe("withDatabaseTransaction", () => {
  const originalDatabaseUrl = process.env.DATABASE_URL;

  beforeEach(() => {
    process.env.DATABASE_URL = "postgresql:///meital_transaction_test";
    delete runtimeGlobal.__meitalPgPool;
  });

  afterEach(() => {
    delete runtimeGlobal.__meitalPgPool;
    if (originalDatabaseUrl === undefined) {
      delete process.env.DATABASE_URL;
    } else {
      process.env.DATABASE_URL = originalDatabaseUrl;
    }
  });

  it("commits work on one checked-out client and releases it", async () => {
    const statements: string[] = [];
    const release = vi.fn();
    const client = {
      query: vi.fn(async (sql: string) => {
        statements.push(sql);
        return { rowCount: null, rows: [] };
      }),
      release,
    };
    runtimeGlobal.__meitalPgPool = {
      connect: vi.fn(async () => client),
      end: vi.fn(async () => undefined),
      query: vi.fn(),
    };

    const value = await withDatabaseTransaction(async (transactionClient) => {
      await transactionClient.query("SELECT insight_epoch");
      return "committed";
    });

    expect(value).toBe("committed");
    expect(statements).toEqual(["BEGIN", "SELECT insight_epoch", "COMMIT"]);
    expect(release).toHaveBeenCalledOnce();
  });

  it("rolls back failed work before releasing the client", async () => {
    const statements: string[] = [];
    const release = vi.fn();
    const client = {
      query: vi.fn(async (sql: string) => {
        statements.push(sql);
        return { rowCount: null, rows: [] };
      }),
      release,
    };
    runtimeGlobal.__meitalPgPool = {
      connect: vi.fn(async () => client),
      end: vi.fn(async () => undefined),
      query: vi.fn(),
    };

    await expect(
      withDatabaseTransaction(async () => {
        throw new Error("scan failed");
      }),
    ).rejects.toThrow("scan failed");

    expect(statements).toEqual(["BEGIN", "ROLLBACK"]);
    expect(release).toHaveBeenCalledOnce();
  });

  it("can override a session default with an explicit read-committed epoch", async () => {
    const statements: string[] = [];
    const client = {
      query: vi.fn(async (sql: string) => {
        statements.push(sql);
        return { rowCount: null, rows: [] };
      }),
      release: vi.fn(),
    };
    runtimeGlobal.__meitalPgPool = {
      connect: vi.fn(async () => client),
      end: vi.fn(async () => undefined),
      query: vi.fn(),
    };

    await withDatabaseTransaction(
      async () => undefined,
      { isolationLevel: "READ COMMITTED" },
    );

    expect(statements).toEqual([
      "BEGIN ISOLATION LEVEL READ COMMITTED",
      "COMMIT",
    ]);
  });
});
