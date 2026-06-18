import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, describe, expect, it } from "vitest";

const scriptPath = path.join(
  process.cwd(),
  "scripts/db/import-one-store-exact-code-cheaper-candidates.mjs",
);
const tempRoots: string[] = [];

afterEach(() => {
  for (const tempRoot of tempRoots.splice(0)) {
    rmSync(tempRoot, { force: true, recursive: true });
  }
});

describe("one-store exact-code cheaper import CLI", () => {
  it("dry-runs only reviewed one-store exact-code cheaper candidates", () => {
    const tempRoot = createTempRoot();
    const gapReportPath = writeJson(tempRoot, "gap-report.json", buildGapReport());
    const stagingReportPath = writeJson(tempRoot, "staging-report.json", buildStagingReport());
    const mappingContractPath = writeJson(tempRoot, "mapping-contract.json", buildMappingContract());

    const result = runScript([
      "--gap-report",
      gapReportPath,
      "--staging-report",
      stagingReportPath,
      "--mapping-contract",
      mappingContractPath,
      "--candidate-code",
      "8410376037883",
    ]);

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    const report = JSON.parse(result.stdout);
    expect(report).toMatchObject({
      artifactKind: "one_store_exact_code_cheaper_import_report",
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
        accepted_candidates: 1,
        accepted_source_rows: 1,
        accepted_store_prices: 1,
      },
      policy: {
        import_policy: "one_store_exact_code_cheaper_import_2026_06_19",
        fuzzy_matching_enabled: false,
        no_manual_receipt_codes_as_truth: true,
      },
      rejectedReasonCounts: {
        not_selected_candidate_code: 2,
      },
    });
    expect(report.acceptedCandidatesSample[0]).toMatchObject({
      canonical_key: "cp_one_store_exact_code_8410376037883",
      line_total: 37.2,
      source_rows: [
        {
          chain_key: "rami_levy",
          item_price: 11.9,
          source_item_code: "8410376037883",
          store_ref: "store_rami_levy_ramat_hahayal_dvora_127",
        },
      ],
    });
    expect(report.sourceFiles[0].download_url).toBe(
      "https://url.publishedprices.co.il/file/d/PriceFull7290058140886-055-202606181800.gz",
    );
  });

  it("requires a database target before write mode", () => {
    const tempRoot = createTempRoot();
    const gapReportPath = writeJson(tempRoot, "gap-report.json", buildGapReport());
    const stagingReportPath = writeJson(tempRoot, "staging-report.json", buildStagingReport());
    const mappingContractPath = writeJson(tempRoot, "mapping-contract.json", buildMappingContract());

    const result = runScript(
      [
        "--gap-report",
        gapReportPath,
        "--staging-report",
        stagingReportPath,
        "--mapping-contract",
        mappingContractPath,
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
      "Set TEST_DATABASE_URL or DATABASE_URL before running one-store exact-code cheaper import write/verify mode.",
    );
  });

  it("verifies existing rows only when inactive aliases, source rows, and prices are content-bound", async () => {
    const { verifyImport } = await loadTestExports();

    await expect(verifyImport(fakeImportClient(), buildVerifiedPlan())).resolves.toMatchObject({
      active_aliases_for_imported_barcodes: 0,
      content_bound_alias_rows: 1,
      content_bound_source_products: 1,
      content_bound_store_prices: 1,
      store_prices: 1,
    });

    await expect(
      verifyImport(fakeImportClient({ activeAliasRows: 1 }), buildVerifiedPlan()),
    ).rejects.toThrow("One-store exact-code import must not activate aliases.");
    await expect(
      verifyImport(fakeImportClient({ contentBoundStorePriceRows: 0 }), buildVerifiedPlan()),
    ).rejects.toThrow(
      "One-store import store-price content mismatches: store_rami_levy_ramat_hahayal_dvora_127:8410376037883",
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
  inactiveAliasRows = 1,
} = {}): FakeImportClient {
  return {
    async query(sql) {
      if (sql.includes("content_bound_alias_rows")) {
        return {
          rows: [
            {
              active_alias_rows: activeAliasRows,
              alias_content_mismatches:
                contentBoundAliasRows === 1 ? [] : ["8410376037883"],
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
        const mismatchRef = "store_rami_levy_ramat_hahayal_dvora_127:8410376037883";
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
      {
        barcode_kind: "global_ean13",
        canonical_key: "cp_one_store_exact_code_8410376037883",
        identity_rule: "official_one_selected_store_global_barcode_with_receipt_line_cheaper",
        line_total: 37.2,
        receipt_refs: [{ receipt_id: "ignored_local_receipt_023", row_id: "parsed_row_03" }],
        source_rows: [
          {
            barcode_kind: "global_ean13",
            chain_code: "7290058140886",
            chain_key: "rami_levy",
            item_price: 11.9,
            manufacturer_name: "GULLON",
            normalized_source_item_name: "עוגיות שוקולד ציפס ל",
            price_update_date: "2026-04-07",
            quantity_unit: "גרמים",
            quantity_value: 130,
            source_file: "PriceFull7290058140886-055-202606181800.gz",
            source_item_code: "8410376037883",
            source_item_name: "עוגיות שוקולד ציפס ל",
            source_row_ref:
              "PriceFull7290058140886-055-202606181800.gz#row=7718&ItemCode=8410376037883",
            snapshot_date: "2026-06-18",
            store_ref: "store_rami_levy_ramat_hahayal_dvora_127",
            unit_of_measure: "100 גרם",
            unit_price: 0.09,
          },
        ],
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
  const tempRoot = mkdtempSync(path.join(tmpdir(), "meital-one-store-exact-code-"));
  tempRoots.push(tempRoot);
  return tempRoot;
}

function writeJson(tempRoot: string, fileName: string, value: unknown) {
  const filePath = path.join(tempRoot, fileName);
  writeFileSync(filePath, JSON.stringify(value), "utf8");
  return filePath;
}

function buildMappingContract() {
  return {
    chain_store_prerequisites: [
      {
        chain_code: "7290027600007",
        chain_key: "shufersal",
        external_store_id: "179",
        store_ref: "store_shufersal_express_ramat_gan_haraa_152",
      },
      {
        chain_code: "7290058140886",
        chain_key: "rami_levy",
        external_store_id: "055",
        store_ref: "store_rami_levy_ramat_hahayal_dvora_127",
      },
    ],
  };
}

function buildGapReport() {
  return {
    artifact: "receipt_overlap_gap_source_review_report",
    capability_flags: {
      mayActivateAliases: false,
      mayEnableFuzzyMatching: false,
      mayPromoteLiveProof: false,
      mayWriteCanonicalProducts: false,
      mayWriteProductAliases: false,
      mayWriteSourceProducts: false,
      mayWriteStorePrices: false,
    },
    gap_decisions: [
      gapDecision({
        code: "8410376037883",
        lineTotal: 37.2,
        price: 11.9,
        sourceRowRef:
          "PriceFull7290058140886-055-202606181800.gz#row=7718&ItemCode=8410376037883",
      }),
      gapDecision({
        code: "7290000189192",
        lineTotal: 15.9,
        price: 21.9,
        sourceRowRef:
          "PriceFull7290058140886-055-202606181800.gz#row=7719&ItemCode=7290000189192",
      }),
      gapDecision({
        code: "9999999999999",
        lineTotal: 10,
        price: 5,
        sourceRowRef:
          "PriceFull7290058140886-055-202606181800.gz#row=999&ItemCode=9999999999999",
      }),
    ],
  };
}

function gapDecision({
  code,
  lineTotal,
  price,
  sourceRowRef,
}: {
  code: string;
  lineTotal: number;
  price: number;
  sourceRowRef: string;
}) {
  return {
    decisions: {
      cheaper_finding_status:
        price < lineTotal
          ? "reviewable_one_store_exact_code_cheaper_evidence"
          : "not_cheaper",
      may_activate_alias: false,
    },
    evidence_quality: {
      all_selected_rows_global_barcode: true,
      cheapest_one_store_exact_code_price: {
        item_price: price,
        line_total: lineTotal,
        source_row_ref: sourceRowRef,
      },
      one_store_exact_code_price_is_cheaper: price < lineTotal,
    },
    receipt_code: code,
    receipt_code_shape: "global_ean13_shape",
    receipt_refs: [
      {
        line_total: lineTotal,
        parsed_name: "עוגיות שוקולד ציפ",
        receipt_id: "ignored_local_receipt_023",
        row_id: "parsed_row_03",
      },
    ],
  };
}

function buildStagingReport() {
  return {
    artifactKind: "official_catalog_staging_report",
    capabilityFlags: {
      canonicalWritesAllowed: false,
      productAliasesWritten: false,
      sourceProductsWritten: false,
      storePricesWritten: false,
    },
    sourceFiles: [
      {
        chain_key: "rami_levy",
        download_url:
          "https://url.publishedprices.co.il/file/d/PriceFull7290058140886-055-202606181800.gz?dm=0",
        external_store_id: "055",
        source_file: "PriceFull7290058140886-055-202606181800.gz",
      },
    ],
    stagingRows: [
      row({
        code: "8410376037883",
        name: "עוגיות שוקולד ציפס ל",
        price: 11.9,
        rowNumber: 7718,
      }),
      row({
        code: "7290000189192",
        name: "לא זול",
        price: 21.9,
        rowNumber: 7719,
      }),
    ],
  };
}

function row({
  code,
  name,
  price,
  rowNumber,
}: {
  code: string;
  name: string;
  price: number;
  rowNumber: number;
}) {
  const sourceFile = "PriceFull7290058140886-055-202606181800.gz";
  return {
    chain_code: "7290058140886",
    chain_key: "rami_levy",
    code_classification: {
      barcodeKind: "global_ean13",
      isWeighted: false,
    },
    item_code: code,
    item_name: name,
    item_price: price,
    manufacturer_name: "GULLON",
    normalized_name: name,
    price_update_date: "2026-04-07",
    quantity_unit: "גרמים",
    quantity_value: 130,
    row_number: rowNumber,
    snapshot_date: "2026-06-18",
    source_file: sourceFile,
    source_row_ref: `${sourceFile}#row=${rowNumber}&ItemCode=${code}`,
    store_code: "055",
    unit_of_measure: "100 גרם",
    unit_price: 0.09,
  };
}
