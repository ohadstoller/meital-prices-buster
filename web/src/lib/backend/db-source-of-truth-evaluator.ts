import type { GoldSetArtifact, GoldSetCase, GoldSetCaseType } from "../product-identity";
import type { StaticCanonicalSeedFixture } from "../product-identity/source-of-truth-evaluator";

export interface DbSourceOfTruthSnapshot {
  loadedFrom: "database" | "test_snapshot";
  counts: DbSourceOfTruthCounts;
  sourceRows: DbSourceProductSnapshotRow[];
  inactiveAliases: DbInactiveAliasSnapshotRow[];
  activeAliases?: DbActiveAliasSnapshotRow[];
  portalImportSnapshots?: DbStorePriceImportSnapshotRow[];
  storePriceRows?: DbStorePriceSnapshotRow[];
}

export interface DbControlledCatalogExpansionCounts {
  canonicalProducts: number;
  sourceProducts: number;
  inactiveProductAliases: number;
  storePrices: number;
  stores?: number;
}

export interface DbSourceOfTruthCounts {
  chains: number;
  stores: number;
  canonicalProducts: number;
  sourceProducts: number;
  inactiveProductAliases: number;
  activeProductAliases: number;
  storePrices: number;
  importSnapshots: number;
}

export interface DbSourceProductSnapshotRow {
  sourceProductId: string;
  chainCode: string;
  chainKey: string;
  sourceItemCode: string;
  sourceItemName: string;
  canonicalKey: string | null;
  sourceRowRef: string | null;
  storeRef: string | null;
  barcodeKind: string;
}

export interface DbInactiveAliasSnapshotRow {
  normalizedAlias: string;
  active: boolean;
  aliasType: string;
  aliasCreationMethod: string;
  supportingCanonicalKeys: string[];
}

export interface DbActiveAliasSnapshotRow {
  active: boolean;
  aliasCreationMethod: string;
  aliasId: string;
  aliasName: string;
  aliasType: string;
  canonicalKey: string | null;
  chainCode: string | null;
  confidence: number | null;
  normalizedAlias: string;
  sourceItemCode: string;
  sourceProductId: string;
  reasons: {
    activationPolicy: string | null;
    activationScope: string | null;
    candidateIds: string[];
    canonicalKey: string | null;
    receiptCode: string | null;
    sourceEvidenceRefs: string[];
  };
}

export interface DbApprovedActiveAliasManifest {
  artifactKind: "approved_active_alias_manifest";
  artifactVersion: "1.0";
  status: "approved_for_evaluator";
  activationPolicy: string;
  activationScope: string;
  approvedGroups: DbApprovedActiveAliasGroup[];
}

export interface DbApprovedActiveAliasGroup {
  groupId: string;
  aliasName: string;
  canonicalKey: string;
  candidateIds: string[];
  expectedSourceBackedAliasRows: number;
  normalizedAlias: string;
  receiptCode: string;
  reviewRefs: string[];
  selectedChainCodes: string[];
  sourceEvidenceRefs: string[];
}

export interface DbStorePriceScope {
  allowedRefreshSnapshotDates?: string[];
  priceImportId: string;
  includedCanonicalKeys: string[];
  excludedCanonicalKeys: string[];
  targetStorePriceRows: number;
  excludedSourceRows: number;
}

export interface DbStorePriceImportSnapshotRow {
  priceImportId: string;
  rowCounts: {
    selectedSourceProducts?: number | null;
    sourceFiles?: number | null;
    storePrices?: number | null;
  };
  snapshotDate: string | null;
  sourceFileSnapshotDates: string[];
  status: string | null;
}

export interface DbStorePriceSnapshotRow {
  canonicalKey: string | null;
  storeRef: string | null;
  sourceItemCode: string;
  expectedCanonicalProductId: string | null;
  storePriceCanonicalProductId: string | null;
  price: number | null;
  priceUpdateDate: string | null;
  snapshotDate: string | null;
  source: string | null;
}

export interface DbStorePriceProofReport {
  status:
    | "not_available_price_import_not_verified"
    | "verified_first_live_subset"
    | "invalid_first_live_subset";
  priceImportId: string | null;
  counts: {
    includedSourceRowsFound: number;
    includedStorePricesFound: number;
    excludedSourceRowsFound: number;
    excludedStorePricesFound: number;
    canonicalCacheMismatches: number;
    portalImportSnapshots: number;
  };
  freshness: {
    importSnapshotDates: string[];
    sourceFileSnapshotDates: string[];
    storePriceSnapshotDates: string[];
    priceUpdateDateRange: {
      min: string | null;
      max: string | null;
    };
  };
  invalidReasons: string[];
  blockers: string[];
}

export interface DbActiveAliasProofReport {
  status:
    | "not_available_no_approved_active_aliases"
    | "verified_approved_active_aliases"
    | "invalid_active_aliases";
  expected: {
    activationPolicy: string;
    activationScope: string;
    approvedGroupCount: number;
    manifestStatus: DbApprovedActiveAliasManifest["status"];
    sourceBackedAliasRows: number;
    groups: DbApprovedActiveAliasGroup[];
  };
  counts: {
    activeAliasRows: number;
    canonicalKeys: number;
    normalizedAliases: number;
    sourceItemCodes: number;
    selectedChains: number;
  };
  approvedCanonicalKeys: string[];
  approvedNormalizedAliases: string[];
  approvedSourceItemCodes: string[];
  invalidReasons: string[];
  blockers: string[];
}

export type DbGoldSetCaseOutcome =
  | "blocked_alias_or_fuzzy_not_executable"
  | "blocked_missing_resolved_barcode"
  | "blocked_db_source_row_missing"
  | "blocked_ambiguous_db_source_code"
  | "pass_exact_source_code_expected_canonical"
  | "pass_exact_source_code_catalog_search_equivalent"
  | "pass_no_executable_source_code_no_auto_match"
  | "pass_exact_source_code_not_found_no_auto_match"
  | "fail_false_positive_exact_match"
  | "fail_wrong_canonical_exact_match";

