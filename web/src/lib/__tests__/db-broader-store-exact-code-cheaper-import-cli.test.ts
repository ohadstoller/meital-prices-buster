import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, describe, expect, it } from "vitest";

const scriptPath = path.join(
  process.cwd(),
  "scripts/db/import-broader-store-exact-code-cheaper-candidates.mjs",
);
const tempRoots: string[] = [];

afterEach(() => {
  for (const tempRoot of tempRoots.splice(0)) {
    rmSync(tempRoot, { force: true, recursive: true });
  }
});

describe("broader-store exact-code cheaper import CLI", () => {
  it("dry-runs only unit-price-safe broader exact-code candidates", () => {
    const tempRoot = createTempRoot();
    const gapReportPath = writeJson(tempRoot, "current-gap-report.json", buildCurrentGapReport());

    const result = runScript(["--gap-report", gapReportPath]);

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    const report = JSON.parse(result.stdout);
    expect(report).toMatchObject({
      artifactKind: "broader_store_exact_code_cheaper_import_report",
      mode: "dry-run",
      status: "dry_run_valid",
      capabilityFlags: {
        activeAliasesWritten: false,
        aliasActivationAllowed: false,
        canonicalProductsWritten: false,
        fuzzyMatchingAllowed: false,
        liveProofPromoted: false,
        sourceProductsWritten: false,
        storePricesWritten: false,
      },
      counts: {
        accepted_candidates: 2,
        accepted_source_rows: 2,
        accepted_store_prices: 2,
        broader_proof_stores: 2,
      },
      policy: {
        import_policy: "broader_store_exact_code_cheaper_import_2026_06_19",
        fuzzy_matching_enabled: false,
        no_manual_receipt_codes_as_truth: true,
      },
      rejectedReasonCounts: {
        not_broader_store_exact_code_candidate: 1,
        unit_price_evidence_missing: 1,
      },
    });
    expect(report.acceptedCandidatesSample).toEqual([
      expect.objectContaining({
        canonical_key: "cp_broader_store_exact_code_8410376061772",
        receipt_quantity: 2,
        receipt_unit_price: 20.9,
        source_rows: [
          expect.objectContaining({
            chain_key: "rami_levy",
            item_price: 17.9,
            source_item_code: "8410376061772",
            store_ref: "store_rami_levy_broader_005",
          }),
        ],
      }),
      expect.objectContaining({
        canonical_key: "cp_broader_store_exact_code_8410376064353",
        receipt_quantity: 6,
        receipt_unit_price: 20,
        source_rows: [
          expect.objectContaining({
            chain_key: "rami_levy",
            item_price: 18.9,
            source_item_code: "8410376064353",
            store_ref: "store_rami_levy_broader_001",
          }),
        ],
      }),
    ]);
  });

  it("requires a database target before write mode", () => {
    const tempRoot = createTempRoot();
    const gapReportPath = writeJson(tempRoot, "current-gap-report.json", buildCurrentGapReport());

    const result = runScript(
      ["--gap-report", gapReportPath, "--write"],
      {
        DATABASE_URL: undefined,
        TEST_DATABASE_URL: undefined,
      },
    );

    expect(result.status).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain(
      "Set TEST_DATABASE_URL or DATABASE_URL before running broader-store exact-code cheaper import write/verify mode.",
    );
  });

  it("verifies existing broader-store rows only when content-bound and aliases inactive", async () => {
    const { verifyImport } = await loadTestExports();

    await expect(verifyImport(fakeImportClient(), buildVerifiedPlan())).resolves.toMatchObject({
      active_aliases_for_imported_barcodes: 0,
      broader_proof_stores: 2,
      content_bound_alias_rows: 2,
      content_bound_source_products: 2,
      content_bound_store_prices: 2,
      store_prices: 2,
    });

    await expect(
      verifyImport(fakeImportClient({ activeAliasRows: 1 }), buildVerifiedPlan()),
    ).rejects.toThrow("Broader-store exact-code import must not activate aliases.");
    await expect(
      verifyImport(fakeImportClient({ contentBoundStoreRows: 1 }), buildVerifiedPlan()),
    ).rejects.toThrow("Broader-store import store content mismatches: store_rami_levy_broader_001");
  });
});

