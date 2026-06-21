import {
  buildCanonicalIdentityDiagnosticReport,
  type CanonicalIdentityCatalogRow,
  type CanonicalIdentityDiagnosticReport,
  type CanonicalIdentityIndex,
  type CanonicalIdentityMatchResult,
  type CanonicalIdentityReceiptLine,
  type CanonicalIdentityStatus,
} from "./canonical-identity-index";

export interface OfficialCatalogStagingRow {
  chain_code: string | null;
  chain_key: string | null;
  item_code: string | null;
  item_name: string | null;
  manufacturer_name?: string | null;
  quantity_value?: number | string | null;
  quantity_unit?: string | null;
  source_file?: string | null;
  source_row_ref?: string | null;
  store_code?: string | null;
}

export interface IdentityOnlySourceExpansionExperimentReport {
  artifact: "identity_only_source_expansion_experiment";
  artifactVersion: "0.1";
  status: "diagnostic_only_no_runtime_promotion";
  sourceArtifactRef: string;
  stagingArtifactRef: string;
  blockers: string[];
  capabilityFlags: {
    mayWriteDb: false;
    mayActivateAliases: false;
    mayEnableBroadFuzzyMatching: false;
    mayPromoteCustomerFacingMatches: false;
    mayExpandComparisonPriceScope: false;
    mayPromoteProductionVlm: false;
  };
  inputs: {
    baselineCatalogRows: number;
    expandedCatalogRows: number;
    identityOnlyRowsAdded: number;
    receiptRows: number;
  };
  baseline: CanonicalIdentityDiagnosticReport["summary"];
  expanded: CanonicalIdentityDiagnosticReport["summary"];
  delta: {
    rowsTested: number;
    candidateFoundDelta: number;
    activeRuntimeDelta: number;
    needsReviewDelta: number;
    blockedDelta: number;
    noCandidateDelta: number;
    improvedRowsCount: number;
    worsenedRowsCount: number;
    newlyAmbiguousRowsCount: number;
    blockerCounts: Record<string, number>;
  };
  identityResolutionBuckets: {
    officialIdentityRowResolved: number;
    appCanonicalProductResolved: number;
    priceComparable: 0;
    syntheticIdentityOnlyActiveRows: number;
  };
  rows: {
    improved: IdentityOnlyDeltaRow[];
    worsened: IdentityOnlyDeltaRow[];
    newlyAmbiguous: IdentityOnlyDeltaRow[];
  };
  decision: {
    status:
      | "experiment_succeeded_safe_lift"
      | "experiment_did_not_meet_safe_lift";
    shouldProductionizeIdentityOnlyLayer: boolean;
    readinessDecision:
      | "not_ready_blocked_by_identity_alias"
      | "not_ready_blocked_by_source_coverage";
    rationale: string[];
  };
}

export interface IdentityOnlyDeltaRow {
  lineId: string;
  rawName: string;
  itemCode: string | null;
  baselineStatus: CanonicalIdentityStatus;
  expandedStatus: CanonicalIdentityStatus;
  selectedSourceProductId: string | null;
  selectedCanonicalProductId: string | null;
  syntheticIdentityOnly: boolean;
}

export function mapStagingRowsToIdentityOnlyCatalogRows(
  rows: OfficialCatalogStagingRow[],
): CanonicalIdentityCatalogRow[] {
  const mappedRows = rows
    .map((row, index): CanonicalIdentityCatalogRow | null => {
      const itemName = stringOrNull(row.item_name);
      if (!itemName) return null;

      const sourceRowRef =
        stringOrNull(row.source_row_ref) ??
        `${stringOrNull(row.source_file) ?? "official_identity_source"}#row=${index + 1}`;
      const sourceItemCode = stringOrNull(row.item_code);
      const identityKey = sourceItemCode ?? normalizeIdentityKey(itemName);

      return {
        sourceProductId: `identity_only:${sourceRowRef}`,
        sourceItemCode,
        sourceItemName: itemName,
        barcodeKind: null,
        canonicalProductId: `identity_only:${identityKey}`,
        canonicalName: itemName,
        brand: null,
        manufacturerName: stringOrNull(row.manufacturer_name),
        quantityValue: numberOrNull(row.quantity_value),
        quantityUnit: stringOrNull(row.quantity_unit),
        packCount: null,
      };
    })
    .filter(Boolean) as CanonicalIdentityCatalogRow[];

  return dedupeIdentityOnlyRows(mappedRows);
}

