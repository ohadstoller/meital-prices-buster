import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { describe, expect, it } from "vitest";

import {
  buildDbSourceOfTruthEvaluatorReport,
  type DbApprovedActiveAliasManifest,
  type DbActiveAliasSnapshotRow,
  type DbControlledCatalogExpansionCounts,
  type DbSourceOfTruthSnapshot,
  type DbSourceProductSnapshotRow,
  type DbStorePriceScope,
  type DbStorePriceSnapshotRow,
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
const storePriceApproval = JSON.parse(
  readFileSync(
    path.join(process.cwd(), "..", "docs/data/mvp-store-price-import-approval.json"),
    "utf8",
  ),
) as {
  price_import_id: string;
  store_price_scope: {
    excluded_canonical_keys: string[];
    excluded_source_product_rows: number;
    included_canonical_keys: string[];
    target_store_price_rows: number;
  };
};
const approvedActiveAliasManifest: DbApprovedActiveAliasManifest = {
  activationPolicy: "source_backed_gold_gate_exact_alias_only_2026_06_18",
  activationScope: "runtime_exact_alias_only_no_fuzzy",
  approvedGroups: [
    {
      aliasName: "דגני בוקר קוקו פבלס 311 גרם",
      canonicalKey: "cp_cocoa_pebbles_cereal_311g",
      candidateIds: [
        "ignored_local_receipt_023:parsed_row_01:884912129512->PriceFull7290027600007-001-001-20260617-030717.gz#row=6485&ItemCode=884912129512->cp_cocoa_pebbles_cereal_311g",
        "ignored_local_receipt_023:parsed_row_01:884912129512->PriceFull7290027600007-001-002-20260617-030717.gz#row=7493&ItemCode=884912129512->cp_cocoa_pebbles_cereal_311g",
        "ignored_local_receipt_023:parsed_row_01:884912129512->PriceFull7290027600007-001-003-20260617-030717.gz#row=6183&ItemCode=884912129512->cp_cocoa_pebbles_cereal_311g",
      ],
      expectedSourceBackedAliasRows: 2,
      groupId: "approved_alias_cocoa_pebbles_884912129512_20260618",
      normalizedAlias: "דגני בוקר קוקו פבלס 311 גרם",
      receiptCode: "884912129512",
      reviewRefs: [
        "docs/data/source-backed-alias-gold-review-cocoa-pebbles-2026-06-18.json",
        "docs/data/alias-promotion-gate-cocoa-pebbles-2026-06-18.json",
        "docs/data/approved-alias-activation-cocoa-pebbles-railway-2026-06-18.json",
      ],
      selectedChainCodes: ["7290027600007", "7290058140886"],
      sourceEvidenceRefs: [
        "PriceFull7290027600007-001-001-20260617-030717.gz#row=6485&ItemCode=884912129512",
        "PriceFull7290027600007-001-002-20260617-030717.gz#row=7493&ItemCode=884912129512",
        "PriceFull7290027600007-001-003-20260617-030717.gz#row=6183&ItemCode=884912129512",
      ],
    },
  ],
  artifactKind: "approved_active_alias_manifest",
  artifactVersion: "1.0",
  status: "approved_for_evaluator",
};
const storePriceScope: DbStorePriceScope = {
  priceImportId: storePriceApproval.price_import_id,
  includedCanonicalKeys: storePriceApproval.store_price_scope.included_canonical_keys,
  excludedCanonicalKeys: storePriceApproval.store_price_scope.excluded_canonical_keys,
  targetStorePriceRows: storePriceApproval.store_price_scope.target_store_price_rows,
  excludedSourceRows: storePriceApproval.store_price_scope.excluded_source_product_rows,
};
const expectedSeedCounts = {
  canonicalProducts: sourceTruthArtifacts.fixture.validation_summary.canonical_product_count,
  inactiveProductAliases:
    sourceTruthArtifacts.fixture.validation_summary.barcode_alias_candidate_count,
  sourceProducts: sourceTruthArtifacts.fixture.validation_summary.source_product_row_count,
};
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
      canonicalProducts: expectedSeedCounts.canonicalProducts,
      chains: 2,
      importSnapshots: 1,
      inactiveProductAliases: expectedSeedCounts.inactiveProductAliases,
      sourceProducts: expectedSeedCounts.sourceProducts,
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
    activeAliases: overrides.activeAliases ?? [],
    portalImportSnapshots: overrides.portalImportSnapshots,
    storePriceRows: overrides.storePriceRows,
  };
}

function buildApprovedCocoaActiveAliases(): DbActiveAliasSnapshotRow[] {
  return sourceTruthArtifacts.fixture.source_product_rows
    .filter((row) => row.canonical_key === "cp_cocoa_pebbles_cereal_311g")
    .map((row, index) => ({
      active: true,
      aliasCreationMethod: "manual_review",
      aliasId: `alias_cocoa_${index + 1}`,
      aliasName: "דגני בוקר קוקו פבלס 311 גרם",
      aliasType: "receipt_name",
      canonicalKey: row.canonical_key,
      chainCode:
        row.chain_key === "shufersal" ? "7290027600007" : "7290058140886",
      confidence: 0.6462,
      normalizedAlias: "דגני בוקר קוקו פבלס 311 גרם",
      sourceItemCode: row.source_item_code,
      sourceProductId: row.source_row_ref,
      reasons: {
        activationPolicy: "source_backed_gold_gate_exact_alias_only_2026_06_18",
        activationScope: "runtime_exact_alias_only_no_fuzzy",
        candidateIds: [approvedActiveAliasManifest.approvedGroups[0].candidateIds[index]],
        canonicalKey: row.canonical_key,
        receiptCode: "884912129512",
        sourceEvidenceRefs: [approvedActiveAliasManifest.approvedGroups[0].sourceEvidenceRefs[index]],
      },
    }));
}

