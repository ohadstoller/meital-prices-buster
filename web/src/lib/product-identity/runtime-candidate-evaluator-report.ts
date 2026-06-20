import {
  evaluateRuntimeCandidateGuardrails,
  type RuntimeCandidateCatalogRow,
  type RuntimeCandidateGuardrailCase,
  type RuntimeCandidateGuardrailReport,
} from "./runtime-candidate-scorer";
import { classifySourceCode } from "./classify-source-code";
import { normalizeProductName } from "./normalize-product-name";

export interface RuntimeCandidateEvaluatorInputs {
  catalogVerifyReport: ImportedCatalogVerifyReport;
  maxPositiveCases?: number;
  maxSourceRowsPerCandidate?: number;
}

export interface ImportedCatalogVerifyReport {
  artifactKind?: string;
  acceptedCandidatesSample?: ImportedCatalogAcceptedCandidate[];
}

export interface ImportedCatalogAcceptedCandidate {
  canonical_key: string;
  canonical_name: string;
  source_rows: ImportedCatalogSourceRow[];
}

export interface ImportedCatalogSourceRow {
  barcode_kind?: string | null;
  item_price?: number | null;
  manufacturer_name?: string | null;
  normalized_source_item_name?: string | null;
  quantity_unit?: string | null;
  quantity_value?: number | null;
  source_item_code?: string | null;
  source_item_name?: string | null;
  source_row_ref?: string | null;
  unit_of_measure?: string | null;
}

export interface RuntimeCandidateEvaluatorReport {
  artifact: "runtime_candidate_evaluator_report";
  artifactVersion: "1.0";
  status:
    | "blocked_no_imported_catalog_cases"
    | "runtime_candidate_guardrail_failed"
    | "runtime_candidate_guardrail_passed";
  counts: {
    guardrailCases: number;
    importedCatalogCandidates: number;
    positiveMatchCases: number;
    negativeNoMatchCases: number;
  };
  guardrail: RuntimeCandidateGuardrailReport;
  capabilityFlags: {
    mayEnableRuntimeCandidateMatching: boolean;
    mayPersistAliases: false;
    mayPromoteBroadLiveProof: false;
    mayWriteDb: false;
  };
  blockers: string[];
}

const DEFAULT_MAX_POSITIVE_CASES = 25;
const DEFAULT_MAX_SOURCE_ROWS_PER_CANDIDATE = 2;

export function buildRuntimeCandidateEvaluatorReport(
  inputs: RuntimeCandidateEvaluatorInputs,
): RuntimeCandidateEvaluatorReport {
  const importedCandidates = collectImportedCandidates(inputs.catalogVerifyReport);
  const cases = buildImportedCatalogGuardrailCases(
    importedCandidates,
    inputs.maxPositiveCases ?? DEFAULT_MAX_POSITIVE_CASES,
    inputs.maxSourceRowsPerCandidate ?? DEFAULT_MAX_SOURCE_ROWS_PER_CANDIDATE,
  );
  const guardrail = evaluateRuntimeCandidateGuardrails(cases, {
    allowNameFallbackWhenReceiptCodePresent: true,
  });
  const status = resolveStatus(cases, guardrail);

  return {
    artifact: "runtime_candidate_evaluator_report",
    artifactVersion: "1.0",
    status,
    counts: {
      guardrailCases: cases.length,
      importedCatalogCandidates: importedCandidates.length,
      positiveMatchCases: cases.filter((testCase) => testCase.expected === "match")
        .length,
      negativeNoMatchCases: cases.filter((testCase) => testCase.expected === "no_match")
        .length,
    },
    guardrail,
    capabilityFlags: {
      mayEnableRuntimeCandidateMatching:
        status === "runtime_candidate_guardrail_passed" &&
        guardrail.capabilityFlags.mayEnableRuntimeCandidateMatching,
      mayPersistAliases: false,
      mayPromoteBroadLiveProof: false,
      mayWriteDb: false,
    },
    blockers: buildBlockers(cases, guardrail),
  };
}

function collectImportedCandidates(
  report: ImportedCatalogVerifyReport,
): ImportedCatalogAcceptedCandidate[] {
  return (report.acceptedCandidatesSample ?? []).filter(
    (candidate) =>
      Boolean(candidate.canonical_key) &&
      Boolean(candidate.canonical_name) &&
      Array.isArray(candidate.source_rows) &&
      candidate.source_rows.some((row) => Boolean(row.source_item_name)),
  );
}

