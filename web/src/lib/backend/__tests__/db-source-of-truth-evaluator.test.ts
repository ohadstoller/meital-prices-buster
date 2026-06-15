import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { describe, expect, it } from "vitest";

import {
  buildDbSourceOfTruthEvaluatorReport,
  type DbSourceOfTruthSnapshot,
  type DbSourceProductSnapshotRow,
} from "../db-source-of-truth-evaluator";
import {
  createReportCliRunner,
  REPORT_CLI_TEST_TIMEOUT_MS,
} from "../../../../test-utils/report-cli";
import type { GoldSetArtifact } from "../../product-identity";
import { loadGoldSetArtifact } from "../../product-identity/gold-set-artifact-node";
import { loadStaticSourceOfTruthArtifacts } from "../../product-identity/source-of-truth-artifact-node";

const goldSet = loadGoldSetArtifact();
const sourceTruthArtifacts = loadStaticSourceOfTruthArtifacts();
const runCli = createReportCliRunner(
  "scripts/db/evaluate-mvp-source-of-truth.ts",
);

function buildSnapshot(
  overrides: Partial<DbSourceOfTruthSnapshot> = {},
): DbSourceOfTruthSnapshot {
  const sourceRows = sourceTruthArtifacts.fixture.source_product_rows.map(
    (row): DbSourceProductSnapshotRow => ({
      barcodeKind: row.barcode_kind,
      canonicalKey: row.canonical_key,
      chainCode:
        row.chain_key === "shufersal" ? "7290027600007" : "7290058140886",
      chainKey: row.chain_key,
      sourceItemCode: row.source_item_code,
      sourceItemName: row.source_item_name,
      sourceProductId: row.source_row_ref,
      sourceRowRef: row.source_row_ref,
      storeRef: row.store_ref,
    }),
  );

  return {
    loadedFrom: "test_snapshot",
    counts: {
      activeProductAliases: 0,
      canonicalProducts: 9,
      chains: 2,
      importSnapshots: 1,
      inactiveProductAliases: 9,
      sourceProducts: 18,
      storePrices: 0,
      stores: 2,
      ...overrides.counts,
    },
    sourceRows: overrides.sourceRows ?? sourceRows,
    inactiveAliases:
      overrides.inactiveAliases ??
      sourceTruthArtifacts.fixture.barcode_alias_candidates.map((alias) => ({
        active: false,
        aliasCreationMethod: alias.alias_creation_method,
        aliasType: alias.alias_type,
        normalizedAlias: alias.normalized_alias,
        supportingCanonicalKeys: [alias.canonical_key],
      })),
  };
}

function buildReport(snapshot = buildSnapshot(), artifact = goldSet) {
  return buildDbSourceOfTruthEvaluatorReport({
    fixture: sourceTruthArtifacts.fixture,
    goldSet: artifact,
    snapshot,
  });
}

function cloneGoldSet(): GoldSetArtifact {
  return JSON.parse(JSON.stringify(goldSet)) as GoldSetArtifact;
}

