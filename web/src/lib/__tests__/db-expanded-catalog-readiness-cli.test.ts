import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const scriptPath = path.join(process.cwd(), "scripts/db/report-expanded-catalog-readiness.mjs");
const tempRoots: string[] = [];

afterEach(() => {
  for (const tempRoot of tempRoots.splice(0)) {
    rmSync(tempRoot, { force: true, recursive: true });
  }
});

describe("expanded catalog readiness CLI", () => {
  it("reports blocked-valid searchable catalog readiness without clearing release gates", () => {
    const tempRoot = createTempRoot();
    const importReportPath = writeJson(tempRoot, "import-report.json", buildImportReport());
    const snapshotPath = writeJson(tempRoot, "snapshot.json", buildSnapshot());
    const result = runScript(["--import-report", importReportPath, "--db-snapshot", snapshotPath]);

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    const report = JSON.parse(result.stdout);

    expect(report).toMatchObject({
      artifactKind: "expanded_catalog_readiness_report",
      mode: "read-only",
      status: "local_runtime_exact_code_eligible",
      validation: {
        activeImportedBarcodeAliasesZero: true,
        contentBoundAliasRowsMatchReport: true,
        contentBoundSourceRowsMatchReport: true,
        contentBoundStorePriceRowsMatchReport: true,
      },
      promotionContract: {
        currentState: "local_runtime_exact_code_eligible",
        states: {
          diagnosticOnly: {
            eligible: true,
          },
          localRuntimeExactCodeEligible: {
            eligible: true,
          },
          liveRuntimeExactCodeEligible: {
            eligible: false,
          },
          customerFacingCheaperEligible: {
            eligible: false,
          },
        },
      },
      capabilityFlags: {
        expandedCatalogSearchRowsAvailable: true,
        mayUseForLocalRuntimeExactCodeDiagnostic: true,
        mayUseForLocalRuntimeExactCodeLookup: true,
        mayUseForLiveRuntimeExactCodeLookup: false,
        mayUseForCustomerFacingCheaperEvidence: false,
        mayActivateAliases: false,
        mayClaimArbitraryHebrewReceiptSupport: false,
        mayEnableFuzzyMatching: false,
        mayPromoteLiveProof: false,
        mayUseForRuntimeExactCodeLookup: true,
        releaseGateCleared: false,
        runtimeUseScope: "local_runtime_exact_code_eligible",
      },
      strictVerification: {
        passed: true,
      },
    });
    expect(report.blockers).toEqual(
      expect.arrayContaining([
        "active_aliases_require_separate_manifest_evaluator_gate",
        "runtime_fuzzy_matching_disabled",
        "skipped_conflicting_candidates_require_review:1",
      ]),
    );
  });

  it("invalidates readiness when imported barcode aliases become active", () => {
    const tempRoot = createTempRoot();
    const importReportPath = writeJson(tempRoot, "import-report.json", buildImportReport());
    const snapshotPath = writeJson(
      tempRoot,
      "snapshot.json",
      buildSnapshot({
        active_aliases_for_imported_barcodes: 1,
        inactive_product_aliases: 1,
      }),
    );
    const result = runScript(["--import-report", importReportPath, "--db-snapshot", snapshotPath]);

    expect(result.status).toBe(1);
    expect(result.stderr).toBe("");
    const report = JSON.parse(result.stdout);

    expect(report.status).toBe("invalid_expanded_catalog_readiness");
    expect(report.invalidReasons).toEqual(
      expect.arrayContaining([
        "count_drift:inactive_product_aliases:expected_2:actual_1",
        "active_imported_barcode_aliases:1",
      ]),
    );
    expect(report.capabilityFlags.mayPromoteLiveProof).toBe(false);
  });

  it("invalidates readiness when content-bound source or price rows drift", () => {
    const tempRoot = createTempRoot();
    const importReportPath = writeJson(tempRoot, "import-report.json", buildImportReport());
    const snapshotPath = writeJson(
      tempRoot,
      "snapshot.json",
      buildSnapshot({
        content_bound_source_products: 1,
        content_bound_store_prices: 1,
      }),
    );
    const result = runScript(["--import-report", importReportPath, "--db-snapshot", snapshotPath]);

    expect(result.status).toBe(1);
    expect(result.stderr).toBe("");
    const report = JSON.parse(result.stdout);

    expect(report.invalidReasons).toEqual(
      expect.arrayContaining([
        "count_drift:content_bound_source_products:expected_2:actual_1",
        "count_drift:content_bound_store_prices:expected_2:actual_1",
      ]),
    );
  });

  it("invalidates readiness when observed snapshot freshness drifts from the import report", () => {
    const tempRoot = createTempRoot();
    const importReportPath = writeJson(tempRoot, "import-report.json", buildImportReport());
    const snapshotPath = writeJson(
      tempRoot,
      "snapshot.json",
      buildSnapshot({
        latest_import_snapshot_date: "2026-06-18",
        price_snapshot_date_range: {
          max: "2026-06-18",
          min: "2026-06-18",
        },
      }),
    );
    const result = runScript(["--import-report", importReportPath, "--db-snapshot", snapshotPath]);

    expect(result.status).toBe(1);
    expect(result.stderr).toBe("");
    const report = JSON.parse(result.stdout);

    expect(report.invalidReasons).toEqual(
      expect.arrayContaining([
        "import_snapshot_date_drift:expected_2026-06-19:actual_2026-06-18",
        "price_snapshot_min_date_drift:expected_2026-06-19:actual_2026-06-18",
        "price_snapshot_max_date_drift:expected_2026-06-19:actual_2026-06-18",
      ]),
    );
    expect(report.capabilityFlags.expandedCatalogSearchRowsAvailable).toBe(false);
    expect(report.capabilityFlags.runtimeUseScope).toBe("blocked");
  });

  it("invalidates readiness when strict target-level import verification fails", () => {
    const tempRoot = createTempRoot();
    const importReportPath = writeJson(tempRoot, "import-report.json", buildImportReport());
    const snapshotPath = writeJson(
      tempRoot,
      "snapshot.json",
      buildSnapshot(
        {},
        {
          error: "Catalog search store-price content mismatches: store:code",
          passed: false,
        },
      ),
    );
    const result = runScript(["--import-report", importReportPath, "--db-snapshot", snapshotPath]);

    expect(result.status).toBe(1);
    expect(result.stderr).toBe("");
    const report = JSON.parse(result.stdout);

    expect(report.invalidReasons).toEqual(
      expect.arrayContaining([
        "strict_catalog_search_verify_failed:Catalog search store-price content mismatches: store:code",
      ]),
    );
    expect(report.validation.strictImportVerificationPassed).toBe(false);
    expect(report.capabilityFlags.mayRunLocalSmokeAsDiagnostic).toBe(false);
  });

  it("rejects import reports that claim fuzzy or live proof capability", () => {
    const tempRoot = createTempRoot();
    const importReportPath = writeJson(
      tempRoot,
      "import-report.json",
      buildImportReport({
        capabilityFlags: {
          ...baseCapabilityFlags(),
          fuzzyMatchingAllowed: true,
        },
      }),
    );
    const snapshotPath = writeJson(tempRoot, "snapshot.json", buildSnapshot());
    const result = runScript(["--import-report", importReportPath, "--db-snapshot", snapshotPath]);

    expect(result.status).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain("Import report capability flags are not fail-closed.");
  });

  it("rejects import reports without pinned snapshot metadata", () => {
    const tempRoot = createTempRoot();
    const importReport = buildImportReport();
    importReport.inputRefs = {
      snapshot_date: "",
      snapshot_id: "",
    };
    const importReportPath = writeJson(tempRoot, "import-report.json", importReport);
    const snapshotPath = writeJson(tempRoot, "snapshot.json", buildSnapshot());
    const result = runScript(["--import-report", importReportPath, "--db-snapshot", snapshotPath]);

    expect(result.status).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain(
      "Import report must include inputRefs.snapshot_id for pinned readiness verification.",
    );
  });

  it("invalidates readiness when strict verification checks a different snapshot", () => {
    const tempRoot = createTempRoot();
    const importReportPath = writeJson(tempRoot, "import-report.json", buildImportReport());
    const snapshotPath = writeJson(
      tempRoot,
      "snapshot.json",
      buildSnapshot(
        {},
        {
          checkedImportSnapshotDate: "2026-06-18",
          checkedImportSnapshotId: "10",
          passed: true,
        },
      ),
    );
    const result = runScript(["--import-report", importReportPath, "--db-snapshot", snapshotPath]);

    expect(result.status).toBe(1);
    expect(result.stderr).toBe("");
    const report = JSON.parse(result.stdout);

    expect(report.invalidReasons).toEqual(
      expect.arrayContaining([
        "strict_verification_snapshot_id_drift:expected_fixture:actual_10",
        "strict_verification_snapshot_date_drift:expected_2026-06-19:actual_2026-06-18",
      ]),
    );
  });

  it("requires a database target when no fixture snapshot is provided", () => {
    const tempRoot = createTempRoot();
    const importReportPath = writeJson(tempRoot, "import-report.json", buildImportReport());
    const result = runScript(["--import-report", importReportPath], {
      DATABASE_URL: undefined,
      TEST_DATABASE_URL: undefined,
    });

    expect(result.status).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain(
      "Set TEST_DATABASE_URL or DATABASE_URL before running expanded catalog readiness against Postgres.",
    );
  });
});

