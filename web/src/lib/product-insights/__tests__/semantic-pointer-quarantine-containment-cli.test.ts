import { spawnSync } from "node:child_process";
import {
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import seededManifestJson from "../../../../../docs/data/insight-pointer-semantic-v2-2026-07-12/quarantine-manifest.json";
import {
  GENERATED_INSIGHT_TRANSACTION_LOCK_KEY,
  assertLocalContainmentDatabaseUrl,
  buildBackupTableName,
  isLoopbackPostgresServerAddress,
  parseContainmentArgs,
  selectQuarantineTargets,
  type GeneratedInsightCandidateRow,
} from "../../../../scripts/product-insights/apply-semantic-pointer-quarantine";
import type { SemanticPointerQuarantineManifest } from "../semantic-pointer-quarantine";

const cliPath = path.join(
  process.cwd(),
  "scripts/product-insights/apply-semantic-pointer-quarantine.ts",
);
const tempRoots: string[] = [];

afterEach(() => {
  for (const tempRoot of tempRoots.splice(0)) {
    rmSync(tempRoot, { force: true, recursive: true });
  }
});

describe("semantic pointer quarantine containment CLI", () => {
  it("defaults to dry-run and makes every mutating or verification mode exclusive", () => {
    expect(
      parseContainmentArgs([
        "--database-url",
        "postgresql:///meital_combined_top10_local_20260629",
      ]),
    ).toMatchObject({ mode: "dry-run" });

    for (const args of [
      ["--write", "--verify-only"],
      ["--write", "--prove-rollback"],
      ["--verify-only", "--prove-rollback"],
    ]) {
      expect(() => parseContainmentArgs(args)).toThrow(
        "Use only one of --prove-rollback, --verify-only, or --write.",
      );
    }
  });

  it("accepts only plain local/test Postgres targets and exposes no production override", () => {
    expect(
      assertLocalContainmentDatabaseUrl(
        "postgresql:///meital_combined_top10_local_20260629",
      ),
    ).toMatchObject({
      database: "meital_combined_top10_local_20260629",
      host: "127.0.0.1",
      port: 5432,
    });
    expect(() =>
      assertLocalContainmentDatabaseUrl(
        "postgresql://user:secret@railway.internal:5432/railway",
      ),
    ).toThrow("non-local database");
    expect(() =>
      assertLocalContainmentDatabaseUrl(
        "postgresql://localhost/meital_production_local",
      ),
    ).toThrow("production-like database name");
    expect(() =>
      assertLocalContainmentDatabaseUrl(
        "postgresql://localhost/meital_local?host=railway.internal",
      ),
    ).toThrow("query parameters or target overrides");
    expect(() => parseContainmentArgs(["--allow-non-local-db"])).toThrow(
      "Unknown argument: --allow-non-local-db",
    );
    expect(isLoopbackPostgresServerAddress("127.0.0.1/32")).toBe(true);
    expect(isLoopbackPostgresServerAddress("::1/128")).toBe(true);
    expect(isLoopbackPostgresServerAddress(null)).toBe(true);
    expect(isLoopbackPostgresServerAddress("10.0.0.5/32")).toBe(false);
  });

  it("selects only an exact, internally consistent generated pointer pair", () => {
    const manifest = seededManifestJson as SemanticPointerQuarantineManifest;
    const entry = manifest.entries[0];
    const exactRow = buildCandidateRow({
      canonicalProductId: entry.canonicalProductId,
      id: "4106",
      pointerId: entry.pointerId,
      productName: entry.canonicalName,
    });
    const unrelatedRow = buildCandidateRow({
      canonicalProductId: "123",
      id: "4107",
      pointerId: "coffee",
      productName: "קפה בדיקה",
    });

    expect(selectQuarantineTargets([unrelatedRow, exactRow], manifest)).toEqual([
      expect.objectContaining({
        id: "4106",
        pairKey: "frozen_fish:25989",
        pointerId: "frozen_fish",
      }),
    ]);
  });

  it("fails closed when source, row, anchor, and evidence provenance disagree", () => {
    const manifest = seededManifestJson as SemanticPointerQuarantineManifest;
    const entry = manifest.entries[0];
    const row = buildCandidateRow({
      canonicalProductId: entry.canonicalProductId,
      id: "4106",
      pointerId: entry.pointerId,
      productName: entry.canonicalName,
    });
    row.metadata = {
      ...row.metadata,
      evidenceRefs: [
        `pointer:${entry.pointerId}`,
        "pointer:coffee",
        `canonical_product:${entry.canonicalProductId}`,
      ],
    };

    expect(() => selectQuarantineTargets([row], manifest)).toThrow(
      "pointer_provenance_conflict",
    );
  });

  it("refuses a malformed source key even when metadata still identifies the quarantined pair", () => {
    const manifest = seededManifestJson as SemanticPointerQuarantineManifest;
    const entry = manifest.entries[0];
    const row = buildCandidateRow({
      canonicalProductId: entry.canonicalProductId,
      id: "4106",
      pointerId: entry.pointerId,
      productName: entry.canonicalName,
    });
    row.source_key = `generated:v1:exact_product:broken_${entry.pointerId}_${entry.canonicalProductId}:import_tax:pointer_approved_copy_v1`;

    expect(() => selectQuarantineTargets([row], manifest)).toThrow(
      "source_key_pair_mismatch",
    );
  });

  it("does not let malformed evidence-only ownership evade containment", () => {
    const manifest = seededManifestJson as SemanticPointerQuarantineManifest;
    const entry = manifest.entries[0];
    const malformed = buildCandidateRow({
      canonicalProductId: entry.canonicalProductId,
      id: "4108",
      pointerId: "coffee",
      productName: entry.canonicalName,
    });
    malformed.metadata = {
      ...malformed.metadata,
      evidenceRefs: [
        `pointer:${entry.pointerId}:extra`,
        `canonical_product:${entry.canonicalProductId}`,
      ],
    };
    expect(() => selectQuarantineTargets([malformed], manifest)).toThrow(
      "source_key_pair_mismatch",
    );

    const adjacent = structuredClone(malformed);
    adjacent.id = "4109";
    adjacent.metadata = {
      ...adjacent.metadata,
      evidenceRefs: [
        `pointer:${entry.pointerId}_extra`,
        `canonical_product:${entry.canonicalProductId}`,
      ],
    };
    expect(selectQuarantineTargets([adjacent], manifest)).toEqual([]);

    const adjacentPointerRow = buildCandidateRow({
      canonicalProductId: entry.canonicalProductId,
      id: "4110",
      pointerId: `${entry.pointerId}_extra`,
      productName: entry.canonicalName,
    });
    expect(selectQuarantineTargets([adjacentPointerRow], manifest)).toEqual([]);
  });

  it("refuses non-local and production-like URLs before opening a connection", () => {
    const remote = runCli([
      "--database-url",
      "postgresql://user:secret@railway.internal:5432/railway",
      "--write",
    ]);
    expect(remote.status).toBe(1);
    expect(remote.stdout).toBe("");
    expect(remote.stderr).toContain("non-local database");
    expect(remote.stderr).not.toContain("secret");

    const productionLike = runCli([
      "--database-url",
      "postgresql://localhost/meital_production_local",
      "--write",
    ]);
    expect(productionLike.status).toBe(1);
    expect(productionLike.stderr).toContain("production-like database name");
  });

  it("ignores ambient DATABASE_URL and rejects a tampered manifest before DB access", () => {
    const missingExplicitUrl = runCli([], {
      DATABASE_URL: "postgresql://user:secret@railway.internal/railway",
    });
    expect(missingExplicitUrl.status).toBe(1);
    expect(missingExplicitUrl.stderr).toContain(
      "never uses ambient DATABASE_URL",
    );
    expect(missingExplicitUrl.stderr).not.toContain("secret");

    const tempRoot = createTempRoot();
    const manifest = structuredClone(
      seededManifestJson,
    ) as SemanticPointerQuarantineManifest;
    manifest.entries[0].canonicalProductId = "25990";
    const manifestPath = path.join(tempRoot, "tampered.json");
    writeFileSync(manifestPath, JSON.stringify(manifest), "utf8");
    const tampered = runCli([
      "--database-url",
      "postgresql:///meital_combined_top10_local_20260629",
      "--quarantine-manifest",
      manifestPath,
    ]);
    expect(tampered.status).toBe(1);
    expect(tampered.stderr).toContain(
      "Invalid semantic pointer quarantine manifest",
    );
    expect(tampered.stderr).toContain("manifestHash mismatch");
  });

  it("contains the required transaction, lock, backup, exact update, and rollback gates", () => {
    const source = readFileSync(cliPath, "utf8");
    expect(GENERATED_INSIGHT_TRANSACTION_LOCK_KEY).toMatch(/^[0-9]+$/u);
    expect(source).toContain("BEGIN ISOLATION LEVEL SERIALIZABLE");
    expect(source).toContain("pg_try_advisory_xact_lock($1::bigint)");
    expect(source).toContain("FROM insights AS insight");
    expect(source).toContain("WHERE insight.active = true");
    expect(source).not.toContain("CROSS JOIN quarantine_pairs AS pair");
    expect(source).toContain("CREATE TABLE ${table} AS");
    expect(source).toContain("AND insight.active = true");
    expect(source).toContain("semanticQuarantine");
    expect(source).toContain('await client.query("ROLLBACK")');
    expect(source).not.toContain("--allow-non-local-db");
    const backupTableName = buildBackupTableName();
    expect(Buffer.byteLength(backupTableName, "utf8")).toBeLessThanOrEqual(63);
    expect(backupTableName).toMatch(
      /^insights_semantic_q_backup_[0-9]{8}t[0-9]{9}z_[a-f0-9]{12}$/u,
    );
  });
});

function buildCandidateRow(input: {
  canonicalProductId: string;
  id: string;
  pointerId: string;
  productName: string;
}): GeneratedInsightCandidateRow {
  const sourceKey = `generated:v1:exact_product:cp_${input.pointerId}_${input.canonicalProductId}:import_tax:pointer_approved_copy_v1`;
  const metadata = {
    anchorFamilyKey: `cp_${input.pointerId}_${input.canonicalProductId}`,
    evidenceRefs: [
      `pointer:${input.pointerId}`,
      `canonical_product:${input.canonicalProductId}`,
    ],
    scopeType: "exact_product",
  };
  return {
    active: true,
    canonical_product_id: input.canonicalProductId,
    id: input.id,
    match_scope: "exact_only",
    metadata,
    product_name: input.productName,
    row_snapshot: {
      active: true,
      canonical_product_id: input.canonicalProductId,
      match_scope: "exact_only",
      metadata,
      product_name: input.productName,
      source_key: sourceKey,
    },
    source_key: sourceKey,
  };
}

function createTempRoot(): string {
  const tempRoot = mkdtempSync(
    path.join(tmpdir(), "semantic-pointer-quarantine-containment-"),
  );
  tempRoots.push(tempRoot);
  return tempRoot;
}

function runCli(
  args: string[],
  extraEnv: Record<string, string> = {},
) {
  return spawnSync(process.execPath, ["--import", "tsx", cliPath, ...args], {
    cwd: process.cwd(),
    encoding: "utf8",
    env: {
      ...process.env,
      DATABASE_URL: undefined,
      PGHOST: undefined,
      PGSERVICE: undefined,
      ...extraEnv,
    },
  });
}