export function buildIdentityOnlySourceExpansionExperimentReport({
  sourceArtifactRef,
  stagingArtifactRef,
  baselineCatalogRows,
  expandedCatalogRows,
  baselineIndex,
  expandedIndex,
  receiptLines,
}: {
  sourceArtifactRef: string;
  stagingArtifactRef: string;
  baselineCatalogRows: CanonicalIdentityCatalogRow[];
  expandedCatalogRows: CanonicalIdentityCatalogRow[];
  baselineIndex: CanonicalIdentityIndex;
  expandedIndex: CanonicalIdentityIndex;
  receiptLines: CanonicalIdentityReceiptLine[];
}): IdentityOnlySourceExpansionExperimentReport {
  const baselineReport = buildCanonicalIdentityDiagnosticReport({
    artifactRef: sourceArtifactRef,
    catalogRowCount: baselineCatalogRows.length,
    index: baselineIndex,
    receiptLines,
  });
  const expandedReport = buildCanonicalIdentityDiagnosticReport({
    artifactRef: `${sourceArtifactRef} + ${stagingArtifactRef}`,
    catalogRowCount: expandedCatalogRows.length,
    index: expandedIndex,
    receiptLines,
  });
  const baselineByLineId = mapRowsByLineId(baselineReport);
  const expandedRows = allRows(expandedReport);
  const improved = expandedRows
    .filter((row) => statusRank(row.status) > statusRank(requireBaseline(row, baselineByLineId).status))
    .map((row) => toDeltaRow(requireBaseline(row, baselineByLineId), row));
  const worsened = expandedRows
    .filter((row) => statusRank(row.status) < statusRank(requireBaseline(row, baselineByLineId).status))
    .map((row) => toDeltaRow(requireBaseline(row, baselineByLineId), row));
  const newlyAmbiguous = expandedRows
    .filter((row) => {
      const baseline = requireBaseline(row, baselineByLineId);
      return row.status === "blocked_ambiguous" && baseline.status !== "blocked_ambiguous";
    })
    .map((row) => toDeltaRow(requireBaseline(row, baselineByLineId), row));
  const syntheticIdentityOnlyActiveRows = expandedRows.filter(
    (row) => row.status === "active_runtime" && isSyntheticSelected(row),
  ).length;
  const safeLiftThreshold = Math.min(
    5,
    Math.ceil(
      Math.max(
        0,
        baselineReport.summary.blockedRows + baselineReport.summary.noCandidateRows,
      ) * 0.2,
    ),
  );
  const hasSafeLift =
    improved.length >= safeLiftThreshold &&
    worsened.length === 0 &&
    newlyAmbiguous.length === 0;

  return {
    artifact: "identity_only_source_expansion_experiment",
    artifactVersion: "0.1",
    status: "diagnostic_only_no_runtime_promotion",
    sourceArtifactRef,
    stagingArtifactRef,
    blockers: [
      "identity_only_source_expansion_diagnostic_only",
      "comparison_price_scope_unchanged",
      "customer_facing_promotion_blocked",
    ],
    capabilityFlags: {
      mayWriteDb: false,
      mayActivateAliases: false,
      mayEnableBroadFuzzyMatching: false,
      mayPromoteCustomerFacingMatches: false,
      mayExpandComparisonPriceScope: false,
      mayPromoteProductionVlm: false,
    },
    inputs: {
      baselineCatalogRows: baselineCatalogRows.length,
      expandedCatalogRows: expandedCatalogRows.length,
      identityOnlyRowsAdded: expandedCatalogRows.filter((row) =>
        isSyntheticId(row.sourceProductId),
      ).length,
      receiptRows: receiptLines.length,
    },
    baseline: baselineReport.summary,
    expanded: expandedReport.summary,
    delta: {
      rowsTested: receiptLines.length,
      candidateFoundDelta:
        expandedReport.summary.candidateFoundRows -
        baselineReport.summary.candidateFoundRows,
      activeRuntimeDelta:
        expandedReport.summary.activeRuntimeRows -
        baselineReport.summary.activeRuntimeRows,
      needsReviewDelta:
        expandedReport.summary.needsReviewRows - baselineReport.summary.needsReviewRows,
      blockedDelta:
        expandedReport.summary.blockedRows - baselineReport.summary.blockedRows,
      noCandidateDelta:
        expandedReport.summary.noCandidateRows - baselineReport.summary.noCandidateRows,
      improvedRowsCount: improved.length,
      worsenedRowsCount: worsened.length,
      newlyAmbiguousRowsCount: newlyAmbiguous.length,
      blockerCounts: expandedReport.summary.blockerCounts,
    },
    identityResolutionBuckets: {
      officialIdentityRowResolved: expandedReport.summary.candidateFoundRows,
      appCanonicalProductResolved: expandedRows.filter(
        (row) => row.status === "active_runtime" && !isSyntheticSelected(row),
      ).length,
      priceComparable: 0,
      syntheticIdentityOnlyActiveRows,
    },
    rows: {
      improved,
      worsened,
      newlyAmbiguous,
    },
    decision: {
      status: hasSafeLift
        ? "experiment_succeeded_safe_lift"
        : "experiment_did_not_meet_safe_lift",
      shouldProductionizeIdentityOnlyLayer: hasSafeLift,
      readinessDecision: hasSafeLift
        ? "not_ready_blocked_by_source_coverage"
        : "not_ready_blocked_by_identity_alias",
      rationale: hasSafeLift
        ? [
            "Expanded official identity evidence produced safe diagnostic lift.",
            "Productionizing identity-only source expansion still requires a separate no-write-to-write implementation slice.",
          ]
        : [
            "Expanded official identity evidence did not meet the safe-lift threshold.",
            "Do not productionize source expansion from this experiment alone.",
          ],
    },
  };
}

