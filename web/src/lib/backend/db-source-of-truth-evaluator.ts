import type { GoldSetArtifact, GoldSetCase, GoldSetCaseType } from "../product-identity";
import type { StaticCanonicalSeedFixture } from "../product-identity/source-of-truth-evaluator";

export interface DbSourceOfTruthSnapshot {
  loadedFrom: "database" | "test_snapshot";
  counts: DbSourceOfTruthCounts;
  sourceRows: DbSourceProductSnapshotRow[];
  inactiveAliases: DbInactiveAliasSnapshotRow[];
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

export type DbGoldSetCaseOutcome =
  | "blocked_alias_or_fuzzy_not_executable"
  | "blocked_missing_resolved_barcode"
  | "blocked_db_source_row_missing"
  | "blocked_ambiguous_db_source_code"
  | "pass_exact_source_code_expected_canonical"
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

export function buildDbSourceOfTruthEvaluatorReport(input: {
  fixture: StaticCanonicalSeedFixture;
  goldSet: GoldSetArtifact;
  snapshot: DbSourceOfTruthSnapshot;
}): DbSourceOfTruthEvaluatorReport {
  const countExpectations = expectedCounts(input.fixture, input.snapshot);
  const countFailures = collectCountFailures(input.snapshot.counts, countExpectations);
  const sourceRowsByCode = groupSourceRowsByCode(input.snapshot.sourceRows);
  const cases = input.goldSet.cases.map((goldCase) =>
    evaluateGoldCase(goldCase, sourceRowsByCode),
  );
  const totals = summarizeCases(cases);
  const invalidReasons = collectInvalidReasons({
    countFailures,
    fixture: input.fixture,
    goldSet: input.goldSet,
    snapshot: input.snapshot,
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
      storePricesAvailable: input.snapshot.counts.storePrices > 0,
      livePriceComparisonReady: false,
    },
    blockers: buildBlockers(input.snapshot, totals),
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
): DbSourceOfTruthCounts {
  return {
    chains: 2,
    stores: 2,
    canonicalProducts: fixture.validation_summary.canonical_product_count,
    sourceProducts: fixture.validation_summary.source_product_row_count,
    inactiveProductAliases:
      fixture.validation_summary.barcode_alias_candidate_count,
    activeProductAliases: 0,
    storePrices: snapshot.counts.storePrices,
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
    exactPositivePass: countOutcome(cases, "pass_exact_source_code_expected_canonical"),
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

function collectInvalidReasons(input: {
  countFailures: string[];
  fixture: StaticCanonicalSeedFixture;
  goldSet: GoldSetArtifact;
  snapshot: DbSourceOfTruthSnapshot;
  totals: DbSourceOfTruthEvaluatorReport["totals"];
}) {
  const reasons = [...input.countFailures];
  const caseTypeCounts = countGoldSetCaseTypes(input.goldSet);

  if (input.goldSet.cases.length !== 52) {
    reasons.push(`gold_set_case_count:${input.goldSet.cases.length}`);
  }

  for (const [caseType, expectedCount] of Object.entries(EXPECTED_CASE_TYPE_COUNTS)) {
    const actualCount = caseTypeCounts[caseType as GoldSetCaseType] ?? 0;
    if (actualCount !== expectedCount) {
      reasons.push(`gold_set_case_type_count:${caseType}:expected_${expectedCount}:actual_${actualCount}`);
    }
  }

  if (input.fixture.validation_summary.canonical_product_count !== 9) {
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
    reasons.push(`active_product_aliases_present:${input.snapshot.counts.activeProductAliases}`);
  }

  return reasons;
}

function buildBlockers(
  snapshot: DbSourceOfTruthSnapshot,
  totals: DbSourceOfTruthEvaluatorReport["totals"],
) {
  return uniqueStrings([
    "db_evaluator_read_only_no_promotion",
    "active_alias_matching_blocked",
    "fuzzy_matching_blocked_until_false_positive_evaluator",
    "receipt_inputs_missing",
    "ocr_benchmark_not_passed",
    "barcode_live_proof_blocked",
    ...(snapshot.counts.storePrices > 0
      ? ["store_prices_available_but_live_comparison_still_blocked"]
      : ["store_prices_missing_price_comparison_blocked"]),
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

function uniqueStrings(values: string[]) {
  return [...new Set(values)];
}
