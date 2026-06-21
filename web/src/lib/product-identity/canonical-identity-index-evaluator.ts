import type {
  CanonicalIdentityDiagnosticReport,
  CanonicalIdentityMatchResult,
} from "./canonical-identity-index";

export type {
  CanonicalIdentityDiagnosticReport,
  CanonicalIdentityMatchResult,
} from "./canonical-identity-index";

export type CanonicalIdentityIndexEvaluatorStatus =
  | "evaluator_passed"
  | "evaluator_failed";

export type CanonicalIdentityIndexEvaluatorExpectation =
  | "promote"
  | "do_not_promote";

export type CanonicalIdentityIndexEvaluatorResult =
  | "true_positive"
  | "true_negative"
  | "false_positive"
  | "missing_selected_active"
  | "active_row_with_blockers";

export interface CanonicalIdentityIndexEvaluatorCaseResult {
  lineId: string;
  rawName: string;
  itemCode: string | null;
  expected: CanonicalIdentityIndexEvaluatorExpectation;
  result: CanonicalIdentityIndexEvaluatorResult;
  status: CanonicalIdentityMatchResult["status"];
  selectedCanonicalProductId: string | null;
  selectedCanonicalName: string | null;
  blockers: string[];
}

export interface CanonicalIdentityIndexEvaluatorReport {
  artifact: "canonical_identity_index_evaluator";
  artifactVersion: "0.1";
  sourceArtifactRef: string;
  status: CanonicalIdentityIndexEvaluatorStatus;
  counts: {
    totalCases: number;
    activeRuntimeCandidates: number;
    blockedNonPromotableRows: number;
    falsePositives: number;
    activeRowsWithBlockers: number;
    missingSelectedActiveRows: number;
  };
  capabilityFlags: {
    mayActivateAliases: false;
    mayEnableBroadFuzzyMatching: false;
    mayPromoteCustomerFacingMatches: false;
    mayPromoteIdentityIndexDiagnosticLookupRows: boolean;
    mayWriteDb: false;
  };
  caseResults: CanonicalIdentityIndexEvaluatorCaseResult[];
}

export function buildCanonicalIdentityIndexEvaluatorReport({
  diagnosticReport,
}: {
  diagnosticReport: CanonicalIdentityDiagnosticReport;
}): CanonicalIdentityIndexEvaluatorReport {
  const activeResults = diagnosticReport.rows.activeRuntime.map((row) =>
    evaluateActiveRuntimeRow(row),
  );
  const blockedResults = [
    ...diagnosticReport.rows.needsReview,
    ...diagnosticReport.rows.blockedAmbiguous,
    ...diagnosticReport.rows.noCandidate,
  ].map((row) => evaluateNonPromotableRow(row));
  const caseResults = [...activeResults, ...blockedResults];
  const falsePositives = countResults(caseResults, "false_positive");
  const activeRowsWithBlockers = countResults(
    caseResults,
    "active_row_with_blockers",
  );
  const missingSelectedActiveRows = countResults(
    caseResults,
    "missing_selected_active",
  );
  const activeRuntimeCandidates = activeResults.filter(
    (row) => row.result === "true_positive",
  ).length;
  const status =
    falsePositives === 0 &&
    activeRowsWithBlockers === 0 &&
    missingSelectedActiveRows === 0
      ? "evaluator_passed"
      : "evaluator_failed";

  return {
    artifact: "canonical_identity_index_evaluator",
    artifactVersion: "0.1",
    sourceArtifactRef: diagnosticReport.artifactRef,
    status,
    counts: {
      totalCases: caseResults.length,
      activeRuntimeCandidates,
      blockedNonPromotableRows: blockedResults.length,
      falsePositives,
      activeRowsWithBlockers,
      missingSelectedActiveRows,
    },
    capabilityFlags: {
      mayActivateAliases: false,
      mayEnableBroadFuzzyMatching: false,
      mayPromoteCustomerFacingMatches: false,
      mayPromoteIdentityIndexDiagnosticLookupRows:
        status === "evaluator_passed" && activeRuntimeCandidates > 0,
      mayWriteDb: false,
    },
    caseResults,
  };
}

function evaluateActiveRuntimeRow(
  row: CanonicalIdentityMatchResult,
): CanonicalIdentityIndexEvaluatorCaseResult {
  if (!row.selected) {
    return caseResult(row, "promote", "missing_selected_active");
  }

  if (row.blockers.length > 0 || row.selected.blockers.length > 0) {
    return caseResult(row, "promote", "active_row_with_blockers");
  }

  return caseResult(row, "promote", "true_positive");
}

function evaluateNonPromotableRow(
  row: CanonicalIdentityMatchResult,
): CanonicalIdentityIndexEvaluatorCaseResult {
  if (row.status === "active_runtime") {
    return caseResult(row, "do_not_promote", "false_positive");
  }

  return caseResult(row, "do_not_promote", "true_negative");
}

function caseResult(
  row: CanonicalIdentityMatchResult,
  expected: CanonicalIdentityIndexEvaluatorExpectation,
  result: CanonicalIdentityIndexEvaluatorResult,
): CanonicalIdentityIndexEvaluatorCaseResult {
  return {
    lineId: row.lineId,
    rawName: row.rawName,
    itemCode: row.itemCode,
    expected,
    result,
    status: row.status,
    selectedCanonicalProductId: row.selected?.canonicalProductId ?? null,
    selectedCanonicalName: row.selected?.canonicalName ?? null,
    blockers: [...new Set([...row.blockers, ...(row.selected?.blockers ?? [])])],
  };
}

function countResults(
  rows: CanonicalIdentityIndexEvaluatorCaseResult[],
  result: CanonicalIdentityIndexEvaluatorResult,
): number {
  return rows.filter((row) => row.result === result).length;
}