function createTempRoot() {
  const tempRoot = mkdtempSync(path.join(tmpdir(), "meital-expanded-catalog-readiness-"));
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

function buildImportReport(overrides: Record<string, unknown> = {}) {
  return {
    artifactKind: "selected_store_catalog_search_import_report",
    artifactVersion: "1.0",
    blockers: [
      "active_aliases_still_require_manifest_evaluator_gate",
      "runtime_fuzzy_matching_disabled",
    ],
    capabilityFlags: baseCapabilityFlags(),
    counts: {
      accepted_new_candidates: 2,
      accepted_new_source_rows: 2,
      blocked_candidates: 3,
      selected_stores: 2,
    },
    databaseCounts: {
      active_aliases_for_imported_barcodes: 0,
      content_bound_alias_rows: 2,
      content_bound_source_products: 2,
      content_bound_store_prices: 2,
      inactive_product_aliases: 2,
      skipped_conflicting_candidates: 1,
      source_products: 2,
      store_prices: 2,
    },
    inputRefs: {
      snapshot_date: "2026-06-19",
      snapshot_id: "fixture",
    },
    mode: "verify-only",
    policy: {
      arbitrary_hebrew_receipt_support_claimed: false,
      customer_facing_cheaper_evidence_requires_strictly_cheaper_price: true,
      fuzzy_matching_enabled: false,
      import_policy: "selected_store_catalog_search_import_2026_06_19",
      no_manual_receipt_codes_as_truth: true,
    },
    selectedStores: [
      {
        chainCode: "7290027600007",
        chainKey: "shufersal",
        externalStoreId: "179",
        storeRef: "store_shufersal_express_ramat_gan_haraa_152",
      },
      {
        chainCode: "7290058140886",
        chainKey: "rami_levy",
        externalStoreId: "055",
        storeRef: "store_rami_levy_ramat_hahayal_dvora_127",
      },
    ],
    status: "verification_completed",
    ...overrides,
  };
}

function baseCapabilityFlags() {
  return {
    activeAliasesWritten: false,
    aliasActivationAllowed: false,
    canonicalProductsWritten: false,
    fuzzyMatchingAllowed: false,
    liveProofPromoted: false,
    sourceProductsWritten: false,
    storePricesWritten: false,
  };
}

function buildSnapshot(
  overrides: Record<string, unknown> = {},
  strictVerification: Record<string, unknown> = {
    checkedImportSnapshotDate: "2026-06-19",
    checkedImportSnapshotId: "fixture",
    passed: true,
  },
) {
  return {
    databaseCounts: {
      active_aliases_for_imported_barcodes: 0,
      content_bound_alias_rows: 2,
      content_bound_source_products: 2,
      content_bound_store_prices: 2,
      imported_canonical_keys: 2,
      import_snapshots: 1,
      inactive_product_aliases: 2,
      latest_import_snapshot_date: "2026-06-19",
      price_snapshot_date_range: {
        max: "2026-06-19",
        min: "2026-06-19",
      },
      selected_store_refs: 2,
      skipped_conflicting_candidates: 1,
      source_products: 2,
      store_prices: 2,
      ...overrides,
    },
    loadedFrom: "fixture",
    strictVerification,
  };
}