export interface DbGoldSetCaseEvaluation {
  caseId: string;
  caseType: GoldSetCaseType;
  expectedCanonicalKey: string | null;
  expectedDecision: string;
  executableSourceCode: string | null;
  outcome: DbGoldSetCaseOutcome;
  matchedCanonicalKeys: string[];
  matchedSourceRowRefs: string[];
  falsePositive: boolean;
  wrongCanonicalMatch: boolean;
  promotionAllowed: false;
  blockers: string[];
}

export interface DbSourceOfTruthEvaluatorReport {
  artifactKind: "mvp_db_source_of_truth_evaluator";
  artifactVersion: "1.0";
  status: "blocked_db_source_of_truth_evaluator" | "invalid_db_source_of_truth_evaluator";
  mode: "read-only";
  dbSnapshot: {
    loadedFrom: DbSourceOfTruthSnapshot["loadedFrom"];
    counts: DbSourceOfTruthCounts;
    countExpectations: DbSourceOfTruthCounts;
    countFailures: string[];
  };
  storePriceProof: DbStorePriceProofReport;
  activeAliasProof: DbActiveAliasProofReport;
  goldSet: {
    status: GoldSetArtifact["status"];
    cases: number;
    caseTypeCounts: Record<GoldSetCaseType, number>;
  };
  totals: {
    cases: number;
    executableExactCodeCases: number;
    exactPositivePass: number;
    missingPositiveSourceRows: number;
    unresolvedBarcodeCases: number;
    blockedAliasOrFuzzyCases: number;
    negativeOrAmbiguousNoExecutable: number;
    exactNoMatchNegatives: number;
    ambiguousDbSourceCodes: number;
    wrongCanonicalMatches: number;
    falsePositives: number;
    promotionAllowed: 0;
  };
  cases: DbGoldSetCaseEvaluation[];
  capabilityFlags: {
    evaluatorExecuted: boolean;
    liveDatabaseSnapshotLoaded: boolean;
    zeroFalsePositives: boolean;
    mayActivateAliases: false;
    mayRunRuntimeMatcher: false;
    mayPromoteGoldSet: false;
    mayPromoteLiveProof: false;
    storePricesAvailable: boolean;
    activeAliasMatchingReady: boolean;
    livePriceComparisonReady: false;
  };
  blockers: string[];
  invalidReasons: string[];
  exitPolicy: {
    expectedCurrentState: "blocked_valid_db_source_of_truth_evaluator";
    exitCode: 0 | 1;
    failureReasons: string[];
  };
}

const EXPECTED_CASE_TYPE_COUNTS: Record<GoldSetCaseType, number> = {
  positive_alias: 30,
  barcode_positive: 8,
  negative_near_miss: 12,
  ambiguous_no_auto_match: 2,
};
const MVP_CHAIN_CODES = ["7290027600007", "7290058140886"] as const;

export function buildDbSourceOfTruthEvaluatorReport(input: {
  approvedActiveAliasManifest: DbApprovedActiveAliasManifest;
  controlledCatalogExpansionCounts?: DbControlledCatalogExpansionCounts;
  fixture: StaticCanonicalSeedFixture;
  goldSet: GoldSetArtifact;
  snapshot: DbSourceOfTruthSnapshot;
  storePriceScope?: DbStorePriceScope;
}): DbSourceOfTruthEvaluatorReport {
  const countExpectations = expectedCounts(
    input.fixture,
    input.snapshot,
    input.controlledCatalogExpansionCounts,
    input.storePriceScope,
  );
  const countFailures = collectCountFailures(input.snapshot.counts, countExpectations);
  const sourceRowsByCode = groupSourceRowsByCode(input.snapshot.sourceRows);
  const cases = input.goldSet.cases.map((goldCase) =>
    evaluateGoldCase(goldCase, sourceRowsByCode),
  );
  const totals = summarizeCases(cases);
  const storePriceProof = buildStorePriceProof(input);
  const activeAliasProof = buildActiveAliasProof(
    input.snapshot.activeAliases ?? [],
    input.approvedActiveAliasManifest,
  );
  const invalidReasons = collectInvalidReasons({
    activeAliasProof,
    countFailures,
    fixture: input.fixture,
    goldSet: input.goldSet,
    snapshot: input.snapshot,
    storePriceProof,
    totals,
  });
  const status =
    invalidReasons.length > 0
      ? "invalid_db_source_of_truth_evaluator"
      : "blocked_db_source_of_truth_evaluator";

  return {
    artifactKind: "mvp_db_source_of_truth_evaluator",
    artifactVersion: "1.0",
    status,
    mode: "read-only",
    dbSnapshot: {
      loadedFrom: input.snapshot.loadedFrom,
      counts: { ...input.snapshot.counts },
      countExpectations,
      countFailures,
    },
    storePriceProof,
    activeAliasProof,
    goldSet: {
      status: input.goldSet.status,
      cases: input.goldSet.cases.length,
      caseTypeCounts: countGoldSetCaseTypes(input.goldSet),
    },
    totals,
    cases,
    capabilityFlags: {
      evaluatorExecuted: true,
      liveDatabaseSnapshotLoaded: input.snapshot.loadedFrom === "database",
      zeroFalsePositives: totals.falsePositives === 0,
      mayActivateAliases: false,
      mayRunRuntimeMatcher: false,
      mayPromoteGoldSet: false,
      mayPromoteLiveProof: false,
      storePricesAvailable: storePriceProof.status === "verified_first_live_subset",
      activeAliasMatchingReady:
        activeAliasProof.status === "verified_approved_active_aliases",
      livePriceComparisonReady: false,
    },
    blockers: buildBlockers(totals, storePriceProof, activeAliasProof),
    invalidReasons,
    exitPolicy: {
      expectedCurrentState: "blocked_valid_db_source_of_truth_evaluator",
      exitCode: invalidReasons.length === 0 ? 0 : 1,
      failureReasons: [...invalidReasons],
    },
  };
}

