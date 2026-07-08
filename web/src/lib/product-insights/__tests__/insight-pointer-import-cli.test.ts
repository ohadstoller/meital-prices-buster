import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const importerPath = path.join(
  process.cwd(),
  "scripts/product-insights/import-generated-pointer-insights.ts",
);
const generatorPath = path.join(
  process.cwd(),
  "scripts/product-insights/generate-insight-pointer-proof.ts",
);
const runtimeSmokePath = path.join(
  process.cwd(),
  "scripts/product-insights/runtime-pointer-insight-smoke.ts",
);
const scanSmokePath = path.join(
  process.cwd(),
  "scripts/product-insights/scan-pointer-insight-smoke.ts",
);
const tsxPath = path.join(process.cwd(), "node_modules/.bin/tsx");
const tempRoots: string[] = [];

afterEach(() => {
  for (const tempRoot of tempRoots.splice(0)) {
    rmSync(tempRoot, { force: true, recursive: true });
  }
});

describe("generated pointer insight importer CLI", () => {
  it("refuses non-local databases by default before write mode can connect", () => {
    const sourceJsonl = writeJsonl(createTempRoot(), [buildAcceptedRow()]);

    const result = runImporter([
      "--database-url",
      "postgresql://user:secret@railway.internal:5432/railway",
      "--source-jsonl",
      sourceJsonl,
      "--write",
    ]);

    expect(result.status).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain(
      "Refusing to import generated pointer insights into a non-local database.",
    );
  });

  it("allows an explicit non-local override but still blocks invalid rows", () => {
    const sourceJsonl = writeJsonl(createTempRoot(), [
      { ...buildAcceptedRow(), source_key: "manual:bad" },
    ]);

    const result = runImporter([
      "--database-url",
      "postgresql://user:secret@railway.internal:5432/railway",
      "--source-jsonl",
      sourceJsonl,
      "--allow-non-local-db",
      "--write",
    ]);

    expect(result.status).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain(
      "Refusing to write generated pointer insights with 1 blocked rows.",
    );
    expect(result.stderr).not.toContain("secret");
  });

  it("refuses empty write packets", () => {
    const sourceJsonl = writeJsonl(createTempRoot(), []);

    const result = runImporter([
      "--database-url",
      "postgresql:///meital_combined_top10_local_20260629",
      "--source-jsonl",
      sourceJsonl,
      "--write",
    ]);

    expect(result.status).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain(
      "Refusing to write an empty generated pointer insight import.",
    );
  });

  it("does not allow write and verify-only modes together", () => {
    const result = runImporter(["--write", "--verify-only"]);

    expect(result.status).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain("Use either --write or --verify-only, not both.");
  });

  it("does not print raw database URLs from pointer smoke reports", () => {
    const runtimeSmoke = readFileSync(runtimeSmokePath, "utf8");
    const scanSmoke = readFileSync(scanSmokePath, "utf8");

    expect(runtimeSmoke).toContain("databaseUrlRedacted");
    expect(scanSmoke).toContain("databaseUrlRedacted");
    expect(runtimeSmoke).not.toMatch(/^\s*databaseUrl:/mu);
    expect(scanSmoke).not.toMatch(/^\s*databaseUrl:/mu);
  });

  it("redacts database URLs from generated proof command metadata", () => {
    const generator = readFileSync(generatorPath, "utf8");

    expect(generator).toContain("databaseUrl: process.env.DATABASE_URL");
    expect(generator).toContain('databaseUrlSource: process.env.DATABASE_URL ? "env" : "default"');
    expect(generator).toContain("commandArgs: redactCommandArgs");
    expect(generator).toContain("function redactCommandArgs");
    expect(generator).toContain('args[index - 1] === "--database-url"');
  });
});

function buildAcceptedRow() {
  return {
    active: true,
    canonical_product_id: "123",
    category: "market_concentration",
    insight_text: "טקסט בדיקה",
    match_scope: "exact_only",
    metadata: {
      reviewer: "test",
      scopeType: "exact_product",
      seedNames: ["קפה"],
    },
    normalized_product_name: "קפה בדיקה",
    product_barcode: null,
    product_name: "קפה בדיקה",
    reason_category: "market_concentration",
    source_key:
      "generated:v1:exact_product:cp_coffee_123:market_concentration:pointer_approved_copy_v1",
  };
}

function createTempRoot() {
  const tempRoot = mkdtempSync(path.join(tmpdir(), "pointer-import-cli-"));
  tempRoots.push(tempRoot);
  return tempRoot;
}

function writeJsonl(tempRoot: string, rows: unknown[]) {
  const sourceJsonl = path.join(tempRoot, "rows.jsonl");
  writeFileSync(
    sourceJsonl,
    rows.map((row) => JSON.stringify(row)).join("\n"),
    "utf8",
  );
  return sourceJsonl;
}

function runImporter(args: string[]) {
  return spawnSync(tsxPath, [importerPath, ...args], {
    cwd: process.cwd(),
    encoding: "utf8",
    env: {
      ...process.env,
      DATABASE_URL: undefined,
      DATABASE_SSL: undefined,
      DATABASE_SSL_CA: undefined,
      DATABASE_SSL_INSECURE: undefined,
      PGSSLMODE: undefined,
    },
  });
}
