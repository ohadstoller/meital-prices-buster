import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const scriptPath = path.join(process.cwd(), "scripts/db/import-selected-store-catalog-expansion.mjs");
const tempRoots: string[] = [];

afterEach(() => {
  for (const tempRoot of tempRoots.splice(0)) {
    rmSync(tempRoot, { force: true, recursive: true });
  }
});

describe("selected-store catalog expansion CLI", () => {
  it("dry-runs only both-selected-store global barcode candidates", () => {
    const tempRoot = createTempRoot();
    const stagingReportPath = writeJson(tempRoot, "staging-report.json", buildStagingReport());
    const mappingContractPath = writeJson(tempRoot, "mapping-contract.json", buildMappingContract());
    const fixturePath = writeJson(tempRoot, "fixture.json", {
      barcode_alias_candidates: [
        {
          normalized_alias: "7290119373048",
        },
      ],
    });

    const result = runScript([
      "--staging-report",
      stagingReportPath,
      "--mapping-contract",
      mappingContractPath,
      "--fixture",
      fixturePath,
    ]);

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    const report = JSON.parse(result.stdout);
    expect(report).toMatchObject({
      artifactKind: "selected_store_catalog_expansion_report",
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
        accepted_source_rows: 2,
        accepted_store_prices: 2,
        selected_stores: 2,
      },
      policy: {
        fuzzy_matching_enabled: false,
        no_manual_receipt_codes_as_truth: true,
      },
      rejectedReasonCounts: {
        existing_exact_code_in_seed_fixture: 1,
        invalid_quantity_value: 1,
        missing_selected_store_code: 1,
        "unsupported_barcode_kind:chain_private": 1,
      },
    });
    expect(report.identityCompatibility).toMatchObject({
      status: "report_only_cross_store_identity_field_disagreements_present",
      counts: {
        accepted_candidates: 1,
        normalized_name_disagreement_candidates: 1,
      },
      blockerSemantics: expect.stringContaining("cannot approve aliases"),
    });
    expect(report.identityCompatibility.samples[0]).toMatchObject({
      canonical_key: "cp_catalog_8410376061772",
      issues: ["normalized_name_disagreement"],
    });
    expect(report.sourceFiles[0].download_url).toBe(
      "https://pricesprodpublic.blob.core.windows.net/pricefull/PriceFull7290027600007-007-179-20260618-030000.gz",
    );
    expect(report.acceptedCandidatesSample[0]).toMatchObject({
      canonical_key: "cp_catalog_8410376061772",
      identity_rule: "same_valid_global_barcode_in_both_locked_selected_stores",
      source_rows: [
        {
          chain_key: "shufersal",
          source_item_code: "8410376061772",
          store_ref: "store_shufersal_express_ramat_gan_haraa_152",
        },
        {
          chain_key: "rami_levy",
          source_item_code: "8410376061772",
          store_ref: "store_rami_levy_ramat_hahayal_dvora_127",
        },
      ],
    });
  });

  it("requires a database target before write mode", () => {
    const tempRoot = createTempRoot();
    const stagingReportPath = writeJson(tempRoot, "staging-report.json", buildStagingReport());
    const mappingContractPath = writeJson(tempRoot, "mapping-contract.json", buildMappingContract());
    const fixturePath = writeJson(tempRoot, "fixture.json", { barcode_alias_candidates: [] });

    const result = runScript(
      [
        "--staging-report",
        stagingReportPath,
        "--mapping-contract",
        mappingContractPath,
        "--fixture",
        fixturePath,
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
      "Set TEST_DATABASE_URL or DATABASE_URL before running selected-store catalog expansion write/verify mode.",
    );
  });

  it("keeps source_product updates guarded against existing truth-row conflicts", () => {
    const scriptSource = readFileSync(scriptPath, "utf8");

    expect(scriptSource).toContain("is not owned by");
    expect(scriptSource).toContain("canonical key mismatch");
    expect(scriptSource).toContain("store ref mismatch");
    expect(scriptSource).not.toContain("ON CONFLICT (chain_id, source_item_code) DO UPDATE");
  });
});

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
  const tempRoot = mkdtempSync(path.join(tmpdir(), "meital-catalog-expansion-"));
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
        chain_key: "shufersal",
        download_url:
          "https://pricesprodpublic.blob.core.windows.net/pricefull/PriceFull7290027600007-007-179-20260618-030000.gz?sig=do-not-commit",
        external_store_id: "179",
        source_file: "PriceFull7290027600007-007-179-20260618-030000.gz",
      },
      {
        chain_key: "rami_levy",
        external_store_id: "055",
        source_file: "PriceFull7290058140886-055-202606181800.gz",
      },
    ],
    stagingRows: [
      row({
        chainCode: "7290027600007",
        chainKey: "shufersal",
        code: "8410376061772",
        name: "טורטיות שוקולד צ׳פ",
        price: 37.2,
        rowNumber: 1,
        sourceFile: "PriceFull7290027600007-007-179-20260618-030000.gz",
        storeCode: "179",
      }),
      row({
        chainCode: "7290058140886",
        chainKey: "rami_levy",
        code: "8410376061772",
        name: "טורטיות שוקולד צ׳פ גרם",
        price: 32.9,
        rowNumber: 2,
        sourceFile: "PriceFull7290058140886-055-202606181800.gz",
        storeCode: "055",
      }),
      row({
        chainCode: "7290027600007",
        chainKey: "shufersal",
        code: "7290119373048",
        name: "קיים כבר",
        price: 10.7,
        rowNumber: 3,
        sourceFile: "PriceFull7290027600007-007-179-20260618-030000.gz",
        storeCode: "179",
      }),
      row({
        chainCode: "7290027600007",
        chainKey: "shufersal",
        code: "7290000189192",
        name: "רק רשת אחת",
        price: 15.9,
        rowNumber: 4,
        sourceFile: "PriceFull7290027600007-007-179-20260618-030000.gz",
        storeCode: "179",
      }),
      row({
        barcodeKind: "chain_private",
        chainCode: "7290058140886",
        chainKey: "rami_levy",
        code: "12345",
        name: "קוד פרטי",
        price: 5.5,
        rowNumber: 5,
        sourceFile: "PriceFull7290058140886-055-202606181800.gz",
        storeCode: "055",
      }),
      row({
        chainCode: "7290058140886",
        chainKey: "rami_levy",
        code: "8410376061772",
        name: "טורטיות כמות לא תקינה",
        price: 32.9,
        quantityValue: 0,
        rowNumber: 6,
        sourceFile: "PriceFull7290058140886-055-202606181800.gz",
        storeCode: "055",
      }),
    ],
  };
}

function row({
  barcodeKind = "global_ean13",
  chainCode,
  chainKey,
  code,
  name,
  price,
  rowNumber,
  sourceFile,
  storeCode,
  quantityValue = null,
}: {
  barcodeKind?: string;
  chainCode: string;
  chainKey: string;
  code: string;
  name: string;
  price: number;
  rowNumber: number;
  sourceFile: string;
  storeCode: string;
  quantityValue?: number | null;
}) {
  return {
    chain_code: chainCode,
    chain_key: chainKey,
    code_classification: {
      barcodeKind,
      isWeighted: false,
    },
    item_code: code,
    item_name: name,
    item_price: price,
    manufacturer_name: null,
    normalized_name: name,
    price_update_date: "2026-06-18",
    quantity_unit: null,
    quantity_value: quantityValue,
    row_number: rowNumber,
    snapshot_date: "2026-06-18",
    source_file: sourceFile,
    source_row_ref: `${sourceFile}#row=${rowNumber}&ItemCode=${code}`,
    store_code: storeCode,
    unit_of_measure: null,
    unit_price: null,
  };
}