function buildImportedCatalogGuardrailCases(
  importedCandidates: ImportedCatalogAcceptedCandidate[],
  maxPositiveCases: number,
  maxSourceRowsPerCandidate: number,
): RuntimeCandidateGuardrailCase[] {
  const cases: RuntimeCandidateGuardrailCase[] = [];
  const positiveCandidates = importedCandidates.slice(
    0,
    Math.max(0, maxPositiveCases),
  );
  const sourceRowsPerCandidate = Math.max(0, maxSourceRowsPerCandidate);

  for (const [index, candidate] of positiveCandidates.entries()) {
    const hardNegative = findHardNegative(importedCandidates, candidate, index);
    if (!hardNegative) continue;

    const receiptSourceRows = namedSourceRows(candidate).slice(
      0,
      sourceRowsPerCandidate,
    );

    for (const [rowIndex, receiptSourceRow] of receiptSourceRows.entries()) {
      const positiveCandidatesRows = [
        ...candidate.source_rows.map((row) =>
          toRuntimeCandidateCatalogRow(candidate, row),
        ),
        ...hardNegative.source_rows.map((row) =>
          toRuntimeCandidateCatalogRow(hardNegative, row),
        ),
      ];

      cases.push(
        buildPositiveImportedCase({
          candidate,
          candidates: positiveCandidatesRows,
          caseKind: "no-code",
          candidateIndex: index,
          rowIndex,
          receiptSourceRow,
          itemCode: null,
        }),
        buildPositiveImportedCase({
          candidate,
          candidates: positiveCandidatesRows,
          caseKind: "private-code",
          candidateIndex: index,
          rowIndex,
          receiptSourceRow,
          itemCode: `LOCAL-${index + 1}-${rowIndex + 1}`,
        }),
      );

      const negativeCandidateRows = buildNegativeCandidateRows(
        hardNegative,
        receiptSourceRow,
      );
      if (negativeCandidateRows.length > 0) {
        cases.push({
          caseId: `imported-negative-${index + 1}-${rowIndex + 1}-${hardNegative.canonical_key}`,
          expected: "no_match",
          receiptLine: {
            id: `imported_receipt_negative_${index + 1}_${rowIndex + 1}`,
            rawName: receiptSourceRow.source_item_name ?? candidate.canonical_name,
            itemCode: null,
            lineTotal: receiptSourceRow.item_price ?? null,
            manufacturerName: receiptSourceRow.manufacturer_name ?? null,
          },
          candidates: negativeCandidateRows,
        });
      }

      const conflictingGlobalCode = firstConflictingGlobalSourceCode(
        hardNegative.source_rows,
        receiptSourceRow.source_item_code ?? null,
      );
      if (conflictingGlobalCode) {
        cases.push({
          caseId: `imported-negative-global-code-${index + 1}-${rowIndex + 1}-${hardNegative.canonical_key}`,
          expected: "no_match",
          receiptLine: {
            id: `imported_receipt_negative_global_code_${index + 1}_${rowIndex + 1}`,
            rawName: receiptSourceRow.source_item_name ?? candidate.canonical_name,
            itemCode: conflictingGlobalCode,
            lineTotal: receiptSourceRow.item_price ?? null,
            manufacturerName: receiptSourceRow.manufacturer_name ?? null,
          },
          candidates: candidate.source_rows.map((row) =>
            toRuntimeCandidateCatalogRow(candidate, row),
          ),
        });
      }
    }
  }

  return cases;
}

function buildPositiveImportedCase({
  candidate,
  candidates,
  caseKind,
  candidateIndex,
  rowIndex,
  receiptSourceRow,
  itemCode,
}: {
  candidate: ImportedCatalogAcceptedCandidate;
  candidates: RuntimeCandidateCatalogRow[];
  caseKind: "no-code" | "private-code";
  candidateIndex: number;
  rowIndex: number;
  receiptSourceRow: ImportedCatalogSourceRow;
  itemCode: string | null;
}): RuntimeCandidateGuardrailCase {
  return {
    caseId: `imported-positive-${caseKind}-${candidateIndex + 1}-${rowIndex + 1}-${candidate.canonical_key}`,
    expected: "match",
    expectedCanonicalProductId: candidate.canonical_key,
    receiptLine: {
      id: `imported_receipt_positive_${caseKind}_${candidateIndex + 1}_${rowIndex + 1}`,
      rawName: receiptSourceRow.source_item_name ?? candidate.canonical_name,
      itemCode,
      lineTotal: receiptSourceRow.item_price ?? null,
      manufacturerName: receiptSourceRow.manufacturer_name ?? null,
    },
    candidates,
  };
}