function expectedCounts(
  fixture: StaticCanonicalSeedFixture,
  snapshot: DbSourceOfTruthSnapshot,
  controlledCatalogExpansionCounts?: DbControlledCatalogExpansionCounts,
  storePriceScope?: DbStorePriceScope,
): DbSourceOfTruthCounts {
  const expansion = controlledCatalogExpansionCounts ?? {
    canonicalProducts: 0,
    inactiveProductAliases: 0,
    sourceProducts: 0,
    storePrices: 0,
    stores: 0,
  };
  void snapshot;

  return {
    chains: 2,
    stores: 2 + (expansion.stores ?? 0),
    canonicalProducts:
      fixture.validation_summary.canonical_product_count + expansion.canonicalProducts,
    sourceProducts: fixture.validation_summary.source_product_row_count + expansion.sourceProducts,
    inactiveProductAliases:
      fixture.validation_summary.barcode_alias_candidate_count + expansion.inactiveProductAliases,
    activeProductAliases: 0,
    storePrices: (storePriceScope?.targetStorePriceRows ?? 0) + expansion.storePrices,
    importSnapshots: 1,
  };
}

function collectCountFailures(
  actual: DbSourceOfTruthCounts,
  expected: DbSourceOfTruthCounts,
) {
  const failures: string[] = [];

  for (const key of [
    "chains",
    "stores",
    "canonicalProducts",
    "sourceProducts",
    "inactiveProductAliases",
    "activeProductAliases",
  ] satisfies Array<keyof DbSourceOfTruthCounts>) {
    if (actual[key] !== expected[key]) {
      failures.push(`count_drift:${key}:expected_${expected[key]}:actual_${actual[key]}`);
    }
  }

  if (actual.importSnapshots < expected.importSnapshots) {
    failures.push(
      `count_drift:importSnapshots:expected_at_least_${expected.importSnapshots}:actual_${actual.importSnapshots}`,
    );
  }
  if (expected.storePrices > 0 && actual.storePrices < expected.storePrices) {
    failures.push(
      `count_drift:storePrices:expected_at_least_${expected.storePrices}:actual_${actual.storePrices}`,
    );
  }

  return failures;
}

function evaluateGoldCase(
  goldCase: GoldSetCase,
  sourceRowsByCode: ReadonlyMap<string, DbSourceProductSnapshotRow[]>,
): DbGoldSetCaseEvaluation {
  const executableSourceCode = executableSourceCodeForCase(goldCase);
  const base = {
    caseId: goldCase.case_id,
    caseType: goldCase.case_type,
    expectedCanonicalKey: goldCase.expected_canonical_key,
    expectedDecision: goldCase.expected_decision,
    executableSourceCode,
    promotionAllowed: false as const,
  };

  if (!executableSourceCode) {
    if (goldCase.case_type === "barcode_positive") {
      return {
        ...base,
        outcome: "blocked_missing_resolved_barcode",
        matchedCanonicalKeys: [],
        matchedSourceRowRefs: [],
        falsePositive: false,
        wrongCanonicalMatch: false,
        blockers: uniqueStrings([
          "resolved_barcode_missing",
          "barcode_live_proof_blocked",
          ...goldCase.blockers,
        ]),
      };
    }

    return {
      ...base,
      outcome:
        goldCase.case_type === "positive_alias"
          ? "blocked_alias_or_fuzzy_not_executable"
          : "pass_no_executable_source_code_no_auto_match",
      matchedCanonicalKeys: [],
      matchedSourceRowRefs: [],
      falsePositive: false,
      wrongCanonicalMatch: false,
      blockers: uniqueStrings([
        goldCase.case_type === "positive_alias"
          ? "alias_or_fuzzy_case_not_executable_by_exact_source_code_evaluator"
          : "no_executable_source_code_no_auto_match",
        ...goldCase.blockers,
      ]),
    };
  }

  const matchedRows = sourceRowsByCode.get(executableSourceCode) ?? [];
  const matchedCanonicalKeys = uniqueStrings(
    matchedRows
      .map((row) => row.canonicalKey)
      .filter((value): value is string => Boolean(value)),
  );
  const matchedSourceRowRefs = uniqueStrings(
    matchedRows
      .map((row) => row.sourceRowRef)
      .filter((value): value is string => Boolean(value)),
  );

  if (matchedCanonicalKeys.length === 0) {
    const accepts = goldCase.expected_decision === "accept";

    return {
      ...base,
      outcome: accepts
        ? "blocked_db_source_row_missing"
        : "pass_exact_source_code_not_found_no_auto_match",
      matchedCanonicalKeys,
      matchedSourceRowRefs,
      falsePositive: false,
      wrongCanonicalMatch: false,
      blockers: uniqueStrings([
        accepts
          ? `db_source_row_missing:${executableSourceCode}`
          : "exact_source_code_not_found_no_auto_match",
        ...goldCase.blockers,
      ]),
    };
  }

  if (matchedCanonicalKeys.length > 1) {
    return {
      ...base,
      outcome: "blocked_ambiguous_db_source_code",
      matchedCanonicalKeys,
      matchedSourceRowRefs,
      falsePositive: false,
      wrongCanonicalMatch: false,
      blockers: uniqueStrings([
        `ambiguous_db_source_code:${executableSourceCode}`,
        "runtime_exact_match_must_fail_closed",
        ...goldCase.blockers,
      ]),
    };
  }

  const matchedCanonicalKey = matchedCanonicalKeys[0];
  const accepts = goldCase.expected_decision === "accept";
  const expectedCanonicalKey = goldCase.expected_canonical_key;

  if (!accepts) {
    return {
      ...base,
      outcome: "fail_false_positive_exact_match",
      matchedCanonicalKeys,
      matchedSourceRowRefs,
      falsePositive: true,
      wrongCanonicalMatch: false,
      blockers: uniqueStrings([
        `unexpected_exact_match:${matchedCanonicalKey}`,
        ...goldCase.blockers,
      ]),
    };
  }

  if (expectedCanonicalKey !== matchedCanonicalKey) {
    if (
      isCatalogSearchCanonicalEquivalent({
        executableSourceCode,
        goldCase,
        matchedCanonicalKey,
        matchedRows,
      })
    ) {
      return {
        ...base,
        outcome: "pass_exact_source_code_catalog_search_equivalent",
        matchedCanonicalKeys,
        matchedSourceRowRefs,
        falsePositive: false,
        wrongCanonicalMatch: false,
        blockers: uniqueStrings([
          "exact_source_code_maps_catalog_search_canonical_equivalent",
          "still_blocked_until_evaluator_promotion_policy",
          ...goldCase.blockers,
        ]),
      };
    }

    return {
      ...base,
      outcome: "fail_wrong_canonical_exact_match",
      matchedCanonicalKeys,
      matchedSourceRowRefs,
      falsePositive: true,
      wrongCanonicalMatch: true,
      blockers: uniqueStrings([
        `wrong_canonical_match:expected_${expectedCanonicalKey ?? "null"}:actual_${matchedCanonicalKey}`,
        ...goldCase.blockers,
      ]),
    };
  }

  return {
    ...base,
    outcome: "pass_exact_source_code_expected_canonical",
    matchedCanonicalKeys,
    matchedSourceRowRefs,
    falsePositive: false,
    wrongCanonicalMatch: false,
    blockers: uniqueStrings([
      "exact_source_code_maps_expected_canonical",
      "still_blocked_until_evaluator_promotion_policy",
      ...goldCase.blockers,
    ]),
  };
}

