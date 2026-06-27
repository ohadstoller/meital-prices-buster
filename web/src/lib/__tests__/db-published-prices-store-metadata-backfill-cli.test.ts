import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const scriptPath = path.join(process.cwd(), "scripts/db/backfill-published-prices-store-metadata.mjs");
const tempRoots: string[] = [];

afterEach(() => {
  for (const tempRoot of tempRoots.splice(0)) {
    rmSync(tempRoot, { force: true, recursive: true });
  }
});

describe("published-prices store metadata backfill CLI", () => {
  it("parses Osher Ad UTF-16LE Stores XML and reports PriceFull coverage without writing", () => {
    const tempRoot = createTempRoot();
    const storesPath = writeUtf16Le(tempRoot, "Stores7290103152017-000-20260627-080500.xml", buildOsherStoresXml());
    const manifestPath = writeJson(tempRoot, "manifest.json", {
      artifactKind: "osher_ad_full_catalog_manifest",
      chain: {
        chainCode: "7290103152017",
        chainKey: "osher_ad",
      },
      selectedFiles: [
        {
          fileName: "PriceFull7290103152017-001-001-20260627-140501.gz",
          storeId: "001",
          subChainId: "001",
        },
        {
          fileName: "PriceFull7290103152017-001-002-20260627-140501.gz",
          storeId: "002",
          subChainId: "001",
        },
      ],
    });

    const result = runScript([
      "--chain",
      "osher_ad",
      "--stores-file",
      storesPath,
      "--manifest",
      manifestPath,
      "--report-detail",
      "full",
    ]);

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    const report = JSON.parse(result.stdout);
    expect(report).toMatchObject({
      artifactKind: "published_prices_store_metadata_backfill_report",
      chain: {
        chainCode: "7290103152017",
        chainKey: "osher_ad",
        hebrewName: "אושר עד",
      },
      counts: {
        extraMetadataStores: 1,
        missingMetadataStores: 0,
        parsedPriceFullStores: 2,
        parsedStoresMetadata: 3,
      },
      metadataSourceProof: {
        official_metadata_source_proven: true,
        source: "published_prices_stores_xml",
      },
      mode: "dry-run",
      status: "dry_run_metadata_coverage_gap",
      storeIdStrategy: "store_id",
    });
    expect(report.coverage).toMatchObject({
      extraMetadataStores: ["003"],
      missingMetadataStores: [],
    });
    expect(report.portalStores[0]).toMatchObject({
      address: "רחוב הדוגמה 1",
      city: null,
      externalStoreId: "001",
      metadata_status: "official_metadata_available",
      name: "אושר עד בני ברק",
      raw: {
        City: "3000",
        StoreID: "001",
        SubChainID: "001",
        city_code: "3000",
        store_ref: "store_osher_ad_001",
      },
      storeType: "1",
      subChainId: "001",
    });
  });

  it("infers missing Osher Ad Stores SubChainID from the selected PriceFull manifest", () => {
    const tempRoot = createTempRoot();
    const storesPath = writeUtf16Le(
      tempRoot,
      "Stores7290103152017-000-20260627-080500.xml",
      buildOsherStoresXml({ includeSubChainId: false }),
    );
    const manifestPath = writeJson(tempRoot, "manifest.json", {
      artifactKind: "osher_ad_full_catalog_manifest",
      chain: {
        chainCode: "7290103152017",
        chainKey: "osher_ad",
      },
      selectedFiles: [
        {
          fileName: "PriceFull7290103152017-001-001-20260627-140501.gz",
          storeId: "001",
          subChainId: "001",
        },
        {
          fileName: "PriceFull7290103152017-001-002-20260627-140501.gz",
          storeId: "002",
          subChainId: "001",
        },
      ],
    });

    const result = runScript([
      "--chain",
      "osher_ad",
      "--stores-file",
      storesPath,
      "--manifest",
      manifestPath,
      "--report-detail",
      "full",
    ]);

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    const report = JSON.parse(result.stdout);
    expect(report).toMatchObject({
      counts: {
        extraMetadataStores: 1,
        missingMetadataStores: 0,
        parsedPriceFullStores: 2,
        parsedStoresMetadata: 3,
      },
      status: "dry_run_metadata_coverage_gap",
      storeIdStrategy: "store_id",
    });
    expect(report.coverage).toMatchObject({
      extraMetadataStores: ["003"],
      missingMetadataStores: [],
    });
    expect(report.portalStores[0]).toMatchObject({
      externalStoreId: "001",
      raw: {
        StoreID: "001",
        SubChainID: null,
        SubChainIDInferredFromManifest: "001",
        store_ref: "store_osher_ad_001",
        sub_chain_id_source: "pricefull_manifest_store_unique_sub_chain",
      },
      subChainId: "001",
    });
  });

  it("requires an explicit database URL before write mode and ignores ambient DATABASE_URL", () => {
    const tempRoot = createTempRoot();
    const storesPath = writeUtf16Le(tempRoot, "Stores7290103152017-000-20260627-080500.xml", buildOsherStoresXml());
    const manifestPath = writeJson(tempRoot, "manifest.json", {
      artifactKind: "osher_ad_full_catalog_manifest",
      chain: {
        chainCode: "7290103152017",
        chainKey: "osher_ad",
      },
      selectedFiles: [{ fileName: "PriceFull7290103152017-001-001-20260627-140501.gz", storeId: "001", subChainId: "001" }],
    });

    const result = runScript(["--chain", "osher_ad", "--stores-file", storesPath, "--manifest", manifestPath, "--write"], {
      DATABASE_URL: "postgresql:///meital_production",
      TEST_DATABASE_URL: undefined,
    });

    expect(result.status).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain("--write requires --database-url.");
    expect(result.stderr).not.toContain("meital_production");
  });

  it("rejects store metadata writes to non-allowlisted local databases before DB access", () => {
    const tempRoot = createTempRoot();
    const storesPath = writeUtf16Le(tempRoot, "Stores7290103152017-000-20260627-080500.xml", buildOsherStoresXml());
    const manifestPath = writeJson(tempRoot, "manifest.json", {
      artifactKind: "osher_ad_full_catalog_manifest",
      chain: {
        chainCode: "7290103152017",
        chainKey: "osher_ad",
      },
      selectedFiles: [{ fileName: "PriceFull7290103152017-001-001-20260627-140501.gz", storeId: "001", subChainId: "001" }],
    });

    const result = runScript([
      "--chain",
      "osher_ad",
      "--stores-file",
      storesPath,
      "--manifest",
      manifestPath,
      "--write",
      "--database-url",
      "postgresql:///meital_production",
    ]);

    expect(result.status).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain('Refusing published-prices store metadata write to database "meital_production"');
  });
});

