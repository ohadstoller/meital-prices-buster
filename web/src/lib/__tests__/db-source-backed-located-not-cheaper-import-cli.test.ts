import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, describe, expect, it } from "vitest";

const scriptPath = path.join(
  process.cwd(),
  "scripts/db/import-source-backed-located-not-cheaper-candidates.mjs",
);
const tempRoots: string[] = [];

afterEach(() => {
  for (const tempRoot of tempRoots.splice(0)) {
    rmSync(tempRoot, { force: true, recursive: true });
  }
});

describe("source-backed located-not-cheaper import CLI", () => {
  it("dry-runs only exact-code source-backed rows that are not customer-facing cheaper evidence", () => {
    const tempRoot = createTempRoot();
    const sourceCoveragePath = writeJson(
      tempRoot,
      "source-coverage.json",
      buildSourceCoverageReport(),
    );

    const result = runScript([
      "--source-coverage-report",
      sourceCoveragePath,
      "--runtime-snapshot-date",
      "2026-06-19",
    ]);

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    const report = JSON.parse(result.stdout);
    expect(report).toMatchObject({
      artifactKind: "source_backed_located_not_cheaper_import_report",
      mode: "dry-run",
      status: "dry_run_valid",
      capabilityFlags: {
        activeAliasesWritten: false,
        aliasActivationAllowed: false,
        canonicalProductsWritten: false,
        customerFacingCheaperEligible: false,
        fuzzyMatchingAllowed: false,
        liveProofPromoted: false,
        sourceProductsWritten: false,
        storePricesWritten: false,
      },
      counts: {
        accepted_candidates: 1,
        accepted_source_rows: 1,
        accepted_store_prices: 1,
        located_proof_stores: 1,
      },
      policy: {
        customer_facing_cheaper_eligible: false,
        fuzzy_matching_enabled: false,
        identity_rule: "official_source_backed_global_code_located_not_cheaper",
        import_policy: "source_backed_located_not_cheaper_import_2026_06_21",
        no_manual_receipt_codes_as_truth: true,
      },
      rejectedReasonCounts: {
        already_customer_facing_cheaper_evidence: 1,
        matched_seed_source_already_located: 1,
        not_source_backed_not_cheaper_candidate: 1,
      },
    });
    expect(report.acceptedCandidatesSample).toEqual([
      expect.objectContaining({
        canonical_key: "cp_source_backed_located_not_cheaper_7296073515357",
        customer_facing_cheaper_eligible: false,
        receipt_code: "7296073515357",
        source_rows: [
          expect.objectContaining({
            chain_key: "shufersal",
            item_price: 10,
            source_item_code: "7296073515357",
            store_ref: "store_shufersal_located_001",
          }),
        ],
      }),
    ]);
  });

  it("requires a database target before write mode", () => {
    const tempRoot = createTempRoot();
    const sourceCoveragePath = writeJson(
      tempRoot,
      "source-coverage.json",
      buildSourceCoverageReport(),
    );

    const result = runScript(
      [
        "--source-coverage-report",
        sourceCoveragePath,
        "--runtime-snapshot-date",
        "2026-06-19",
        "--write",
      ],
      {
        DATABASE_URL: undefined,
        TEST_DATABASE_URL: undefined,
      },
    );

    expect(result.status).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain(
      "Set TEST_DATABASE_URL or DATABASE_URL before running source-backed located-not-cheaper import write/verify mode.",
    );
  });

  it("rejects source coverage reports that enable matching capability flags", () => {
    const tempRoot = createTempRoot();
    const sourceCoverage = buildSourceCoverageReport();
    sourceCoverage.capability_flags.mayEnableRuntimeCandidateMatching = true;
    const sourceCoveragePath = writeJson(tempRoot, "source-coverage.json", sourceCoverage);

    const result = runScript([
      "--source-coverage-report",
      sourceCoveragePath,
      "--runtime-snapshot-date",
      "2026-06-19",
    ]);

    expect(result.status).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain(
      "Source coverage report must keep fuzzy/runtime candidate matching disabled.",
    );
  });

  it("requires an explicit runtime snapshot date", () => {
    const tempRoot = createTempRoot();
    const sourceCoveragePath = writeJson(
      tempRoot,
      "source-coverage.json",
      buildSourceCoverageReport(),
    );

    const result = runScript(["--source-coverage-report", sourceCoveragePath]);

    expect(result.status).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain(
      "Set --runtime-snapshot-date before running source-backed located-not-cheaper import.",
    );
  });

  it("can anchor located-only prices to the runtime catalog snapshot date", () => {
    const tempRoot = createTempRoot();
    const sourceCoveragePath = writeJson(
      tempRoot,
      "source-coverage.json",
      buildSourceCoverageReport(),
    );

    const result = runScript([
      "--source-coverage-report",
      sourceCoveragePath,
      "--runtime-snapshot-date",
      "2026-06-19",
      "--report-detail",
      "full",
    ]);

    expect(result.status).toBe(0);
    const report = JSON.parse(result.stdout);
    expect(report.acceptedCandidates[0].source_rows[0]).toMatchObject({
      source_file_snapshot_date: "2026-06-17",
      snapshot_date: "2026-06-19",
    });
    expect(report.policy.runtime_snapshot_date).toBe("2026-06-19");
  });

  it("verifies existing located-only rows only when content-bound and aliases inactive", async () => {
    const { verifyImport } = await loadTestExports();

    await expect(verifyImport(fakeImportClient(), buildVerifiedPlan())).resolves.toMatchObject({
      active_aliases_for_imported_barcodes: 0,
      content_bound_alias_rows: 1,
      content_bound_source_products: 1,
      content_bound_store_prices: 1,
      content_bound_store_rows: 1,
      inactive_product_aliases: 1,
      located_proof_stores: 1,
      source_products: 1,
      store_prices: 1,
    });

    await expect(
      verifyImport(fakeImportClient({ activeAliasRows: 1 }), buildVerifiedPlan()),
    ).rejects.toThrow("Source-backed located-not-cheaper import must not activate aliases.");
    await expect(
      verifyImport(fakeImportClient({ contentBoundStorePriceRows: 0 }), buildVerifiedPlan()),
    ).rejects.toThrow(
      "Source-backed located-not-cheaper import store-price content mismatches: store_shufersal_located_001:7296073515357",
    );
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
  contentBoundAliasRows = 1,
  contentBoundSourceRows = 1,
  contentBoundStorePriceRows = 1,
  contentBoundStoreRows = 1,
  inactiveAliasRows = 1,
} = {}): FakeImportClient {
  return {
    async query(sql) {
      if (sql.includes("content_bound_store_rows")) {
        return {
          rows: [
            {
              content_bound_store_rows: contentBoundStoreRows,
              located_proof_stores: 1,
              missing_stores: [],
              store_content_mismatches:
                contentBoundStoreRows === 1 ? [] : ["store_shufersal_located_001"],
              target_count: 1,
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
                contentBoundAliasRows === 1 ? [] : ["7296073515357"],
              alias_rows: 1,
              content_bound_alias_rows: contentBoundAliasRows,
              inactive_alias_rows: inactiveAliasRows,
              missing_aliases: [],
              target_count: 1,
            },
          ],
        };
      }

      if (sql.includes("content_bound_store_prices")) {
        const mismatchRef = "store_shufersal_located_001:7296073515357";
        return {
          rows: [
            {
              content_bound_source_products: contentBoundSourceRows,
              content_bound_store_prices: contentBoundStorePriceRows,
              missing_prices: [],
              missing_sources: [],
              source_content_mismatches: contentBoundSourceRows === 1 ? [] : [mismatchRef],
              source_products: 1,
              store_price_content_mismatches:
                contentBoundStorePriceRows === 1 ? [] : [mismatchRef],
              store_prices: 1,
              target_count: 1,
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
        code: "7296073515357",
        itemName: "פיתות אסליות 5*100גרם",
        price: 10,
        sourceFile: "PriceFull7290027600007-001-001-20260617-030717.gz",
        storeCode: "001",
      }),
    ],
    locatedProofStores: [
      {
        chain_code: "7290027600007",
        chain_key: "shufersal",
        external_store_id: "001",
        name: "Shufersal located-only proof store 001",
        store_ref: "store_shufersal_located_001",
      },
    ],
  };
}

function acceptedCandidate({
  code,
  itemName,
  price,
  sourceFile,
  storeCode,
}: {
  code: string;
  itemName: string;
  price: number;
  sourceFile: string;
  storeCode: string;
}) {
  return {
    barcode_kind: "global_ean13",
    canonical_key: `cp_source_backed_located_not_cheaper_${code}`,
    customer_facing_cheaper_eligible: false,
    identity_rule: "official_source_backed_global_code_located_not_cheaper",
    receipt_code: code,
    receipt_line_total: null,
    receipt_quantity: null,
    receipt_unit_price: null,
    source_rows: [
      {
        barcode_kind: "global_ean13",
        chain_code: "7290027600007",
        chain_key: "shufersal",
        item_price: price,
        normalized_source_item_name: itemName,
        price_update_date: "2024-12-11",
        source_file: sourceFile,
        source_file_snapshot_date: "2026-06-17",
        source_item_code: code,
        source_item_name: itemName,
        source_row_ref: `${sourceFile}#row=5231&ItemCode=${code}`,
        snapshot_date: "2026-06-17",
        store_code: storeCode,
        store_ref: `store_shufersal_located_${storeCode}`,
        unit_price: price,
      },
    ],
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
  const tempRoot = mkdtempSync(path.join(tmpdir(), "meital-source-backed-located-"));
  tempRoots.push(tempRoot);
  return tempRoot;
}

function writeJson(tempRoot: string, fileName: string, value: unknown) {
  const filePath = path.join(tempRoot, fileName);
  writeFileSync(filePath, JSON.stringify(value), "utf8");
  return filePath;
}

function buildSourceCoverageReport() {
  return {
    artifact: "receipt_corpus_source_coverage_report",
    capability_flags: {
      mayActivateAliases: false,
      mayEnableRuntimeCandidateMatching: false,
      mayEnableRuntimeFuzzyMatching: false,
      mayPromoteLiveProof: false,
      mayWriteCanonicalProducts: false,
      mayWriteProductAliases: false,
      mayWriteSourceProducts: false,
      mayWriteStorePrices: false,
    },
    rows: [
      locatedNotCheaperRow("7296073515357"),
      {
        ...locatedNotCheaperRow("7290000189192"),
        matched_seed_source: true,
        unmatched_reason: "matched_source_not_cheaper",
      },
      {
        ...locatedNotCheaperRow("8410376061772"),
        decision: {
          next_action: "keep_current_customer_facing_match",
          status: "already_customer_facing_cheaper_evidence",
        },
      },
      {
        decision: {
          status: "blocked_no_source_evidence",
        },
        receipt_code: "7299999999999",
        source_evidence: {
          exact_code_source_row_count: 0,
        },
      },
    ],
  };
}

function locatedNotCheaperRow(code: string) {
  return {
    decision: {
      blockers: ["official_source_price_is_not_strictly_cheaper_than_receipt_unit_price"],
      next_action: "keep_unmatched_or_filtered",
      status: "blocked_no_strictly_cheaper_official_price",
    },
    matched_seed_source: false,
    parsed_name: "פיתו אסליות 5ית",
    receipt_code: code,
    receipt_code_shape: "global_ean13_shape",
    receipt_id: "ignored_local_receipt_019",
    receipt_line_total: null,
    receipt_quantity: null,
    receipt_unit_price: null,
    row_id: "parsed_row_01",
    source_evidence: {
      cheapest_official_source_row: {
        chain_key: "shufersal",
        item_code: code,
        item_name: "פיתות אסליות 5*100גרם",
        item_price: 10,
        price_update_date: "2024-12-11",
        source_file: "PriceFull7290027600007-001-001-20260617-030717.gz",
        source_row_ref: `PriceFull7290027600007-001-001-20260617-030717.gz#row=5231&ItemCode=${code}`,
        store_code: "001",
      },
      cheapest_official_unit_price: 10,
      exact_code_source_row_count: 10,
    },
    unmatched_reason: "no_seed_source_match",
  };
}