function isCatalogSearchCanonicalEquivalent(input: {
  executableSourceCode: string;
  goldCase: GoldSetCase;
  matchedCanonicalKey: string;
  matchedRows: DbSourceProductSnapshotRow[];
}) {
  if (
    input.goldCase.case_type !== "barcode_positive" ||
    input.goldCase.expected_decision !== "accept" ||
    !input.goldCase.expected_canonical_key
  ) {
    return false;
  }

  if (
    !input.matchedCanonicalKey.startsWith("cp_catalog_search_") ||
    !input.matchedCanonicalKey.endsWith(`_${input.executableSourceCode}`)
  ) {
    return false;
  }

  return input.matchedRows.every(
    (row) =>
      row.sourceItemCode === input.executableSourceCode &&
      row.canonicalKey === input.matchedCanonicalKey,
  );
}

function executableSourceCodeForCase(goldCase: GoldSetCase) {
  if (goldCase.case_type === "barcode_positive") {
    return normalizedExecutableCode(
      goldCase.barcode_evidence?.resolved_source_item_code ?? null,
    );
  }

  return normalizedExecutableCode(goldCase.source_item_code);
}

function normalizedExecutableCode(value: string | null | undefined) {
  if (!value) return null;
  const normalized = value.trim();
  return /^\d{7,14}$/u.test(normalized) ? normalized : null;
}

function groupSourceRowsByCode(rows: DbSourceProductSnapshotRow[]) {
  const grouped = new Map<string, DbSourceProductSnapshotRow[]>();

  for (const row of rows) {
    const existing = grouped.get(row.sourceItemCode) ?? [];
    existing.push(row);
    grouped.set(row.sourceItemCode, existing);
  }

  return grouped;
}

function summarizeCases(cases: DbGoldSetCaseEvaluation[]) {
  return {
    cases: cases.length,
    executableExactCodeCases: cases.filter((goldCase) => goldCase.executableSourceCode !== null)
      .length,
    exactPositivePass:
      countOutcome(cases, "pass_exact_source_code_expected_canonical") +
      countOutcome(cases, "pass_exact_source_code_catalog_search_equivalent"),
    missingPositiveSourceRows: countOutcome(cases, "blocked_db_source_row_missing"),
    unresolvedBarcodeCases: countOutcome(cases, "blocked_missing_resolved_barcode"),
    blockedAliasOrFuzzyCases: countOutcome(cases, "blocked_alias_or_fuzzy_not_executable"),
    negativeOrAmbiguousNoExecutable: countOutcome(
      cases,
      "pass_no_executable_source_code_no_auto_match",
    ),
    exactNoMatchNegatives: countOutcome(cases, "pass_exact_source_code_not_found_no_auto_match"),
    ambiguousDbSourceCodes: countOutcome(cases, "blocked_ambiguous_db_source_code"),
    wrongCanonicalMatches: cases.filter((goldCase) => goldCase.wrongCanonicalMatch).length,
    falsePositives: cases.filter((goldCase) => goldCase.falsePositive).length,
    promotionAllowed: 0 as const,
  };
}

function countOutcome(
  cases: DbGoldSetCaseEvaluation[],
  outcome: DbGoldSetCaseOutcome,
) {
  return cases.filter((goldCase) => goldCase.outcome === outcome).length;
}

function buildStorePriceProof(input: {
  fixture: StaticCanonicalSeedFixture;
  snapshot: DbSourceOfTruthSnapshot;
  storePriceScope?: DbStorePriceScope;
}): DbStorePriceProofReport {
  if (input.snapshot.counts.storePrices === 0) {
    return {
      status: "not_available_price_import_not_verified",
      priceImportId: input.storePriceScope?.priceImportId ?? null,
      counts: emptyStorePriceProofCounts(),
      freshness: emptyStorePriceFreshness(),
      invalidReasons: [],
      blockers: ["store_prices_missing_price_comparison_blocked"],
    };
  }

  if (!input.storePriceScope) {
    return {
      status: "invalid_first_live_subset",
      priceImportId: null,
      counts: emptyStorePriceProofCounts(),
      freshness: emptyStorePriceFreshness(),
      invalidReasons: ["store_price_scope_missing"],
      blockers: ["store_price_scope_missing"],
    };
  }

  const scope = input.storePriceScope;
  const includedKeys = new Set(scope.includedCanonicalKeys);
  const excludedKeys = new Set(scope.excludedCanonicalKeys);
  const includedPlanRows = input.fixture.source_product_rows.filter((row) =>
    includedKeys.has(row.canonical_key),
  );
  const excludedPlanRows = input.fixture.source_product_rows.filter((row) =>
    excludedKeys.has(row.canonical_key),
  );
  const priceRowsByKey = groupStorePriceRowsByPlanKey(input.snapshot.storePriceRows ?? []);
  const includedRows = rowsForStorePricePlan(includedPlanRows, priceRowsByKey);
  const excludedRows = rowsForStorePricePlan(excludedPlanRows, priceRowsByKey);
  const importSnapshots = input.snapshot.portalImportSnapshots ?? [];
  const invalidReasons = collectStorePriceInvalidReasons({
    excludedPlanRows,
    excludedRows,
    includedPlanRows,
    includedRows,
    scope,
    snapshot: input.snapshot,
  });
  const status =
    invalidReasons.length === 0
      ? "verified_first_live_subset"
      : "invalid_first_live_subset";

  return {
    status,
    priceImportId: scope.priceImportId,
    counts: {
      includedSourceRowsFound: includedRows.filter((row) => row !== null).length,
      includedStorePricesFound: includedRows.filter((row) => row?.price !== null).length,
      excludedSourceRowsFound: excludedRows.filter((row) => row !== null).length,
      excludedStorePricesFound: excludedRows.filter((row) => row?.price !== null).length,
      canonicalCacheMismatches: includedRows.filter(
        (row): row is DbStorePriceSnapshotRow =>
          row !== null &&
          row.price !== null &&
          row.storePriceCanonicalProductId !== row.expectedCanonicalProductId,
      ).length,
      portalImportSnapshots: importSnapshots.length,
    },
    freshness: {
      importSnapshotDates: uniqueStrings(
        importSnapshots.map((snapshot) => snapshot.snapshotDate),
      ),
      sourceFileSnapshotDates: uniqueStrings(
        importSnapshots.flatMap((snapshot) => snapshot.sourceFileSnapshotDates),
      ),
      storePriceSnapshotDates: uniqueStrings(
        includedRows.map((row) => row?.snapshotDate),
      ),
      priceUpdateDateRange: dateRange(
        includedRows.map((row) => row?.priceUpdateDate),
      ),
    },
    invalidReasons,
    blockers: [
      "store_price_evaluator_read_only_no_promotion",
      "live_price_comparison_still_blocked",
      ...(scope.excludedCanonicalKeys.length > 0
        ? ["some_seeded_products_excluded_from_first_price_proof"]
        : []),
    ],
  };
}