function dedupeIdentityOnlyRows(
  rows: CanonicalIdentityCatalogRow[],
): CanonicalIdentityCatalogRow[] {
  const seen = new Set<string>();
  return rows.filter((row) => {
    const key = `${row.sourceItemCode ?? ""}:${row.sourceItemName}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function allRows(
  report: CanonicalIdentityDiagnosticReport,
): CanonicalIdentityMatchResult[] {
  return [
    ...report.rows.activeRuntime,
    ...report.rows.needsReview,
    ...report.rows.blockedAmbiguous,
    ...report.rows.noCandidate,
  ];
}

function mapRowsByLineId(
  report: CanonicalIdentityDiagnosticReport,
): Map<string, CanonicalIdentityMatchResult> {
  return new Map(allRows(report).map((row) => [row.lineId, row]));
}

function requireBaseline(
  row: CanonicalIdentityMatchResult,
  baselineRows: Map<string, CanonicalIdentityMatchResult>,
): CanonicalIdentityMatchResult {
  const baseline = baselineRows.get(row.lineId);
  if (!baseline) throw new Error(`Missing baseline row for ${row.lineId}.`);
  return baseline;
}

function toDeltaRow(
  baseline: CanonicalIdentityMatchResult,
  expanded: CanonicalIdentityMatchResult,
): IdentityOnlyDeltaRow {
  return {
    lineId: expanded.lineId,
    rawName: expanded.rawName,
    itemCode: expanded.itemCode,
    baselineStatus: baseline.status,
    expandedStatus: expanded.status,
    selectedSourceProductId: expanded.selected?.sourceProductId ?? null,
    selectedCanonicalProductId: expanded.selected?.canonicalProductId ?? null,
    syntheticIdentityOnly: isSyntheticSelected(expanded),
  };
}

function statusRank(status: CanonicalIdentityStatus): number {
  if (status === "active_runtime") return 3;
  if (status === "needs_review") return 2;
  if (status === "blocked_ambiguous") return 1;
  return 0;
}

function isSyntheticSelected(row: CanonicalIdentityMatchResult): boolean {
  return (
    isSyntheticId(row.selected?.sourceProductId) ||
    isSyntheticId(row.selected?.canonicalProductId)
  );
}

function isSyntheticId(value: string | null | undefined): boolean {
  return value?.startsWith("identity_only:") ?? false;
}

function normalizeIdentityKey(value: string): string {
  return value.trim().replace(/\s+/gu, "_");
}

function stringOrNull(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function numberOrNull(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}