function cloneApprovedCocoaActiveAliases(): DbActiveAliasSnapshotRow[] {
  return JSON.parse(
    JSON.stringify(buildApprovedCocoaActiveAliases()),
  ) as DbActiveAliasSnapshotRow[];
}

function buildStorePriceSnapshot(
  options: {
    canonicalCacheMismatch?: boolean;
    excludedPricePresent?: boolean;
    missingIncludedPrice?: boolean;
  } = {},
) {
  return buildSnapshot({
    counts: {
      activeProductAliases: 0,
      canonicalProducts: expectedSeedCounts.canonicalProducts,
      chains: 2,
      importSnapshots: 1,
      inactiveProductAliases: expectedSeedCounts.inactiveProductAliases,
      sourceProducts: expectedSeedCounts.sourceProducts,
      storePrices: storePriceScope.targetStorePriceRows,
      stores: 2,
    },
    portalImportSnapshots: [
      {
        priceImportId: storePriceScope.priceImportId,
        rowCounts: {
          selectedSourceProducts: storePriceScope.targetStorePriceRows,
          sourceFiles: 2,
          storePrices: storePriceScope.targetStorePriceRows,
        },
        snapshotDate: "2026-06-17",
        sourceFileSnapshotDates: ["2026-06-16", "2026-06-17"],
        status: "completed",
      },
    ],
    storePriceRows: buildStorePriceRows(options),
  });
}

function buildStorePriceRows(options: {
  canonicalCacheMismatch?: boolean;
  excludedPricePresent?: boolean;
  missingIncludedPrice?: boolean;
}): DbStorePriceSnapshotRow[] {
  const includedKeys = new Set(storePriceScope.includedCanonicalKeys);
  const excludedKeys = new Set(storePriceScope.excludedCanonicalKeys);

  return sourceTruthArtifacts.fixture.source_product_rows
    .filter(
      (row) => includedKeys.has(row.canonical_key) || excludedKeys.has(row.canonical_key),
    )
    .map((row, index) => {
      const included = includedKeys.has(row.canonical_key);
      const firstIncluded = included && row.source_item_code === "7290004131074";
      const excluded = excludedKeys.has(row.canonical_key);
      const price =
        (included && !(options.missingIncludedPrice && firstIncluded)) ||
        (excluded && options.excludedPricePresent)
          ? Number((5 + index / 10).toFixed(2))
          : null;
      const expectedCanonicalProductId = `canonical:${row.canonical_key}`;

      return {
        canonicalKey: row.canonical_key,
        expectedCanonicalProductId,
        price,
        priceUpdateDate: price === null ? null : "2026-06-16",
        snapshotDate: price === null ? null : "2026-06-16",
        source: price === null ? null : "portal",
        sourceItemCode: row.source_item_code,
        storePriceCanonicalProductId:
          price !== null && options.canonicalCacheMismatch && firstIncluded
            ? "canonical:wrong"
            : price === null
              ? null
              : expectedCanonicalProductId,
        storeRef: row.store_ref,
      };
    });
}