function buildActiveAliasProof(
  activeAliases: DbActiveAliasSnapshotRow[],
  manifest: DbApprovedActiveAliasManifest,
): DbActiveAliasProofReport {
  const invalidReasons: string[] = [];
  invalidReasons.push(...collectApprovedActiveAliasManifestInvalidReasons(manifest));
  const expectedGroups = manifest.approvedGroups.map(normalizeApprovedActiveAliasGroup);
  const expectedSourceBackedAliasRows = expectedGroups.reduce(
    (total, group) => total + group.expectedSourceBackedAliasRows,
    0,
  );
  const canonicalKeys = uniqueStrings(activeAliases.map((alias) => alias.canonicalKey));
  const normalizedAliases = uniqueStrings(
    activeAliases.map((alias) => alias.normalizedAlias),
  );
  const sourceItemCodes = uniqueStrings(
    activeAliases.map((alias) => alias.sourceItemCode),
  );
  const selectedChains = uniqueStrings(activeAliases.map((alias) => alias.chainCode));
  const expected = {
    activationPolicy: manifest.activationPolicy,
    activationScope: manifest.activationScope,
    approvedGroupCount: expectedGroups.length,
    manifestStatus: manifest.status,
    sourceBackedAliasRows: expectedSourceBackedAliasRows,
    groups: expectedGroups,
  };

  if (activeAliases.length === 0) {
    return {
      status: "not_available_no_approved_active_aliases",
      expected,
      counts: {
        activeAliasRows: 0,
        canonicalKeys: 0,
        normalizedAliases: 0,
        sourceItemCodes: 0,
        selectedChains: 0,
      },
      approvedCanonicalKeys: [],
      approvedNormalizedAliases: [],
      approvedSourceItemCodes: [],
      invalidReasons,
      blockers: [
        expectedGroups.length > 0
          ? "approved_active_aliases_missing_from_db"
          : "active_alias_matching_unavailable_no_approved_active_aliases",
      ],
    };
  }

  if (activeAliases.length !== expectedSourceBackedAliasRows) {
    invalidReasons.push(
      `active_alias_row_count:expected_${expectedSourceBackedAliasRows}:actual_${activeAliases.length}`,
    );
  }

  const canonicalKeysByAlias = new Map<string, Set<string>>();
  const sourceProducts = new Set<string>();
  const activeAliasesByGroup = new Map<string, DbActiveAliasSnapshotRow[]>();
  const expectedGroupsByKey = new Map(
    expectedGroups.map((group) => [approvedActiveAliasGroupKey(group), group]),
  );

  for (const alias of activeAliases) {
    const groupKey = approvedActiveAliasRowKey(alias);
    const group = expectedGroupsByKey.get(groupKey);
    if (!group) {
      invalidReasons.push(
        `unapproved_active_alias:${alias.canonicalKey ?? "missing"}:${alias.sourceItemCode}:${alias.normalizedAlias}`,
      );
    } else {
      const groupAliases = activeAliasesByGroup.get(group.groupId) ?? [];
      groupAliases.push(alias);
      activeAliasesByGroup.set(group.groupId, groupAliases);
    }

    const aliasCanonicalKeys =
      canonicalKeysByAlias.get(alias.normalizedAlias) ?? new Set<string>();
    if (alias.canonicalKey) {
      aliasCanonicalKeys.add(alias.canonicalKey);
    }
    canonicalKeysByAlias.set(alias.normalizedAlias, aliasCanonicalKeys);

    if (sourceProducts.has(alias.sourceProductId)) {
      invalidReasons.push(`duplicate_active_alias_source_product:${alias.sourceProductId}`);
    }
    sourceProducts.add(alias.sourceProductId);

    if (!alias.active) {
      invalidReasons.push(`active_alias_not_active:${alias.aliasId}`);
    }
    if (alias.aliasType !== "receipt_name") {
      invalidReasons.push(`active_alias_type:${alias.aliasId}:${alias.aliasType}`);
    }
    if (alias.aliasCreationMethod !== "manual_review") {
      invalidReasons.push(
        `active_alias_creation_method:${alias.aliasId}:${alias.aliasCreationMethod}`,
      );
    }
    if (alias.confidence === null || alias.confidence <= 0 || alias.confidence > 1) {
      invalidReasons.push(`active_alias_confidence:${alias.aliasId}:${alias.confidence ?? "missing"}`);
    }
    if (alias.reasons.activationPolicy !== manifest.activationPolicy) {
      invalidReasons.push(
        `active_alias_policy:${alias.aliasId}:${alias.reasons.activationPolicy ?? "missing"}`,
      );
    }
    if (alias.reasons.activationScope !== manifest.activationScope) {
      invalidReasons.push(
        `active_alias_scope:${alias.aliasId}:${alias.reasons.activationScope ?? "missing"}`,
      );
    }
    if (group && alias.aliasName !== group.aliasName) {
      invalidReasons.push(`active_alias_name:${alias.aliasId}:${alias.aliasName}`);
    }
    if (group && alias.reasons.canonicalKey !== group.canonicalKey) {
      invalidReasons.push(
        `active_alias_reason_canonical:${alias.aliasId}:${alias.reasons.canonicalKey ?? "missing"}`,
      );
    }
    if (group && alias.reasons.receiptCode !== group.receiptCode) {
      invalidReasons.push(
        `active_alias_reason_receipt_code:${alias.aliasId}:${alias.reasons.receiptCode ?? "missing"}`,
      );
    }
    if (alias.reasons.sourceEvidenceRefs.length === 0) {
      invalidReasons.push(`active_alias_source_evidence_missing:${alias.aliasId}`);
    }
    if (
      group &&
      !alias.reasons.sourceEvidenceRefs.every((ref) => group.sourceEvidenceRefs.includes(ref))
    ) {
      invalidReasons.push(`active_alias_source_evidence_unapproved:${alias.aliasId}`);
    }
    if (alias.reasons.candidateIds.length === 0) {
      invalidReasons.push(`active_alias_candidate_ids_missing:${alias.aliasId}`);
    }
    if (group && !alias.reasons.candidateIds.every((id) => group.candidateIds.includes(id))) {
      invalidReasons.push(`active_alias_candidate_ids_unapproved:${alias.aliasId}`);
    }
  }

  for (const group of expectedGroups) {
    const groupAliases = activeAliasesByGroup.get(group.groupId) ?? [];
    if (groupAliases.length === 0) {
      invalidReasons.push(`approved_active_alias_group_missing:${group.groupId}`);
      continue;
    }
    if (groupAliases.length !== group.expectedSourceBackedAliasRows) {
      invalidReasons.push(
        `approved_active_alias_group_row_count:${group.groupId}:expected_${group.expectedSourceBackedAliasRows}:actual_${groupAliases.length}`,
      );
    }
    const groupSelectedChains = uniqueStrings(groupAliases.map((alias) => alias.chainCode)).sort();
    if (groupSelectedChains.join(",") !== group.selectedChainCodes.join(",")) {
      invalidReasons.push(
        `approved_active_alias_group_chains:${group.groupId}:expected_${group.selectedChainCodes.join(",")}:actual_${groupSelectedChains.join(",") || "missing"}`,
      );
    }
  }

  for (const [normalizedAlias, aliasCanonicalKeys] of canonicalKeysByAlias) {
    if (aliasCanonicalKeys.size > 1) {
      invalidReasons.push(`ambiguous_active_alias:${normalizedAlias}`);
    }
  }

  const status =
    invalidReasons.length === 0
      ? "verified_approved_active_aliases"
      : "invalid_active_aliases";

  return {
    status,
    expected,
    counts: {
      activeAliasRows: activeAliases.length,
      canonicalKeys: canonicalKeys.length,
      normalizedAliases: normalizedAliases.length,
      sourceItemCodes: sourceItemCodes.length,
      selectedChains: selectedChains.length,
    },
    approvedCanonicalKeys: canonicalKeys,
    approvedNormalizedAliases: normalizedAliases,
    approvedSourceItemCodes: sourceItemCodes,
    invalidReasons,
    blockers:
      status === "verified_approved_active_aliases"
        ? ["active_alias_evaluator_read_only_no_broad_promotion"]
        : ["active_alias_proof_invalid"],
  };
}