function firstConflictingGlobalSourceCode(
  sourceRows: ImportedCatalogSourceRow[],
  sourceCodeToAvoid: string | null,
): string | null {
  const normalizedAvoid = classifySourceCode(sourceCodeToAvoid).normalizedCode;

  for (const row of sourceRows) {
    const classified = classifySourceCode(row.source_item_code);
    if (!classified.isGlobalBarcode || !classified.normalizedCode) continue;
    if (classified.normalizedCode === normalizedAvoid) continue;
    return classified.normalizedCode;
  }

  return null;
}

function buildNegativeCandidateRows(
  hardNegative: ImportedCatalogAcceptedCandidate,
  receiptSourceRow: ImportedCatalogSourceRow,
): RuntimeCandidateCatalogRow[] {
  const receiptName = normalizeCatalogRowName(receiptSourceRow);
  if (
    receiptName &&
    hardNegative.source_rows.some((row) =>
      hasEquivalentCatalogRowName(row, receiptName),
    )
  ) {
    return [];
  }

  return hardNegative.source_rows.map((row) =>
    toRuntimeCandidateCatalogRow(hardNegative, row),
  );
}

function normalizeCatalogRowName(row: ImportedCatalogSourceRow): string {
  return normalizeProductName(
    row.normalized_source_item_name ?? row.source_item_name ?? "",
  );
}

function hasEquivalentCatalogRowName(
  row: ImportedCatalogSourceRow,
  normalizedReceiptName: string,
): boolean {
  const normalizedRowName = normalizeCatalogRowName(row);
  return (
    normalizedRowName === normalizedReceiptName ||
    tokenBagSignature(normalizedRowName) === tokenBagSignature(normalizedReceiptName)
  );
}

function tokenBagSignature(normalizedName: string): string {
  return normalizedName.split(/\s+/u).filter(Boolean).sort().join(" ");
}

function namedSourceRows(candidate: ImportedCatalogAcceptedCandidate) {
  return candidate.source_rows.filter((row) => Boolean(row.source_item_name));
}

function findHardNegative(
  candidates: ImportedCatalogAcceptedCandidate[],
  candidate: ImportedCatalogAcceptedCandidate,
  startIndex: number,
) {
  return candidates
    .slice(startIndex + 1)
    .concat(candidates.slice(0, startIndex))
    .find(
      (other) =>
        other.canonical_key !== candidate.canonical_key &&
        other.source_rows.some((row) => Boolean(row.source_item_name)),
    );
}

function toRuntimeCandidateCatalogRow(
  candidate: ImportedCatalogAcceptedCandidate,
  row: ImportedCatalogSourceRow,
): RuntimeCandidateCatalogRow {
  return {
    canonicalProductId: candidate.canonical_key,
    canonicalName: candidate.canonical_name,
    sourceProductId:
      row.source_row_ref ??
      `${candidate.canonical_key}:${row.source_item_code ?? row.source_item_name ?? "row"}`,
    sourceItemCode: row.source_item_code ?? null,
    sourceItemName: row.source_item_name ?? candidate.canonical_name,
    normalizedSourceName: row.normalized_source_item_name ?? row.source_item_name ?? null,
    barcodeKind: row.barcode_kind ?? null,
    brand: null,
    manufacturerName: row.manufacturer_name ?? null,
    quantityValue: row.quantity_value ?? null,
    quantityUnit: row.quantity_unit ?? null,
    unitOfMeasure: row.unit_of_measure ?? null,
    packCount: null,
  };
}

function resolveStatus(
  cases: RuntimeCandidateGuardrailCase[],
  guardrail: RuntimeCandidateGuardrailReport,
): RuntimeCandidateEvaluatorReport["status"] {
  if (cases.length === 0) return "blocked_no_imported_catalog_cases";
  if (
    guardrail.counts.falsePositives > 0 ||
    guardrail.counts.wrongCanonicalMatches > 0
  ) {
    return "runtime_candidate_guardrail_failed";
  }
  return "runtime_candidate_guardrail_passed";
}

function buildBlockers(
  cases: RuntimeCandidateGuardrailCase[],
  guardrail: RuntimeCandidateGuardrailReport,
): string[] {
  const blockers: string[] = [];
  if (cases.length === 0) blockers.push("runtime_candidate_evaluator_cases_missing");
  if (guardrail.counts.falsePositives > 0) {
    blockers.push("runtime_candidate_false_positives_present");
  }
  if (guardrail.counts.wrongCanonicalMatches > 0) {
    blockers.push("runtime_candidate_wrong_canonical_matches_present");
  }
  if (guardrail.counts.truePositiveMatches === 0) {
    blockers.push("runtime_candidate_true_positive_cases_missing");
  }
  blockers.push(
    "runtime_candidate_matches_not_persisted_as_aliases",
    "broad_arbitrary_receipt_support_not_claimed",
  );
  return blockers;
}