function createTempRoot() {
  const tempRoot = mkdtempSync(path.join(tmpdir(), "meital-published-prices-store-metadata-"));
  tempRoots.push(tempRoot);
  return tempRoot;
}

function writeJson(tempRoot: string, fileName: string, value: unknown) {
  const filePath = path.join(tempRoot, fileName);
  writeFileSync(filePath, JSON.stringify(value), "utf8");
  return filePath;
}

function writeUtf16Le(tempRoot: string, fileName: string, value: string) {
  const filePath = path.join(tempRoot, fileName);
  writeFileSync(filePath, Buffer.from(`\uFEFF${value}`, "utf16le"));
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

function buildOsherStoresXml({ includeSubChainId = true }: { includeSubChainId?: boolean } = {}) {
  return `
    <Root>
      <ChainID>7290103152017</ChainID>
      <ChainName>אושר עד</ChainName>
      <Stores>
        <Store>
          ${includeSubChainId ? "<SubChainID>001</SubChainID>" : ""}
          <StoreID>001</StoreID>
          <StoreName>אושר עד בני ברק</StoreName>
          <Address>רחוב הדוגמה 1</Address>
          <City>3000</City>
          <StoreType>1</StoreType>
          <BikoretNo>11</BikoretNo>
          <ZIPCode>51000</ZIPCode>
        </Store>
        <Store>
          ${includeSubChainId ? "<SubChainID>001</SubChainID>" : ""}
          <StoreID>002</StoreID>
          <StoreName>אושר עד ירושלים</StoreName>
          <Address>רחוב הדוגמה 2</Address>
          <City>4000</City>
          <StoreType>1</StoreType>
          <BikoretNo>12</BikoretNo>
          <ZIPCode>91000</ZIPCode>
        </Store>
        <Store>
          ${includeSubChainId ? "<SubChainID>001</SubChainID>" : ""}
          <StoreID>003</StoreID>
          <StoreName>אושר עד חיפה</StoreName>
          <Address>רחוב הדוגמה 3</Address>
          <City>5000</City>
          <StoreType>1</StoreType>
          <BikoretNo>13</BikoretNo>
          <ZIPCode>33000</ZIPCode>
        </Store>
      </Stores>
    </Root>
  `;
}