function collectApprovedActiveAliasManifestInvalidReasons(
  manifest: DbApprovedActiveAliasManifest,
) {
  const reasons: string[] = [];
  if (manifest.artifactKind !== "approved_active_alias_manifest") {
    reasons.push(`approved_active_alias_manifest_kind:${manifest.artifactKind}`);
  }
  if (manifest.artifactVersion !== "1.0") {
    reasons.push(`approved_active_alias_manifest_version:${manifest.artifactVersion}`);
  }
  if (manifest.status !== "approved_for_evaluator") {
    reasons.push(`approved_active_alias_manifest_status:${manifest.status}`);
  }
  if (!manifest.activationPolicy) {
    reasons.push("approved_active_alias_manifest_policy_missing");
  }
  if (!manifest.activationScope) {
    reasons.push("approved_active_alias_manifest_scope_missing");
  }

  const groupIds = new Set<string>();
  const groupKeys = new Set<string>();
  for (const group of manifest.approvedGroups) {
    if (!group.groupId) {
      reasons.push("approved_active_alias_group_id_missing");
    } else if (groupIds.has(group.groupId)) {
      reasons.push(`approved_active_alias_group_id_duplicate:${group.groupId}`);
    }
    groupIds.add(group.groupId);

    const normalizedGroup = normalizeApprovedActiveAliasGroup(group);
    const groupKey = approvedActiveAliasGroupKey(normalizedGroup);
    if (groupKeys.has(groupKey)) {
      reasons.push(`approved_active_alias_group_duplicate:${group.groupId}`);
    }
    groupKeys.add(groupKey);

    if (!group.aliasName) reasons.push(`approved_active_alias_alias_name_missing:${group.groupId}`);
    if (!group.normalizedAlias) {
      reasons.push(`approved_active_alias_normalized_alias_missing:${group.groupId}`);
    }
    if (!group.canonicalKey) reasons.push(`approved_active_alias_canonical_missing:${group.groupId}`);
    if (!/^\d{7,14}$/u.test(group.receiptCode)) {
      reasons.push(`approved_active_alias_receipt_code:${group.groupId}:${group.receiptCode}`);
    }
    if (group.expectedSourceBackedAliasRows < 1) {
      reasons.push(`approved_active_alias_expected_rows:${group.groupId}`);
    }
    if (normalizedGroup.selectedChainCodes.length === 0) {
      reasons.push(`approved_active_alias_chains_missing:${group.groupId}`);
    }
    if (!normalizedGroup.selectedChainCodes.every((code) => MVP_CHAIN_CODES.includes(code as typeof MVP_CHAIN_CODES[number]))) {
      reasons.push(`approved_active_alias_chains_invalid:${group.groupId}`);
    }
    if (normalizedGroup.candidateIds.length === 0) {
      reasons.push(`approved_active_alias_candidates_missing:${group.groupId}`);
    }
    if (normalizedGroup.sourceEvidenceRefs.length === 0) {
      reasons.push(`approved_active_alias_source_evidence_missing:${group.groupId}`);
    }
    if (normalizedGroup.reviewRefs.length === 0) {
      reasons.push(`approved_active_alias_review_refs_missing:${group.groupId}`);
    }
  }

  return uniqueStrings(reasons);
}

