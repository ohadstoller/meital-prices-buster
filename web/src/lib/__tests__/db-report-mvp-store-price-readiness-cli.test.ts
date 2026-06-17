import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

const webRoot = process.cwd();
const repoRoot = path.join(webRoot, "..");
const reportScript = path.join(webRoot, "scripts/db/report-mvp-store-price-readiness.mjs");
const approvalPath = path.join(repoRoot, "docs/data/mvp-store-price-import-approval.json");
const fixturePath = path.join(repoRoot, "docs/data/mvp-canonical-seed-fixture.json");
const mappingContractPath = path.join(
  repoRoot,
  "docs/data/mvp-canonical-seed-import-mapping-contract.json",
);

interface StorePriceApproval {
  row_counts: {
    store_prices: number;
  };
  store_price_scope: {
    excluded_canonical_keys: string[];
    included_canonical_keys: string[];
  };
}

interface FixtureSourceProductRow {
  canonical_key: string;
  chain_key: string;
  source_item_code: string;
  source_item_name: string;
  store_ref: string;
}

interface Fixture {
  source_product_rows: FixtureSourceProductRow[];
}

interface MappingContract {
  chain_store_prerequisites: Array<{
    chain_code: string;
    chain_key: string;
    external_store_id: string;
    store_ref: string;
  }>;
}

function dbScriptEnv(overrides: Record<string, string | undefined> = {}) {
  const env = { ...process.env };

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

function runReportScript(args: string[], env: Record<string, string | undefined> = {}) {
  return spawnSync(process.execPath, [reportScript, ...args], {
    cwd: webRoot,
    encoding: "utf8",
    env: dbScriptEnv(env),
  });
}

function withDbSnapshot<T>(
  options: { omitIncludedPrice?: boolean } = {},
  callback: (snapshotPath: string) => T,
): T {
  const tempDir = mkdtempSync(path.join(tmpdir(), "mvp-store-price-readiness-"));

  try {
    const snapshotPath = path.join(tempDir, "snapshot.json");
    writeFileSync(snapshotPath, JSON.stringify(buildSnapshot(options), null, 2));
    return callback(snapshotPath);
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
}

function buildSnapshot(options: { omitIncludedPrice?: boolean }) {
  const approval = JSON.parse(readFileSync(approvalPath, "utf8")) as StorePriceApproval;
  const fixture = JSON.parse(readFileSync(fixturePath, "utf8")) as Fixture;
  const mappingContract = JSON.parse(readFileSync(mappingContractPath, "utf8")) as MappingContract;
  const storesByRef = new Map(
    mappingContract.chain_store_prerequisites.map((store) => [store.store_ref, store]),
  );
  const includedKeys = new Set(approval.store_price_scope.included_canonical_keys);
  const excludedKeys = new Set(approval.store_price_scope.excluded_canonical_keys);
  const includedRows = fixture.source_product_rows.filter((row) =>
    includedKeys.has(row.canonical_key),
  );
  const excludedRows = fixture.source_product_rows.filter((row) =>
    excludedKeys.has(row.canonical_key),
  );

  return {
    activeSeedAliasCount: 0,
    importSnapshots: [
      {
        id: "price-import-snapshot",
        rowCounts: {
          selected_source_products: includedRows.length,
          source_files: 2,
          store_prices: approval.row_counts.store_prices,
        },
        snapshotDate: "2026-06-16",
        sourceFiles: [
          {
            chainCode: "7290027600007",
            duplicateItemCodeCount: 0,
            fileName: "PriceFull7290027600007-007-179-20260616-030000.gz",
            itemCount: 3496,
            snapshotDate: "2026-06-16",
            storeId: "179",
          },
          {
            chainCode: "7290058140886",
            duplicateItemCodeCount: 0,
            fileName: "PriceFull7290058140886-055-202606161200.gz",
            itemCount: 10038,
            snapshotDate: "2026-06-16",
            storeId: "055",
          },
        ],
        status: "completed",
      },
    ],
    rows: [...includedRows, ...excludedRows].map((row, index) => {
      const store = storesByRef.get(row.store_ref);
      if (!store) {
        throw new Error(`Missing store ${row.store_ref}`);
      }

      const isIncluded = includedKeys.has(row.canonical_key);
      const price =
        isIncluded && !(options.omitIncludedPrice && index === 0)
          ? Number((5 + index / 10).toFixed(2))
          : null;
      const canonicalId = `canonical:${row.canonical_key}`;

      return {
        canonicalKey: row.canonical_key,
        chainCode: store.chain_code,
        chainKey: row.chain_key,
        expectedCanonicalProductId: canonicalId,
        externalStoreId: store.external_store_id,
        importSnapshotId: price === null ? null : "price-import-snapshot",
        price,
        priceUpdateDate: price === null ? null : "2026-06-16",
        snapshotDate: price === null ? null : "2026-06-16",
        sourceItemCode: row.source_item_code,
        sourceItemName: row.source_item_name,
        sourceProductId: `source:${row.store_ref}:${row.source_item_code}`,
        storePriceCanonicalProductId: price === null ? null : canonicalId,
        storePriceSource: price === null ? null : "portal",
        storeRef: row.store_ref,
        unitPrice: price,
      };
    }),
  };
}

describe("MVP store-price readiness report CLI", () => {
  it("fails closed when no database target or test snapshot is configured", () => {
    const result = runReportScript(["--format=json"]);

    expect(result.status).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain(
      "Set TEST_DATABASE_URL or DATABASE_URL before running MVP store-price readiness report.",
    );
  });

  it("reports the first live proof subset as blocked-valid from a DB snapshot", () => {
    withDbSnapshot({}, (snapshotPath) => {
      const result = runReportScript(["--format=json", "--db-snapshot", snapshotPath]);

      expect(result.status).toBe(0);
      expect(result.stderr).toBe("");

      const report = JSON.parse(result.stdout) as {
        capabilityFlags: Record<string, boolean>;
        counts: Record<string, number>;
        invalidReasons: string[];
        status: string;
      };

      expect(report.status).toBe("blocked_store_price_mapping_verified");
      expect(report.counts).toMatchObject({
        includedSourceRowsFound: 20,
        includedStorePricesFound: 20,
        excludedSourceRowsFound: 2,
        excludedStorePricesFound: 0,
        canonicalCacheMismatches: 0,
        sourceFiles: 2,
      });
      expect(report.capabilityFlags).toMatchObject({
        storePricesAvailable: true,
        livePriceComparisonReady: false,
        liveProofReady: false,
        runtimeMatchingEnabled: false,
      });
      expect(report.invalidReasons).toEqual([]);
    });
  });

  it("invalidates the report when an included price row is missing", () => {
    withDbSnapshot({ omitIncludedPrice: true }, (snapshotPath) => {
      const result = runReportScript(["--format=json", "--db-snapshot", snapshotPath]);

      expect(result.status).toBe(1);

      const report = JSON.parse(result.stdout) as {
        invalidReasons: string[];
        status: string;
      };

      expect(report.status).toBe("invalid_store_price_mapping");
      expect(report.invalidReasons).toEqual(
        expect.arrayContaining([
          "missing_included_store_price:store_shufersal_express_ramat_gan_haraa_152:7290004131074",
        ]),
      );
    });
  });
});