async function loadTestExports() {
  const importedScript = (await import(pathToFileURL(scriptPath).href)) as {
    __testExports: {
      verifyImport(client: FakeImportClient, plan: ReturnType<typeof buildVerifiedPlan>): Promise<unknown>;
    };
  };
  return importedScript.__testExports;
}

type FakeImportClient = {
  query(sql: string, values?: unknown[]): Promise<{ rows: Array<Record<string, unknown>> }>;
};

function fakeImportClient({
  activeAliasRows = 0,
  contentBoundAliasRows = 2,
  contentBoundSourceRows = 2,
  contentBoundStorePriceRows = 2,
  contentBoundStoreRows = 2,
  inactiveAliasRows = 2,
} = {}): FakeImportClient {
  return {
    async query(sql) {
      if (sql.includes("content_bound_store_rows")) {
        return {
          rows: [
            {
              broader_proof_stores: 2,
              content_bound_store_rows: contentBoundStoreRows,
              missing_stores: [],
              store_content_mismatches:
                contentBoundStoreRows === 2 ? [] : ["store_rami_levy_broader_001"],
              target_count: 2,
            },
          ],
        };
      }

      if (sql.includes("content_bound_alias_rows")) {
        return {
          rows: [
            {
              active_alias_rows: activeAliasRows,
              alias_content_mismatches:
                contentBoundAliasRows === 2 ? [] : ["8410376061772"],
              alias_rows: 2,
              content_bound_alias_rows: contentBoundAliasRows,
              inactive_alias_rows: inactiveAliasRows,
              missing_aliases: [],
              target_count: 2,
            },
          ],
        };
      }

      if (sql.includes("content_bound_store_prices")) {
        const mismatchRef = "store_rami_levy_broader_001:8410376064353";
        return {
          rows: [
            {
              content_bound_source_products: contentBoundSourceRows,
              content_bound_store_prices: contentBoundStorePriceRows,
              missing_prices: [],
              missing_sources: [],
              source_content_mismatches: contentBoundSourceRows === 2 ? [] : [mismatchRef],
              source_products: 2,
              store_price_content_mismatches:
                contentBoundStorePriceRows === 2 ? [] : [mismatchRef],
              store_prices: 2,
              target_count: 2,
            },
          ],
        };
      }

      throw new Error(`Unexpected query in fake import client: ${sql}`);
    },
  };
}

function buildVerifiedPlan() {
  return {
    acceptedCandidates: [
      acceptedCandidate({
        code: "8410376061772",
        itemName: "גולון-ביסקויט ל.גלוט",
        price: 17.9,
        quantity: 2,
        sourceFile: "PriceFull7290058140886-005-202606171800.gz",
        storeCode: "005",
        unitPrice: 20.9,
      }),
      acceptedCandidate({
        code: "8410376064353",
        itemName: "ביסקוויט עם מילוי קר",
        price: 18.9,
        quantity: 6,
        sourceFile: "PriceFull7290058140886-001-202606171215.gz",
        storeCode: "001",
        unitPrice: 20,
      }),
    ],
    broaderProofStores: [
      broaderStore("001"),
      broaderStore("005"),
    ],
  };
}