function buildReport(
  snapshot = buildSnapshot(),
  artifact = goldSet,
  scope?: DbStorePriceScope,
  manifest = approvedActiveAliasManifest,
  controlledCatalogExpansionCounts?: DbControlledCatalogExpansionCounts,
) {
  return buildDbSourceOfTruthEvaluatorReport({
    approvedActiveAliasManifest: manifest,
    controlledCatalogExpansionCounts,
    fixture: sourceTruthArtifacts.fixture,
    goldSet: artifact,
    snapshot,
    storePriceScope: scope,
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
          canonicalProducts: expectedSeedCounts.canonicalProducts,
          sourceProducts: expectedSeedCounts.sourceProducts,
          inactiveProductAliases: expectedSeedCounts.inactiveProductAliases,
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
      storePriceProof: {
        status: "not_available_price_import_not_verified",
      },
      activeAliasProof: {
        status: "not_available_no_approved_active_aliases",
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
        "active_alias_matching_unavailable_no_approved_active_aliases",
        "fuzzy_matching_blocked_until_false_positive_evaluator",
        "store_prices_missing_price_comparison_blocked",
        "some_positive_barcode_cases_missing_db_source_rows",
        "some_barcode_cases_unresolved",
      ]),
    );
  });

  it("verifies the imported store-price subset without promoting live comparison", () => {
    const report = buildReport(buildStorePriceSnapshot(), goldSet, storePriceScope);

    expect(report.status).toBe("blocked_db_source_of_truth_evaluator");
    expect(report.storePriceProof).toMatchObject({
      status: "verified_first_live_subset",
      priceImportId: storePriceScope.priceImportId,
      counts: {
        includedSourceRowsFound: storePriceScope.targetStorePriceRows,
        includedStorePricesFound: storePriceScope.targetStorePriceRows,
        excludedSourceRowsFound: 2,
        excludedStorePricesFound: 0,
        canonicalCacheMismatches: 0,
        portalImportSnapshots: 1,
      },
      invalidReasons: [],
    });
    expect(report.capabilityFlags).toMatchObject({
      storePricesAvailable: true,
      livePriceComparisonReady: false,
      mayActivateAliases: false,
      mayRunRuntimeMatcher: false,
      mayPromoteLiveProof: false,
    });
    expect(report.blockers).toEqual(
      expect.arrayContaining([
        "store_prices_available_but_live_comparison_still_blocked",
        "live_price_comparison_still_blocked",
        "some_seeded_products_excluded_from_first_price_proof",
      ]),
    );
    expect(report.totals.falsePositives).toBe(0);
    expect(report.exitPolicy.exitCode).toBe(0);
  });

  it("verifies approved source-backed active aliases without enabling fuzzy matching", () => {
    const report = buildReport(
      buildSnapshot({ activeAliases: buildApprovedCocoaActiveAliases() }),
    );

    expect(report.status).toBe("blocked_db_source_of_truth_evaluator");
    expect(report.activeAliasProof).toMatchObject({
      status: "verified_approved_active_aliases",
      expected: {
        approvedGroupCount: 1,
        sourceBackedAliasRows: 2,
      },
      counts: {
        activeAliasRows: 2,
        canonicalKeys: 1,
        normalizedAliases: 1,
        sourceItemCodes: 1,
        selectedChains: 2,
      },
      approvedCanonicalKeys: ["cp_cocoa_pebbles_cereal_311g"],
      approvedSourceItemCodes: ["884912129512"],
      invalidReasons: [],
    });
    expect(report.capabilityFlags).toMatchObject({
      activeAliasMatchingReady: true,
      mayActivateAliases: false,
      mayRunRuntimeMatcher: false,
      mayPromoteLiveProof: false,
    });
    expect(report.blockers).toEqual(
      expect.arrayContaining([
        "active_alias_evaluator_read_only_no_broad_promotion",
        "fuzzy_matching_blocked_until_false_positive_evaluator",
      ]),
    );
    expect(report.blockers).not.toContain(
      "active_alias_matching_unavailable_no_approved_active_aliases",
    );
    expect(report.totals.falsePositives).toBe(0);
    expect(report.exitPolicy.exitCode).toBe(0);
  });

  it.each([
    {
      name: "broad alias text",
      mutate: (aliases: DbActiveAliasSnapshotRow[]) =>
        aliases.map((alias) => ({
          ...alias,
          aliasName: "דגני בוקר",
          normalizedAlias: "דגני בוקר",
        })),
      expectedReason: /^unapproved_active_alias:cp_cocoa_pebbles_cereal_311g:884912129512:דגני בוקר$/,
    },
    {
      name: "wrong activation policy",
      mutate: (aliases: DbActiveAliasSnapshotRow[]) =>
        aliases.map((alias, index) =>
          index === 0
            ? {
                ...alias,
                reasons: {
                  ...alias.reasons,
                  activationPolicy: "wrong_policy",
                },
              }
            : alias,
        ),
      expectedReason: /^active_alias_policy:alias_cocoa_1:wrong_policy$/,
    },
    {
      name: "duplicate source product",
      mutate: (aliases: DbActiveAliasSnapshotRow[]) =>
        aliases.map((alias, index) =>
          index === 1 ? { ...alias, sourceProductId: aliases[0].sourceProductId } : alias,
        ),
      expectedReason: /^duplicate_active_alias_source_product:/,
    },
    {
      name: "extra active row",
      mutate: (aliases: DbActiveAliasSnapshotRow[]) => [
        ...aliases,
        {
          ...aliases[0],
          aliasId: "alias_cocoa_extra",
          sourceProductId: "source_row_extra",
        },
      ],
      expectedReason: /^active_alias_row_count:expected_2:actual_3$/,
    },
  ])("fails closed for invalid active alias proof: $name", ({ mutate, expectedReason }) => {
    const report = buildReport(
      buildSnapshot({ activeAliases: mutate(cloneApprovedCocoaActiveAliases()) }),
    );

    expect(report.status).toBe("invalid_db_source_of_truth_evaluator");
    expect(report.activeAliasProof.status).toBe("invalid_active_aliases");
    expect(report.activeAliasProof.invalidReasons).toEqual(
      expect.arrayContaining([expect.stringMatching(expectedReason)]),
    );
    expect(report.capabilityFlags.activeAliasMatchingReady).toBe(false);
    expect(report.blockers).toEqual(expect.arrayContaining(["active_alias_proof_invalid"]));
    expect(report.exitPolicy.exitCode).toBe(1);
  });

  it.each([
    {
      name: "manifest canonical drift",
      mutate: (manifest: DbApprovedActiveAliasManifest) => ({
        ...manifest,
        approvedGroups: manifest.approvedGroups.map((group) => ({
          ...group,
          canonicalKey: "cp_wrong",
        })),
      }),
      expectedReason:
        /^unapproved_active_alias:cp_cocoa_pebbles_cereal_311g:884912129512:דגני בוקר קוקו פבלס 311 גרם$/,
    },
    {
      name: "manifest source row count drift",
      mutate: (manifest: DbApprovedActiveAliasManifest) => ({
        ...manifest,
        approvedGroups: manifest.approvedGroups.map((group) => ({
          ...group,
          expectedSourceBackedAliasRows: 3,
        })),
      }),
      expectedReason: /^active_alias_row_count:expected_3:actual_2$/,
    },
    {
      name: "manifest source evidence drift",
      mutate: (manifest: DbApprovedActiveAliasManifest) => ({
        ...manifest,
        approvedGroups: manifest.approvedGroups.map((group) => ({
          ...group,
          sourceEvidenceRefs: ["PriceFull-different#row=1&ItemCode=884912129512"],
        })),
      }),
      expectedReason: /^active_alias_source_evidence_unapproved:alias_cocoa_1$/,
    },
  ])("fails closed for invalid active alias manifest: $name", ({ mutate, expectedReason }) => {
    const report = buildReport(
      buildSnapshot({ activeAliases: buildApprovedCocoaActiveAliases() }),
      goldSet,
      undefined,
      mutate(approvedActiveAliasManifest),
    );

    expect(report.status).toBe("invalid_db_source_of_truth_evaluator");
    expect(report.activeAliasProof.status).toBe("invalid_active_aliases");
    expect(report.activeAliasProof.invalidReasons).toEqual(
      expect.arrayContaining([expect.stringMatching(expectedReason)]),
    );
    expect(report.capabilityFlags.activeAliasMatchingReady).toBe(false);
    expect(report.exitPolicy.exitCode).toBe(1);
  });

  it("fails closed when an included store-price row is missing", () => {
    const report = buildReport(
      buildStorePriceSnapshot({ missingIncludedPrice: true }),
      goldSet,
      storePriceScope,
    );

    expect(report.status).toBe("invalid_db_source_of_truth_evaluator");
    expect(report.storePriceProof.status).toBe("invalid_first_live_subset");
    expect(report.invalidReasons).toEqual(
      expect.arrayContaining([
        "missing_included_store_price:store_shufersal_express_ramat_gan_haraa_152:7290004131074",
      ]),
    );
    expect(report.capabilityFlags.storePricesAvailable).toBe(false);
    expect(report.capabilityFlags.livePriceComparisonReady).toBe(false);
  });

  it("accepts included store-price snapshot dates only when controlled refresh evidence allows them", () => {
    const refreshedSnapshot = buildStorePriceSnapshot();
    refreshedSnapshot.storePriceRows = refreshedSnapshot.storePriceRows?.map((row) =>
      row.price === null
        ? row
        : {
            ...row,
            snapshotDate: "2026-06-19",
          },
    );

    const blocked = buildReport(refreshedSnapshot, goldSet, storePriceScope);
    expect(blocked.status).toBe("invalid_db_source_of_truth_evaluator");
    expect(blocked.storePriceProof.invalidReasons).toContain(
      "store_price_snapshot_date_not_in_source_files:2026-06-19",
    );

    const allowed = buildReport(refreshedSnapshot, goldSet, {
      ...storePriceScope,
      allowedRefreshSnapshotDates: ["2026-06-19"],
    });
    expect(allowed.storePriceProof.status).toBe("verified_first_live_subset");
    expect(allowed.invalidReasons).not.toContain(
      "store_price_snapshot_date_not_in_source_files:2026-06-19",
    );
  });

  it("fails closed when an excluded source row has a store price", () => {
    const report = buildReport(
      buildStorePriceSnapshot({ excludedPricePresent: true }),
      goldSet,
      storePriceScope,
    );

    expect(report.status).toBe("invalid_db_source_of_truth_evaluator");
    expect(report.storePriceProof.status).toBe("invalid_first_live_subset");
    expect(report.invalidReasons).toEqual(
      expect.arrayContaining([
        "excluded_store_price_present:store_shufersal_express_ramat_gan_haraa_152:7290000047621",
        "excluded_store_price_present:store_rami_levy_ramat_hahayal_dvora_127:7290000047621",
      ]),
    );
    expect(report.capabilityFlags.storePricesAvailable).toBe(false);
  });

  it("fails closed on store-price canonical cache mismatch", () => {
    const report = buildReport(
      buildStorePriceSnapshot({ canonicalCacheMismatch: true }),
      goldSet,
      storePriceScope,
    );

    expect(report.status).toBe("invalid_db_source_of_truth_evaluator");
    expect(report.storePriceProof.status).toBe("invalid_first_live_subset");
    expect(report.storePriceProof.counts.canonicalCacheMismatches).toBe(2);
    expect(report.invalidReasons).toEqual(
      expect.arrayContaining([
        "canonical_cache_mismatch:store_shufersal_express_ramat_gan_haraa_152:7290004131074",
      ]),
    );
    expect(report.capabilityFlags.storePricesAvailable).toBe(false);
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
          canonicalProducts: expectedSeedCounts.canonicalProducts,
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
        "count_drift:sourceProducts:expected_22:actual_17",
        "count_drift:inactiveProductAliases:expected_11:actual_8",
        "count_drift:activeProductAliases:expected_0:actual_1",
        "active_seed_barcode_aliases_present:1",
      ]),
    );
    expect(report.capabilityFlags).toMatchObject({
      mayActivateAliases: false,
      mayRunRuntimeMatcher: false,
      mayPromoteLiveProof: false,
    });
    expect(report.exitPolicy.exitCode).toBe(1);
  });

  it("accepts count growth only when backed by a controlled catalog expansion report", () => {
    const expansionCounts: DbControlledCatalogExpansionCounts = {
      canonicalProducts: 3,
      inactiveProductAliases: 3,
      sourceProducts: 6,
      storePrices: 6,
    };
    const report = buildReport(
      buildSnapshot({
        counts: {
          activeProductAliases: 0,
          canonicalProducts: expectedSeedCounts.canonicalProducts + 3,
          chains: 2,
          importSnapshots: 1,
          inactiveProductAliases: expectedSeedCounts.inactiveProductAliases + 3,
          sourceProducts: expectedSeedCounts.sourceProducts + 6,
          storePrices: 6,
          stores: 2,
        },
      }),
      goldSet,
      undefined,
      approvedActiveAliasManifest,
      expansionCounts,
    );

    expect(report.dbSnapshot.countFailures).toEqual([]);
    expect(report.invalidReasons).not.toEqual(
      expect.arrayContaining([
        expect.stringMatching(/^count_drift:canonicalProducts/u),
      ]),
    );
  });

  it("accepts deterministic catalog-search canonical keys for accepted exact-code positives", () => {
    const baseSnapshot = buildSnapshot();
    const milkRows = baseSnapshot.sourceRows.filter(
      (row) => row.sourceItemCode === "7290004131074",
    );

    expect(milkRows).toHaveLength(2);

    const report = buildReport(
      buildSnapshot({
        sourceRows: milkRows.map((row) => ({
          ...row,
          canonicalKey: "cp_catalog_search_global_7290004131074",
        })),
      }),
    );

    expect(report.status).toBe("blocked_db_source_of_truth_evaluator");
    expect(report.totals.falsePositives).toBe(0);
    expect(report.totals.wrongCanonicalMatches).toBe(0);
    expect(report.cases.find((goldCase) => goldCase.caseId === "GC-B01")).toMatchObject({
      outcome: "pass_exact_source_code_catalog_search_equivalent",
      falsePositive: false,
      wrongCanonicalMatch: false,
      matchedCanonicalKeys: ["cp_catalog_search_global_7290004131074"],
      blockers: expect.arrayContaining([
        "exact_source_code_maps_catalog_search_canonical_equivalent",
      ]),
    });
  });

  it("fails closed when controlled catalog expansion price rows are missing", () => {
    const expansionCounts: DbControlledCatalogExpansionCounts = {
      canonicalProducts: 3,
      inactiveProductAliases: 3,
      sourceProducts: 6,
      storePrices: 6,
    };
    const report = buildReport(
      buildSnapshot({
        counts: {
          activeProductAliases: 0,
          canonicalProducts: expectedSeedCounts.canonicalProducts + 3,
          chains: 2,
          importSnapshots: 1,
          inactiveProductAliases: expectedSeedCounts.inactiveProductAliases + 3,
          sourceProducts: expectedSeedCounts.sourceProducts + 6,
          storePrices: 0,
          stores: 2,
        },
      }),
      goldSet,
      undefined,
      approvedActiveAliasManifest,
      expansionCounts,
    );

    expect(report.status).toBe("invalid_db_source_of_truth_evaluator");
    expect(report.invalidReasons).toEqual(
      expect.arrayContaining([
        "count_drift:storePrices:expected_at_least_6:actual_0",
      ]),
    );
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
    withTempJson("snapshot.json", buildStorePriceSnapshot(), (snapshotPath) => {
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
      expect(report.storePriceProof.status).toBe("verified_first_live_subset");
    });
  }, REPORT_CLI_TEST_TIMEOUT_MS);

  it("accepts selected-store catalog-search import evidence as controlled count growth", () => {
    const catalogSearchCounts: DbControlledCatalogExpansionCounts = {
      canonicalProducts: 5,
      inactiveProductAliases: 5,
      sourceProducts: 7,
      storePrices: 7,
    };
    const snapshot = buildStorePriceSnapshot();
    snapshot.counts = {
      ...snapshot.counts,
      activeProductAliases: 0,
      canonicalProducts:
        expectedSeedCounts.canonicalProducts + catalogSearchCounts.canonicalProducts,
      chains: 2,
      importSnapshots: 1,
      inactiveProductAliases:
        expectedSeedCounts.inactiveProductAliases +
        catalogSearchCounts.inactiveProductAliases,
      sourceProducts:
        expectedSeedCounts.sourceProducts + catalogSearchCounts.sourceProducts,
      storePrices: storePriceScope.targetStorePriceRows + catalogSearchCounts.storePrices,
      stores: 2,
    };
    const catalogSearchReport = {
      artifactKind: "selected_store_catalog_search_import_report",
      artifactVersion: "1.0",
      capabilityFlags: {
        activeAliasesWritten: false,
        aliasActivationAllowed: false,
        fuzzyMatchingAllowed: false,
        liveProofPromoted: false,
      },
      counts: {
        accepted_new_candidates: 6,
        accepted_new_source_rows: 8,
        blocked_candidates: 1,
        selected_stores: 2,
      },
      databaseCounts: {
        active_aliases_for_imported_barcodes: 0,
        content_bound_alias_rows: catalogSearchCounts.canonicalProducts,
        content_bound_source_products: catalogSearchCounts.sourceProducts,
        content_bound_store_prices: catalogSearchCounts.storePrices,
        inactive_product_aliases: catalogSearchCounts.inactiveProductAliases,
        skipped_conflicting_candidates: 1,
        source_products: catalogSearchCounts.sourceProducts,
        store_prices: catalogSearchCounts.storePrices,
      },
      policy: {
        arbitrary_hebrew_receipt_support_claimed: false,
        fuzzy_matching_enabled: false,
        import_policy: "selected_store_catalog_search_import_2026_06_19",
        no_manual_receipt_codes_as_truth: true,
      },
      selectedStores: [
        {
          chainKey: "shufersal",
          externalStoreId: "179",
        },
        {
          chainKey: "rami_levy",
          externalStoreId: "055",
        },
      ],
      status: "verification_completed",
    };

    withTempJson("snapshot.json", snapshot, (snapshotPath) => {
      withTempJson("catalog-search-report.json", catalogSearchReport, (reportPath) => {
        const result = runCli(
          [
            "--db-snapshot",
            snapshotPath,
            "--selected-store-catalog-search-import-report",
            reportPath,
            "--format=json",
          ],
          {
            DATABASE_SSL: undefined,
            DATABASE_SSL_CA: undefined,
            DATABASE_SSL_INSECURE: undefined,
            DATABASE_URL: undefined,
            PGSSLMODE: undefined,
            TEST_DATABASE_URL: undefined,
          },
        );

        expect(result.status).toBe(0);
        const report = JSON.parse(result.stdout) as ReturnType<typeof buildReport>;
        expect(report.dbSnapshot.countFailures).toEqual([]);
      });
    });
  }, REPORT_CLI_TEST_TIMEOUT_MS);

  it("rejects empty store-price refresh reports before allowing refresh snapshot dates", () => {
    withTempJson("snapshot.json", buildStorePriceSnapshot(), (snapshotPath) => {
      withTempJson(
        "empty-refresh-report.json",
        {
          artifactKind: "runtime_matched_store_price_refresh_report",
          counts: {
            accepted_existing_noop_rows: 0,
            rows_written: 0,
          },
          inputRefs: {
            latestPortalSnapshotDate: "2026-06-19",
          },
          mode: "write",
        },
        (refreshReportPath) => {
          const result = runCli(
            [
              "--db-snapshot",
              snapshotPath,
              "--store-price-refresh-report",
              refreshReportPath,
              "--format=json",
            ],
            {
              DATABASE_SSL: undefined,
              DATABASE_SSL_CA: undefined,
              DATABASE_SSL_INSECURE: undefined,
              DATABASE_URL: undefined,
              PGSSLMODE: undefined,
              TEST_DATABASE_URL: undefined,
            },
          );

          expect(result.status).toBe(1);
          expect(result.stdout).toBe("");
          expect(result.stderr).toContain("must be write evidence or post-write no-op evidence");
        },
      );
    });
  }, REPORT_CLI_TEST_TIMEOUT_MS);

  it("accepts selected-store refresh reports that expose snapshotDate", () => {
    const refreshedSnapshot = buildStorePriceSnapshot();
    refreshedSnapshot.storePriceRows = refreshedSnapshot.storePriceRows?.map((row) =>
      row.price === null ? row : { ...row, snapshotDate: "2026-06-19" },
    );

    withTempJson("snapshot.json", refreshedSnapshot, (snapshotPath) => {
      withTempJson(
        "selected-store-refresh-report.json",
        {
          artifactKind: "selected_store_price_refresh_report",
          counts: {
            accepted_existing_noop_rows: 1,
            rows_written: 0,
          },
          inputRefs: {
            snapshotDate: "2026-06-19",
          },
          mode: "verify",
        },
        (refreshReportPath) => {
          const result = runCli(
            [
              "--db-snapshot",
              snapshotPath,
              "--store-price-refresh-report",
              refreshReportPath,
              "--format=json",
            ],
            {
              DATABASE_SSL: undefined,
              DATABASE_SSL_CA: undefined,
              DATABASE_SSL_INSECURE: undefined,
              DATABASE_URL: undefined,
              PGSSLMODE: undefined,
              TEST_DATABASE_URL: undefined,
            },
          );

          expect(result.status).toBe(0);
          expect(result.stderr).toBe("");
          const report = JSON.parse(result.stdout) as ReturnType<typeof buildReport>;
          expect(report.storePriceProof.status).toBe("verified_first_live_subset");
          expect(report.invalidReasons).not.toContain(
            "store_price_snapshot_date_not_in_source_files:2026-06-19",
          );
        },
      );
    });
  }, REPORT_CLI_TEST_TIMEOUT_MS);

  it("accepts verified no-op selected-store expansion evidence", () => {
    const snapshot = buildStorePriceSnapshot();
    snapshot.counts.canonicalProducts += 1;
    snapshot.counts.inactiveProductAliases += 1;
    snapshot.counts.sourceProducts += 2;
    snapshot.counts.storePrices += 2;

    withTempJson("snapshot.json", snapshot, (snapshotPath) => {
      withTempJson(
        "selected-store-expansion-noop.json",
        {
          artifactKind: "selected_store_catalog_expansion_report",
          capabilityFlags: {
            activeAliasesWritten: false,
            aliasActivationAllowed: false,
            fuzzyMatchingAllowed: false,
            liveProofPromoted: false,
          },
          counts: {
            accepted_candidates: 1,
            accepted_source_rows: 2,
            accepted_store_prices: 2,
          },
          databaseCounts: {
            active_aliases_for_expanded_barcodes: 0,
            canonical_products: 1,
            inactive_product_aliases: 1,
            source_products: 2,
            store_prices: 2,
            write_strategy: "verified_existing_noop",
          },
          policy: {
            arbitrary_hebrew_receipt_support_claimed: false,
            expansion_policy: "selected_store_official_exact_code_expansion_2026_06_18",
            fuzzy_matching_enabled: false,
            identity_rule: "same_valid_global_barcode_in_both_locked_selected_stores",
            no_manual_receipt_codes_as_truth: true,
          },
          selectedStores: [
            { chainKey: "shufersal", externalStoreId: "179" },
            { chainKey: "rami_levy", externalStoreId: "055" },
          ],
          status: "write_verified_existing_noop",
        },
        (expansionReportPath) => {
          const result = runCli(
            [
              "--db-snapshot",
              snapshotPath,
              "--selected-store-expansion-report",
              expansionReportPath,
              "--format=json",
            ],
            {
              DATABASE_SSL: undefined,
              DATABASE_SSL_CA: undefined,
              DATABASE_SSL_INSECURE: undefined,
              DATABASE_URL: undefined,
              PGSSLMODE: undefined,
              TEST_DATABASE_URL: undefined,
            },
          );

          expect(result.status).toBe(0);
          expect(result.stderr).toBe("");
          const report = JSON.parse(result.stdout) as ReturnType<typeof buildReport>;
          expect(report.status).toBe("blocked_db_source_of_truth_evaluator");
          expect(report.invalidReasons).toEqual([]);
          expect(report.totals).toMatchObject({
            falsePositives: 0,
          });
        },
      );
    });
  }, REPORT_CLI_TEST_TIMEOUT_MS);

  it("accepts multiple verified selected-store expansion reports as additive controlled counts", () => {
    const snapshot = buildStorePriceSnapshot();
    snapshot.counts.canonicalProducts += 3;
    snapshot.counts.inactiveProductAliases += 3;
    snapshot.counts.sourceProducts += 6;
    snapshot.counts.storePrices += 6;
    const selectedStoreExpansionReport = (acceptedCandidates: number) => ({
      artifactKind: "selected_store_catalog_expansion_report",
      capabilityFlags: {
        activeAliasesWritten: false,
        aliasActivationAllowed: false,
        fuzzyMatchingAllowed: false,
        liveProofPromoted: false,
      },
      counts: {
        accepted_candidates: acceptedCandidates,
        accepted_source_rows: acceptedCandidates * 2,
        accepted_store_prices: acceptedCandidates * 2,
      },
      databaseCounts: {
        active_aliases_for_expanded_barcodes: 0,
        canonical_products: acceptedCandidates,
        inactive_product_aliases: acceptedCandidates,
        source_products: acceptedCandidates * 2,
        store_prices: acceptedCandidates * 2,
        write_strategy: "row_by_row_upsert",
      },
      policy: {
        arbitrary_hebrew_receipt_support_claimed: false,
        expansion_policy: "selected_store_official_exact_code_expansion_2026_06_18",
        fuzzy_matching_enabled: false,
        identity_rule: "same_valid_global_barcode_in_both_locked_selected_stores",
        no_manual_receipt_codes_as_truth: true,
      },
      selectedStores: [
        { chainKey: "shufersal", externalStoreId: "179" },
        { chainKey: "rami_levy", externalStoreId: "055" },
      ],
      status: "verification_completed",
    });

    withTempJson("snapshot.json", snapshot, (snapshotPath) => {
      withTempJson("selected-store-expansion-a.json", selectedStoreExpansionReport(1), (firstPath) => {
        withTempJson(
          "selected-store-expansion-b.json",
          selectedStoreExpansionReport(2),
          (secondPath) => {
            const result = runCli(
              [
                "--db-snapshot",
                snapshotPath,
                "--selected-store-expansion-report",
                firstPath,
                "--selected-store-expansion-report",
                secondPath,
                "--format=json",
              ],
              {
                DATABASE_SSL: undefined,
                DATABASE_SSL_CA: undefined,
                DATABASE_SSL_INSECURE: undefined,
                DATABASE_URL: undefined,
                PGSSLMODE: undefined,
                TEST_DATABASE_URL: undefined,
              },
            );

            expect(result.status).toBe(0);
            expect(result.stderr).toBe("");
            const report = JSON.parse(result.stdout) as ReturnType<typeof buildReport>;
            expect(report.status).toBe("blocked_db_source_of_truth_evaluator");
            expect(report.invalidReasons).toEqual([]);
            expect(report.totals.falsePositives).toBe(0);
          },
        );
      });
    });
  }, REPORT_CLI_TEST_TIMEOUT_MS);

  it("accepts verified one-store exact-code import evidence as additive controlled counts", () => {
    const snapshot = buildStorePriceSnapshot();
    snapshot.counts.canonicalProducts += 1;
    snapshot.counts.inactiveProductAliases += 1;
    snapshot.counts.sourceProducts += 1;
    snapshot.counts.storePrices += 1;

    withTempJson("snapshot.json", snapshot, (snapshotPath) => {
      withTempJson(
        "one-store-exact-code-import.json",
        {
          artifactKind: "one_store_exact_code_cheaper_import_report",
          capabilityFlags: {
            activeAliasesWritten: false,
            aliasActivationAllowed: false,
            fuzzyMatchingAllowed: false,
            liveProofPromoted: false,
          },
          counts: {
            accepted_candidates: 1,
            accepted_source_rows: 1,
            accepted_store_prices: 1,
          },
          databaseCounts: {
            active_aliases_for_imported_barcodes: 0,
            canonical_products: 1,
            inactive_product_aliases: 1,
            source_products: 1,
            store_prices: 1,
            write_strategy: "row_by_row_upsert",
          },
          policy: {
            arbitrary_hebrew_receipt_support_claimed: false,
            fuzzy_matching_enabled: false,
            identity_rule: "official_one_selected_store_global_barcode_with_receipt_line_cheaper",
            import_policy: "one_store_exact_code_cheaper_import_2026_06_19",
            no_manual_receipt_codes_as_truth: true,
          },
          status: "write_completed",
        },
        (importReportPath) => {
          const result = runCli(
            [
              "--db-snapshot",
              snapshotPath,
              "--one-store-exact-code-import-report",
              importReportPath,
              "--format=json",
            ],
            {
              DATABASE_SSL: undefined,
              DATABASE_SSL_CA: undefined,
              DATABASE_SSL_INSECURE: undefined,
              DATABASE_URL: undefined,
              PGSSLMODE: undefined,
              TEST_DATABASE_URL: undefined,
            },
          );

          expect(result.status).toBe(0);
          expect(result.stderr).toBe("");
          const report = JSON.parse(result.stdout) as ReturnType<typeof buildReport>;
          expect(report.status).toBe("blocked_db_source_of_truth_evaluator");
          expect(report.invalidReasons).toEqual([]);
          expect(report.totals.falsePositives).toBe(0);
        },
      );
    });
  }, REPORT_CLI_TEST_TIMEOUT_MS);

  it("accepts verified broader-store exact-code import evidence as additive controlled counts", () => {
    const snapshot = buildStorePriceSnapshot();
    snapshot.counts.stores += 2;
    snapshot.counts.canonicalProducts += 2;
    snapshot.counts.inactiveProductAliases += 2;
    snapshot.counts.sourceProducts += 2;
    snapshot.counts.storePrices += 2;

    withTempJson("snapshot.json", snapshot, (snapshotPath) => {
      withTempJson(
        "broader-store-exact-code-import.json",
        {
          artifactKind: "broader_store_exact_code_cheaper_import_report",
          capabilityFlags: {
            activeAliasesWritten: false,
            aliasActivationAllowed: false,
            fuzzyMatchingAllowed: false,
            liveProofPromoted: false,
          },
          counts: {
            accepted_candidates: 2,
            accepted_source_rows: 2,
            accepted_store_prices: 2,
            broader_proof_stores: 2,
          },
          databaseCounts: {
            active_aliases_for_imported_barcodes: 0,
            broader_proof_stores: 2,
            canonical_products: 2,
            inactive_product_aliases: 2,
            source_products: 2,
            store_prices: 2,
            write_strategy: "row_by_row_upsert",
          },
          policy: {
            arbitrary_hebrew_receipt_support_claimed: false,
            fuzzy_matching_enabled: false,
            identity_rule: "official_broader_store_global_barcode_with_receipt_unit_cheaper",
            import_policy: "broader_store_exact_code_cheaper_import_2026_06_19",
            no_manual_receipt_codes_as_truth: true,
          },
          status: "write_completed",
        },
        (importReportPath) => {
          const result = runCli(
            [
              "--db-snapshot",
              snapshotPath,
              "--broader-store-exact-code-import-report",
              importReportPath,
              "--format=json",
            ],
            {
              DATABASE_SSL: undefined,
              DATABASE_SSL_CA: undefined,
              DATABASE_SSL_INSECURE: undefined,
              DATABASE_URL: undefined,
              PGSSLMODE: undefined,
              TEST_DATABASE_URL: undefined,
            },
          );

          expect(result.status).toBe(0);
          expect(result.stderr).toBe("");
          const report = JSON.parse(result.stdout) as ReturnType<typeof buildReport>;
          expect(report.status).toBe("blocked_db_source_of_truth_evaluator");
          expect(report.invalidReasons).toEqual([]);
          expect(report.totals.falsePositives).toBe(0);
        },
      );
    });
  }, REPORT_CLI_TEST_TIMEOUT_MS);

  it("rejects selected-store expansion reports that relax fail-closed matching policy", () => {
    withTempJson("snapshot.json", buildSnapshot(), (snapshotPath) => {
      withTempJson(
        "selected-store-expansion.json",
        {
          artifactKind: "selected_store_catalog_expansion_report",
          capabilityFlags: {
            activeAliasesWritten: false,
            aliasActivationAllowed: false,
            fuzzyMatchingAllowed: false,
            liveProofPromoted: false,
          },
          counts: {
            accepted_candidates: 1,
            accepted_source_rows: 2,
            accepted_store_prices: 2,
          },
          databaseCounts: {
            active_aliases_for_expanded_barcodes: 0,
            canonical_products: 1,
            inactive_product_aliases: 1,
            source_products: 2,
            store_prices: 2,
          },
          policy: {
            arbitrary_hebrew_receipt_support_claimed: false,
            expansion_policy: "selected_store_official_exact_code_expansion_2026_06_18",
            fuzzy_matching_enabled: true,
            identity_rule: "same_valid_global_barcode_in_both_locked_selected_stores",
            no_manual_receipt_codes_as_truth: true,
          },
          selectedStores: [
            { chainKey: "shufersal", externalStoreId: "179" },
            { chainKey: "rami_levy", externalStoreId: "055" },
          ],
          status: "verification_completed",
        },
        (expansionReportPath) => {
          const result = runCli(
            [
              "--db-snapshot",
              snapshotPath,
              "--selected-store-expansion-report",
              expansionReportPath,
              "--format=json",
            ],
            {
              DATABASE_SSL: undefined,
              DATABASE_SSL_CA: undefined,
              DATABASE_SSL_INSECURE: undefined,
              DATABASE_URL: undefined,
              PGSSLMODE: undefined,
              TEST_DATABASE_URL: undefined,
            },
          );

          expect(result.status).toBe(1);
          expect(result.stdout).toBe("");
          expect(result.stderr).toContain(
            "Selected-store expansion report policy is not fail-closed.",
          );
        },
      );
    });
  }, REPORT_CLI_TEST_TIMEOUT_MS);
});