function normalizeApprovedActiveAliasGroup(
  group: DbApprovedActiveAliasGroup,
): DbApprovedActiveAliasGroup {
  return {
    ...group,
    candidateIds: uniqueStrings(group.candidateIds).sort(),
    reviewRefs: uniqueStrings(group.reviewRefs).sort(),
    selectedChainCodes: uniqueStrings(group.selectedChainCodes).sort(),
    sourceEvidenceRefs: uniqueStrings(group.sourceEvidenceRefs).sort(),
  };
}

function approvedActiveAliasGroupKey(group: DbApprovedActiveAliasGroup) {
  return `${group.canonicalKey}\u0000${group.receiptCode}\u0000${group.normalizedAlias}`;
}

function approvedActiveAliasRowKey(alias: DbActiveAliasSnapshotRow) {
  return `${alias.canonicalKey ?? ""}\u0000${alias.sourceItemCode}\u0000${alias.normalizedAlias}`;
}

function emptyStorePriceProofCounts(): DbStorePriceProofReport["counts"] {
  return {
    includedSourceRowsFound: 0,
    includedStorePricesFound: 0,
    excludedSourceRowsFound: 0,
    excludedStorePricesFound: 0,
    canonicalCacheMismatches: 0,
    portalImportSnapshots: 0,
  };
}

function emptyStorePriceFreshness(): DbStorePriceProofReport["freshness"] {
  return {
    importSnapshotDates: [],
    sourceFileSnapshotDates: [],
    storePriceSnapshotDates: [],
    priceUpdateDateRange: {
      min: null,
      max: null,
    },
  };
}

function collectStorePriceInvalidReasons(input: {
  excludedPlanRows: StaticCanonicalSeedFixture["source_product_rows"];
  excludedRows: Array<DbStorePriceSnapshotRow | null>;
  includedPlanRows: StaticCanonicalSeedFixture["source_product_rows"];
  includedRows: Array<DbStorePriceSnapshotRow | null>;
  scope: DbStorePriceScope;
  snapshot: DbSourceOfTruthSnapshot;
}) {
  const reasons: string[] = [];
  const priceRowsByKey = groupStorePriceRowsByPlanKey(input.snapshot.storePriceRows ?? []);

  if (input.includedPlanRows.length !== input.scope.targetStorePriceRows) {
    reasons.push(
      `store_price_scope_target_rows:expected_${input.scope.targetStorePriceRows}:actual_${input.includedPlanRows.length}`,
    );
  }

  if (input.excludedPlanRows.length !== input.scope.excludedSourceRows) {
    reasons.push(
      `store_price_scope_excluded_rows:expected_${input.scope.excludedSourceRows}:actual_${input.excludedPlanRows.length}`,
    );
  }

  for (const row of [...input.includedPlanRows, ...input.excludedPlanRows]) {
    const key = storePricePlanKey(row.store_ref, row.source_item_code);
    const rows = priceRowsByKey.get(key) ?? [];
    if (rows.length === 0) {
      reasons.push(`missing_price_scope_source_row:${key}`);
    }
    if (rows.length > 1) {
      reasons.push(`duplicate_price_scope_source_row:${key}`);
    }
  }

  for (const row of input.includedRows) {
    if (!row) continue;
    const key = storePricePlanKey(row.storeRef, row.sourceItemCode);
    if (row.price === null) {
      reasons.push(`missing_included_store_price:${key}`);
    }
    if (row.source !== null && row.source !== "portal") {
      reasons.push(`unexpected_store_price_source:${key}:${row.source}`);
    }
    if (
      row.price !== null &&
      row.storePriceCanonicalProductId !== row.expectedCanonicalProductId
    ) {
      reasons.push(`canonical_cache_mismatch:${key}`);
    }
  }

  for (const row of input.excludedRows) {
    if (row !== null && row.price !== null) {
      reasons.push(
        `excluded_store_price_present:${storePricePlanKey(row.storeRef, row.sourceItemCode)}`,
      );
    }
  }

  const importSnapshots = input.snapshot.portalImportSnapshots ?? [];
  if (importSnapshots.length !== 1) {
    reasons.push(`portal_import_snapshot_count:${importSnapshots.length}`);
  }

  for (const importSnapshot of importSnapshots) {
    if (importSnapshot.priceImportId !== input.scope.priceImportId) {
      reasons.push(`portal_import_snapshot_id:${importSnapshot.priceImportId}`);
    }
    if (importSnapshot.status !== "completed") {
      reasons.push(`portal_import_snapshot_status:${importSnapshot.status ?? "missing"}`);
    }
    if (importSnapshot.rowCounts.selectedSourceProducts !== input.scope.targetStorePriceRows) {
      reasons.push(
        `portal_import_selected_source_count:expected_${input.scope.targetStorePriceRows}:actual_${importSnapshot.rowCounts.selectedSourceProducts ?? "missing"}`,
      );
    }
    if (importSnapshot.rowCounts.storePrices !== input.scope.targetStorePriceRows) {
      reasons.push(
        `portal_import_store_price_count:expected_${input.scope.targetStorePriceRows}:actual_${importSnapshot.rowCounts.storePrices ?? "missing"}`,
      );
    }
  }

  const importSnapshotDates = uniqueStrings(
    importSnapshots.map((snapshot) => snapshot.snapshotDate),
  );
  const sourceFileSnapshotDates = uniqueStrings(
    importSnapshots.flatMap((snapshot) => snapshot.sourceFileSnapshotDates),
  );
  const allowedStorePriceSnapshotDates = uniqueStrings([
    ...sourceFileSnapshotDates,
    ...(input.scope.allowedRefreshSnapshotDates ?? []),
  ]);
  const storePriceSnapshotDates = uniqueStrings(
    input.includedRows.map((row) => row?.snapshotDate),
  );

  const latestSourceFileSnapshotDate = [...sourceFileSnapshotDates].sort().at(-1);
  if (
    latestSourceFileSnapshotDate &&
    !importSnapshotDates.includes(latestSourceFileSnapshotDate)
  ) {
    reasons.push(
      `latest_source_file_snapshot_date_not_in_import_snapshot:${latestSourceFileSnapshotDate}`,
    );
  }

  for (const date of storePriceSnapshotDates) {
    if (!allowedStorePriceSnapshotDates.includes(date)) {
      reasons.push(`store_price_snapshot_date_not_in_source_files:${date}`);
    }
  }

  return uniqueStrings(reasons);
}

