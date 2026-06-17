import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { describe, expect, it } from "vitest";

const webRoot = process.cwd();
const repoRoot = path.join(webRoot, "..");
const seedScript = path.join(webRoot, "scripts/db/seed-mvp-proof-scope.mjs");
const approvalPath = path.join(repoRoot, "docs/data/mvp-2chain-seed-import-approval.json");
const fixturePath = path.join(repoRoot, "docs/data/mvp-canonical-seed-fixture.json");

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

function runSeedScript(args: string[], env: Record<string, string | undefined> = {}) {
  return spawnSync(process.execPath, [seedScript, ...args], {
    cwd: webRoot,
    encoding: "utf8",
    env: dbScriptEnv(env),
  });
}

function withTempJson<T>(
  fileName: string,
  value: unknown,
  callback: (filePath: string) => T,
): T {
  const tempDir = mkdtempSync(path.join(tmpdir(), "mvp-seed-import-"));
  const filePath = path.join(tempDir, fileName);

  try {
    writeFileSync(filePath, JSON.stringify(value), "utf8");
    return callback(filePath);
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
}

describe("MVP proof-scope seed import CLI guardrails", () => {
  it("validates planned seed rows in dry-run mode without a database target", () => {
    const result = runSeedScript(["--dry-run", "--format=json"]);

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");

    const report = JSON.parse(result.stdout) as {
      artifactKind: string;
      mode: string;
      status: string;
      plannedCounts: Record<string, number>;
      databaseCounts: null;
      capabilityFlags: Record<string, boolean>;
    };

    expect(report).toMatchObject({
      artifactKind: "mvp_2chain_seed_import_result",
      mode: "dry-run",
      status: "dry_run_valid",
      plannedCounts: {
        chains: 2,
        stores: 2,
        canonical_products: 11,
        source_products: 22,
        inactive_product_aliases: 11,
        store_prices: 0,
        import_snapshots: 1,
        total_non_price_seed_rows: 49,
      },
      databaseCounts: null,
      capabilityFlags: {
        aliasesActivated: false,
        storePricesWritten: false,
        runtimeMatchingEnabled: false,
        evaluatorReady: false,
        ocrEnabled: false,
        apiFrontendEnabled: false,
        liveProofReady: false,
      },
    });
  });

  it("fails write mode before connecting when no database target is configured", () => {
    const result = runSeedScript([]);

    expect(result.status).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain(
      "Set TEST_DATABASE_URL or DATABASE_URL before running MVP proof-scope seed import.",
    );
  });

  it("rejects non-approval artifacts as seed approval input", () => {
    const result = runSeedScript(["--dry-run", "--approval", fixturePath]);

    expect(result.status).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain(
      "Unsupported seed approval artifact: expected mvp_2chain_seed_import_approval.",
    );
  });

  it("rejects stale approval checksum before database access", () => {
    const approval = JSON.parse(readFileSync(approvalPath, "utf8")) as {
      source_fixture_contract: { fixture_sha256: string };
    };
    approval.source_fixture_contract.fixture_sha256 = "0".repeat(64);

    withTempJson("stale-approval.json", approval, (staleApprovalPath) => {
      const result = runSeedScript(["--dry-run", "--approval", staleApprovalPath]);

      expect(result.status).toBe(1);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain(
        "Seed approval fixture checksum does not match the current fixture.",
      );
    });
  });
});
