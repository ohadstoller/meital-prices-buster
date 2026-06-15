import { spawnSync } from "node:child_process";
import path from "node:path";
import { describe, expect, it } from "vitest";

const webRoot = process.cwd();
const migrateScript = path.join(webRoot, "scripts/db/migrate.mjs");
const verifyScript = path.join(webRoot, "scripts/db/verify-schema.mjs");

function dbScriptEnv(overrides: Record<string, string | undefined> = {}) {
  const env = { ...process.env };

  delete env.ALLOW_DB_RESET;
  delete env.DATABASE_SSL;
  delete env.DATABASE_SSL_CA;
  delete env.DATABASE_SSL_INSECURE;
  delete env.DATABASE_URL;
  delete env.PGSSLMODE;
  delete env.TEST_DATABASE_URL;

  return {
    ...env,
    ...overrides,
  };
}

function runNodeScript(args: string[], env: Record<string, string | undefined> = {}) {
  return spawnSync(process.execPath, args, {
    cwd: webRoot,
    encoding: "utf8",
    env: dbScriptEnv(env),
  });
}

describe("Phase 1a database CLI guardrails", () => {
  it("fails status and verify clearly when no database target is configured", () => {
    const status = runNodeScript([migrateScript, "status"]);
    const verify = runNodeScript([verifyScript]);

    expect(status.status).toBe(1);
    expect(status.stderr).toContain(
      "Set TEST_DATABASE_URL or DATABASE_URL before running database migrations.",
    );

    expect(verify.status).toBe(1);
    expect(verify.stderr).toContain(
      "Set TEST_DATABASE_URL or DATABASE_URL before verifying the database schema.",
    );
  });

  it("refuses destructive reset before connecting unless reset mode is explicit", () => {
    const reset = runNodeScript([migrateScript, "reset"], {
      NODE_ENV: "development",
      TEST_DATABASE_URL: "postgresql://user:pass@127.0.0.1:5432/disposable_test",
    });

    expect(reset.status).toBe(1);
    expect(reset.stderr).toContain(
      "Refusing to reset database. Set ALLOW_DB_RESET=true or NODE_ENV=test for test databases.",
    );
  });
});