function withTempJson<T>(
  fileName: string,
  value: unknown,
  callback: (filePath: string) => T,
): T {
  const tempDir = mkdtempSync(path.join(tmpdir(), "db-source-of-truth-evaluator-"));
  const filePath = path.join(tempDir, fileName);

  try {
    writeFileSync(filePath, JSON.stringify(value), "utf8");

    return callback(filePath);
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
}

describe("DB-backed source-of-truth evaluator", () => {
  it("reports the current imported source snapshot as blocked-valid with zero false positives", () => {
    const report = buildReport();

    expect(report).toMatchObject({
      artifactKind: "mvp_db_source_of_truth_evaluator",
      artifactVersion: "1.0",
      mode: "read-only",
      status: "blocked_db_source_of_truth_evaluator",
      dbSnapshot: {
        loadedFrom: "test_snapshot",
        counts: {
          chains: 2,
          stores: 2,
          canonicalProducts: 9,
          sourceProducts: 18,
          inactiveProductAliases: 9,
          activeProductAliases: 0,
          storePrices: 0,
          importSnapshots: 1,
        },
        countFailures: [],
      },
      goldSet: {
        status: "draft_review_required",
        cases: 52,
        caseTypeCounts: {
          positive_alias: 30,
          barcode_positive: 8,
          negative_near_miss: 12,
          ambiguous_no_auto_match: 2,
        },
      },
      totals: {
        cases: 52,
        executableExactCodeCases: 6,
        exactPositivePass: 3,
        missingPositiveSourceRows: 3,
        unresolvedBarcodeCases: 2,
        blockedAliasOrFuzzyCases: 30,
        negativeOrAmbiguousNoExecutable: 14,
        exactNoMatchNegatives: 0,
        ambiguousDbSourceCodes: 0,
        wrongCanonicalMatches: 0,
        falsePositives: 0,
        promotionAllowed: 0,
      },
      capabilityFlags: {
        evaluatorExecuted: true,
        liveDatabaseSnapshotLoaded: false,
        zeroFalsePositives: true,
        mayActivateAliases: false,
        mayRunRuntimeMatcher: false,
        mayPromoteGoldSet: false,
        mayPromoteLiveProof: false,
        storePricesAvailable: false,
        livePriceComparisonReady: false,
      },
      exitPolicy: {
        expectedCurrentState: "blocked_valid_db_source_of_truth_evaluator",
        exitCode: 0,
        failureReasons: [],
      },
    });
    expect(report.blockers).toEqual(
      expect.arrayContaining([
        "db_evaluator_read_only_no_promotion",
        "active_alias_matching_blocked",
        "fuzzy_matching_blocked_until_false_positive_evaluator",
        "store_prices_missing_price_comparison_blocked",
        "some_positive_barcode_cases_missing_db_source_rows",
        "some_barcode_cases_unresolved",
      ]),
    );
  });

  it("fails closed when a non-accepting gold-set case exactly matches a DB source row", () => {
    const driftedGoldSet = cloneGoldSet();
    const negativeIndex = driftedGoldSet.cases.findIndex(
      (goldCase) => goldCase.case_type === "negative_near_miss",
    );

    driftedGoldSet.cases[negativeIndex] = {
      ...driftedGoldSet.cases[negativeIndex],
      source_item_code: "7290004131074",
    };

    const report = buildReport(buildSnapshot(), driftedGoldSet);

    expect(report.status).toBe("invalid_db_source_of_truth_evaluator");
    expect(report.totals.falsePositives).toBe(1);
    expect(report.exitPolicy).toMatchObject({
      exitCode: 1,
      failureReasons: expect.arrayContaining(["false_positives:1"]),
    });
    expect(
      report.cases.find(
        (goldCase) =>
          goldCase.caseId === driftedGoldSet.cases[negativeIndex].case_id,
      ),
    ).toMatchObject({
      outcome: "fail_false_positive_exact_match",
      falsePositive: true,
      promotionAllowed: false,
    });
  });

  it("fails closed on imported count drift and active seed barcode aliases", () => {
    const report = buildReport(
      buildSnapshot({
        counts: {
          activeProductAliases: 1,
          canonicalProducts: 9,
          chains: 2,
          importSnapshots: 1,
          inactiveProductAliases: 8,
          sourceProducts: 17,
          storePrices: 0,
          stores: 2,
        },
      }),
    );

    expect(report.status).toBe("invalid_db_source_of_truth_evaluator");
    expect(report.invalidReasons).toEqual(
      expect.arrayContaining([
        "count_drift:sourceProducts:expected_18:actual_17",
        "count_drift:inactiveProductAliases:expected_9:actual_8",
        "count_drift:activeProductAliases:expected_0:actual_1",
        "active_product_aliases_present:1",
      ]),
    );
    expect(report.capabilityFlags).toMatchObject({
      mayActivateAliases: false,
      mayRunRuntimeMatcher: false,
      mayPromoteLiveProof: false,
    });
    expect(report.exitPolicy.exitCode).toBe(1);
  });

  it("fails closed when one exact source code maps to multiple canonical products", () => {
    const baseSnapshot = buildSnapshot();
    const firstMilkRow = baseSnapshot.sourceRows.find(
      (row) => row.sourceItemCode === "7290004131074",
    );

    expect(firstMilkRow).toBeDefined();

    const ambiguousSnapshot = buildSnapshot({
      sourceRows: [
        ...baseSnapshot.sourceRows,
        {
          ...firstMilkRow!,
          canonicalKey: "cp_osem_bamba_80g",
          sourceProductId: "ambiguous-duplicate-source-product",
          sourceRowRef: "ambiguous-fixture#ItemCode=7290004131074",
        },
      ],
    });
    const report = buildReport(ambiguousSnapshot);

    expect(report.status).toBe("invalid_db_source_of_truth_evaluator");
    expect(report.totals.ambiguousDbSourceCodes).toBe(1);
    expect(report.invalidReasons).toEqual(
      expect.arrayContaining(["ambiguous_db_source_codes:1"]),
    );
    expect(report.exitPolicy).toMatchObject({
      exitCode: 1,
      failureReasons: expect.arrayContaining(["ambiguous_db_source_codes:1"]),
    });
    expect(report.cases.find((goldCase) => goldCase.caseId === "GC-B01")).toMatchObject({
      outcome: "blocked_ambiguous_db_source_code",
      falsePositive: false,
      promotionAllowed: false,
      matchedCanonicalKeys: expect.arrayContaining([
        "cp_tnuva_milk_3pct_1l",
        "cp_osem_bamba_80g",
      ]),
    });
  });
});

describe("DB-backed source-of-truth evaluator CLI", { timeout: REPORT_CLI_TEST_TIMEOUT_MS }, () => {
  it("requires an explicit database target unless a test snapshot is provided", () => {
    const result = runCli([], {
      DATABASE_SSL: undefined,
      DATABASE_SSL_CA: undefined,
      DATABASE_SSL_INSECURE: undefined,
      DATABASE_URL: undefined,
      PGSSLMODE: undefined,
      TEST_DATABASE_URL: undefined,
    });

    expect(result.status).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain(
      "Set TEST_DATABASE_URL or DATABASE_URL before running MVP DB source-of-truth evaluator.",
    );
  }, REPORT_CLI_TEST_TIMEOUT_MS);

  it("emits the blocked-valid report from a test snapshot without database access", () => {
    withTempJson("snapshot.json", buildSnapshot(), (snapshotPath) => {
      const result = runCli(["--db-snapshot", snapshotPath, "--format=json"], {
        DATABASE_SSL: undefined,
        DATABASE_SSL_CA: undefined,
        DATABASE_SSL_INSECURE: undefined,
        DATABASE_URL: undefined,
        PGSSLMODE: undefined,
        TEST_DATABASE_URL: undefined,
      });

      expect(result.status).toBe(0);
      expect(result.stderr).toBe("");

      const report = JSON.parse(result.stdout) as ReturnType<typeof buildReport>;

      expect(report.status).toBe("blocked_db_source_of_truth_evaluator");
      expect(report.totals.falsePositives).toBe(0);
      expect(report.capabilityFlags).toMatchObject({
        evaluatorExecuted: true,
        liveDatabaseSnapshotLoaded: false,
        zeroFalsePositives: true,
        mayActivateAliases: false,
        mayPromoteLiveProof: false,
      });
    });
  }, REPORT_CLI_TEST_TIMEOUT_MS);
});