function acceptedCandidate({
  code,
  itemName,
  price,
  quantity,
  sourceFile,
  storeCode,
  unitPrice,
}: {
  code: string;
  itemName: string;
  price: number;
  quantity: number;
  sourceFile: string;
  storeCode: string;
  unitPrice: number;
}) {
  return {
    barcode_kind: code.length === 12 ? "global_upca" : "global_ean13",
    canonical_key: `cp_broader_store_exact_code_${code}`,
    identity_rule: "official_broader_store_global_barcode_with_receipt_unit_cheaper",
    receipt_line_total: unitPrice * quantity,
    receipt_quantity: quantity,
    receipt_unit_price: unitPrice,
    source_rows: [
      {
        barcode_kind: code.length === 12 ? "global_upca" : "global_ean13",
        chain_code: "7290058140886",
        chain_key: "rami_levy",
        item_price: price,
        manufacturer_name: null,
        normalized_source_item_name: itemName,
        price_update_date: "2026-04-07",
        quantity_unit: null,
        quantity_value: null,
        source_file: sourceFile,
        source_item_code: code,
        source_item_name: itemName,
        source_row_ref: `${sourceFile}#row=1&ItemCode=${code}`,
        snapshot_date: "2026-06-17",
        store_code: storeCode,
        store_ref: `store_rami_levy_broader_${storeCode}`,
        unit_of_measure: null,
        unit_price: price,
      },
    ],
  };
}

function broaderStore(storeCode: string) {
  return {
    chain_code: "7290058140886",
    chain_key: "rami_levy",
    external_store_id: storeCode,
    name: `Rami Levy broader proof store ${storeCode}`,
    store_ref: `store_rami_levy_broader_${storeCode}`,
  };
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

function createTempRoot() {
  const tempRoot = mkdtempSync(path.join(tmpdir(), "meital-broader-store-exact-code-"));
  tempRoots.push(tempRoot);
  return tempRoot;
}

function writeJson(tempRoot: string, fileName: string, value: unknown) {
  const filePath = path.join(tempRoot, fileName);
  writeFileSync(filePath, JSON.stringify(value), "utf8");
  return filePath;
}

function buildCurrentGapReport() {
  return {
    artifact: "current_receipt_runtime_gap_report",
    capability_flags: {
      mayActivateAliases: false,
      mayEnableRuntimeFuzzyMatching: false,
      mayPromoteLiveProof: false,
      mayWriteCanonicalProducts: false,
      mayWriteProductAliases: false,
      mayWriteSourceProducts: false,
      mayWriteStorePrices: false,
    },
    rows: [
      candidateRow({
        code: "8410376061772",
        officialPrice: 17.9,
        quantity: 2,
        sourceFile: "PriceFull7290058140886-005-202606171800.gz",
        storeCode: "005",
        unitPrice: 20.9,
      }),
      candidateRow({
        code: "8410376064353",
        officialPrice: 18.9,
        quantity: 6,
        sourceFile: "PriceFull7290058140886-001-202606171215.gz",
        storeCode: "001",
        unitPrice: 20,
      }),
      candidateRow({
        code: "8410376064353",
        officialPrice: 18.9,
        quantity: null,
        sourceFile: "PriceFull7290058140886-001-202606171215.gz",
        storeCode: "001",
        unitPrice: null,
      }),
      {
        decision: {
          status: "blocked_no_strictly_cheaper_official_price",
        },
        receipt_code: "7290000189192",
      },
    ],
  };
}

function candidateRow({
  code,
  officialPrice,
  quantity,
  sourceFile,
  storeCode,
  unitPrice,
}: {
  code: string;
  officialPrice: number;
  quantity: number | null;
  sourceFile: string;
  storeCode: string;
  unitPrice: number | null;
}) {
  return {
    decision: {
      status:
        unitPrice === null
          ? "blocked_unit_price_evidence_missing"
          : "candidate_for_broader_store_exact_code_import",
    },
    parsed_name: "ביסקוויט",
    receipt_code: code,
    receipt_line_total: unitPrice === null || quantity === null ? 20 : unitPrice * quantity,
    receipt_quantity: quantity,
    receipt_unit_price: unitPrice,
    source_evidence: {
      cheapest_official_source_row: {
        chain_key: "rami_levy",
        item_code: code,
        item_name: code === "8410376061772" ? "גולון-ביסקויט ל.גלוט" : "ביסקוויט עם מילוי קר",
        item_price: officialPrice,
        price_update_date: "2026-04-07",
        source_file: sourceFile,
        source_row_ref: `${sourceFile}#row=1&ItemCode=${code}`,
        store_code: storeCode,
      },
    },
  };
}
