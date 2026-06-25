import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const scriptPath = path.join(process.cwd(), "scripts/db/backfill-rami-levy-store-metadata.mjs");
const tempRoots: string[] = [];

afterEach(() => {
  for (const tempRoot of tempRoots.splice(0)) {
    rmSync(tempRoot, { force: true, recursive: true });
  }
});

describe("Rami Levy store metadata backfill CLI", () => {
  it("reports explicit placeholder metadata when the catalog manifest only proves store IDs", () => {
    const tempRoot = createTempRoot();
    const manifestPath = writeJson(tempRoot, "manifest.json", {
      artifactKind: "rami_levy_full_catalog_manifest",
      selectedFiles: [
        { fileName: "PriceFull7290058140886-001-202606251800.gz", storeId: "001" },
        { fileName: "PriceFull7290058140886-055-202606251800.gz", storeId: "055" },
      ],
    });

    const result = runScript(["--manifest", manifestPath, "--report-detail", "full"]);

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    const report = JSON.parse(result.stdout);
    expect(report).toMatchObject({
      artifactKind: "rami_levy_store_metadata_backfill_report",
      mode: "dry-run",
      status: "dry_run_metadata_gap",
      capabilityFlags: {
        storeMetadataWritten: false,
      },
      counts: {
        officialMetadataStores: 0,
        parsedManifestStores: 2,
        placeholderMetadataStores: 2,
      },
      metadataSourceProof: {
        official_metadata_source_proven: false,
        source: "pricefull_manifest_store_ids_only",
      },
    });
    expect(report.portalStores).toEqual([
      expect.objectContaining({
        externalStoreId: "001",
        metadata_status: "official_metadata_missing",
        name: null,
      }),
      expect.objectContaining({
        externalStoreId: "055",
        metadata_status: "official_metadata_missing",
        name: null,
      }),
    ]);
  });

  it("requires a database target before write mode", () => {
    const tempRoot = createTempRoot();
    const manifestPath = writeJson(tempRoot, "manifest.json", {
      artifactKind: "rami_levy_full_catalog_manifest",
      selectedFiles: [{ fileName: "PriceFull7290058140886-001-202606251800.gz", storeId: "001" }],
    });

    const result = runScript(["--manifest", manifestPath, "--write"], {
      DATABASE_URL: undefined,
      TEST_DATABASE_URL: undefined,
    });

    expect(result.status).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain(
      "Set TEST_DATABASE_URL or DATABASE_URL before running Rami Levy store metadata write/verify mode.",
    );
  });
});

function createTempRoot() {
  const tempRoot = mkdtempSync(path.join(tmpdir(), "meital-rami-store-metadata-"));
  tempRoots.push(tempRoot);
  return tempRoot;
}

function writeJson(tempRoot: string, fileName: string, value: unknown) {
  const filePath = path.join(tempRoot, fileName);
  writeFileSync(filePath, JSON.stringify(value), "utf8");
  return filePath;
}

function runScript(args: string[], envOverrides: Record<string, string | undefined> = {}) {
  const env = { ...process.env };
  delete env.DATABASE_SSL;
  delete env.DATABASE_SSL_CA;
  delete env.DATABASE_SSL_INSECURE;
  delete env.DATABASE_URL;
  delete env.PGSSLMODE;
  delete env.TEST_DATABASE_URL;

  return spawnSync(process.execPath, [scriptPath, ...args], {
    cwd: process.cwd(),
    encoding: "utf8",
    env: {
      ...env,
      ...envOverrides,
    },
  });
}