function groupStorePriceRowsByPlanKey(rows: DbStorePriceSnapshotRow[]) {
  const grouped = new Map<string, DbStorePriceSnapshotRow[]>();

  for (const row of rows) {
    const key = storePricePlanKey(row.storeRef, row.sourceItemCode);
    const existing = grouped.get(key) ?? [];
    existing.push(row);
    grouped.set(key, existing);
  }

  return grouped;
}

function rowsForStorePricePlan(
  planRows: StaticCanonicalSeedFixture["source_product_rows"],
  rowsByKey: ReadonlyMap<string, DbStorePriceSnapshotRow[]>,
) {
  return planRows.map((row) => {
    const rows = rowsByKey.get(storePricePlanKey(row.store_ref, row.source_item_code)) ?? [];
    return rows.length === 1 ? rows[0] : null;
  });
}

function storePricePlanKey(storeRef: string | null, sourceItemCode: string) {
  return `${storeRef ?? "<missing-store-ref>"}:${sourceItemCode}`;
}

function dateRange(values: Array<string | null | undefined>) {
  const sorted = uniqueStrings(values).sort();
  return {
    min: sorted[0] ?? null,
    max: sorted.at(-1) ?? null,
  };
}

function collectInvalidReasons(input: {
  activeAliasProof: DbActiveAliasProofReport;
  countFailures: string[];
  fixture: StaticCanonicalSeedFixture;
  goldSet: GoldSetArtifact;
  snapshot: DbSourceOfTruthSnapshot;
  storePriceProof: DbStorePriceProofReport;
  totals: DbSourceOfTruthEvaluatorReport["totals"];
}) {
  const reasons = [
    ...input.countFailures,
    ...input.storePriceProof.invalidReasons,
    ...input.activeAliasProof.invalidReasons,
  ];
  const caseTypeCounts = countGoldSetCaseTypes(input.goldSet);

  if (input.goldSet.cases.length !== 52) {
    reasons.push(`gold_set_case_count:${input.goldSet.cases.length}`);
  }

  for (const [caseType, expectedCount] of Object.entries(EXPECTED_CASE_TYPE_COUNTS)) {
    const actualCount = caseTypeCounts[caseType as GoldSetCaseType] ?? 0;
    if (actualCount !== expectedCount) {
      reasons.push(
        `gold_set_case_type_count:${caseType}:expected_${expectedCount}:actual_${actualCount}`,
      );
    }
  }

  if (input.fixture.validation_summary.canonical_product_count !== 11) {
    reasons.push(
      `fixture_canonical_count:${input.fixture.validation_summary.canonical_product_count}`,
    );
  }

  if (input.totals.falsePositives > 0) {
    reasons.push(`false_positives:${input.totals.falsePositives}`);
  }

  if (input.totals.wrongCanonicalMatches > 0) {
    reasons.push(`wrong_canonical_matches:${input.totals.wrongCanonicalMatches}`);
  }

  if (input.totals.ambiguousDbSourceCodes > 0) {
    reasons.push(`ambiguous_db_source_codes:${input.totals.ambiguousDbSourceCodes}`);
  }

  if (input.snapshot.sourceRows.some((row) => row.canonicalKey === null)) {
    reasons.push("db_source_rows_missing_canonical_key");
  }

  if (input.snapshot.counts.activeProductAliases > 0) {
    reasons.push(
      `active_seed_barcode_aliases_present:${input.snapshot.counts.activeProductAliases}`,
    );
  }

  return reasons;
}

function buildBlockers(
  totals: DbSourceOfTruthEvaluatorReport["totals"],
  storePriceProof: DbStorePriceProofReport,
  activeAliasProof: DbActiveAliasProofReport,
) {
  return uniqueStrings([
    "db_evaluator_read_only_no_promotion",
    ...(activeAliasProof.status === "verified_approved_active_aliases"
      ? ["active_alias_evaluator_read_only_no_broad_promotion"]
      : activeAliasProof.status === "invalid_active_aliases"
        ? ["active_alias_proof_invalid"]
        : ["active_alias_matching_unavailable_no_approved_active_aliases"]),
    "fuzzy_matching_blocked_until_false_positive_evaluator",
    "receipt_inputs_missing",
    "broad_ocr_live_proof_blocked_until_source_alias_expansion",
    "barcode_live_proof_blocked",
    ...(storePriceProof.status === "verified_first_live_subset"
      ? ["store_prices_available_but_live_comparison_still_blocked"]
      : storePriceProof.status === "invalid_first_live_subset"
        ? ["store_price_proof_invalid"]
        : ["store_prices_missing_price_comparison_blocked"]),
    ...storePriceProof.blockers,
    ...(totals.missingPositiveSourceRows > 0
      ? ["some_positive_barcode_cases_missing_db_source_rows"]
      : []),
    ...(totals.unresolvedBarcodeCases > 0
      ? ["some_barcode_cases_unresolved"]
      : []),
  ]);
}

function countGoldSetCaseTypes(goldSet: GoldSetArtifact) {
  const counts: Record<GoldSetCaseType, number> = {
    positive_alias: 0,
    barcode_positive: 0,
    negative_near_miss: 0,
    ambiguous_no_auto_match: 0,
  };

  for (const goldCase of goldSet.cases) {
    counts[goldCase.case_type] += 1;
  }

  return counts;
}

function uniqueStrings(values: Array<string | null | undefined>) {
  return [
    ...new Set(values.filter((value): value is string => typeof value === "string")),
  ];
}
