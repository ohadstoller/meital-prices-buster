export interface FullCatalogRuntimeReadinessInputs {
  stagingReport: OfficialCatalogStagingReport;
  catalogVerifyReport: SelectedStoreCatalogVerifyReport;
  offlineFuzzyReport: OfflineFuzzyImportedCatalogReport;
  privateCodeExactSourceEvidenceReport?: PrivateCodeExactSourceEvidenceReport | null;
}

export interface FullCatalogRuntimeReadinessReport {
  artifact: "full_catalog_runtime_readiness_report";
  artifactVersion: "1.2";
  status:
    | "local_runtime_exact_code_eligible_runtime_candidates_blocked"
    | "blocked_catalog_exact_code_not_ready";
  counts: {
    importedCanonicalProducts: number;
    importedSourceProducts: number;
    importedStorePrices: number;
    searchableSourceCodeRows: number;
    stagedGlobalCodeRows: number;
    stagedRows: number;
  };
  freshness: {
    latestSnapshotDate: string | null;
    selectedSourceFiles: Array<{
      chainKey: string | null;
      externalStoreId: string | null;
      snapshotDate: string | null;
      sourceFile: string | null;
      stagingRowCount: number;
      warningCount: number;
    }>;
  };
  candidateScorer: {
    implementationStatus: "implemented_db_independent";
    offlineRowsWithReviewCandidates: number;
    offlineStrongReviewCandidateRows: number;
    offlineAmbiguousPairCount: number;
  };
  privateCodeExactSource: {
    status:
      | "not_provided"
      | "blocked_no_exact_chain_private_source_candidates"
      | "review_only_exact_chain_private_source_candidates_present";
    exactSameChainSourceRows: number;
    privateCodeRows: number;
    reviewOnlyExactChainPrivateSourceCandidates: number;
    rowsWithChainContext: number;
    rowsWithExactSameChainSourceCode: number;
    mayEnableExactPrivateSourceCodeRuntimeMatching: false;
  };
  promotionContract: {
    currentState: "blocked" | "local_runtime_exact_code_eligible";
    states: {
      localRuntimeExactCodeEligible: boolean;
      liveRuntimeExactCodeEligible: false;
      customerFacingCheaperEligible: false;
    };
  };
  capabilityFlags: {
    apiRuntimeCandidateMatchingEnabled: false;
    apiRuntimeCandidateMatchingWired: true;
    catalogSearchableByExactCode: boolean;
    mayUseForLocalRuntimeExactCodeLookup: boolean;
    mayUseForLiveRuntimeExactCodeLookup: false;
    mayUseForCustomerFacingCheaperEvidence: false;
    mayPersistRuntimeCandidateMatches: false;
    mayPromoteBroadLiveProof: false;
    runtimeCandidateScorerImplemented: true;
  };
  blockers: string[];
}

export interface OfficialCatalogStagingReport {
  artifactKind?: string;
  counts?: {
    code_kind_counts?: Record<string, number>;
    staging_rows?: number;
  };
  sourceFiles?: Array<{
    chain_key?: string | null;
    external_store_id?: string | null;
    snapshot_date?: string | null;
    source_file?: string | null;
    staging_row_count?: number | null;
    warning_count?: number | null;
  }>;
}

export interface SelectedStoreCatalogVerifyReport {
  artifactKind?: string;
  databaseCounts?: {
    canonical_products?: number;
    source_products?: number;
    store_prices?: number;
  };
}

export interface OfflineFuzzyImportedCatalogReport {
  artifact?: string;
  ambiguous_pair_count?: number;
  rows_with_review_candidates?: number;
  rows_with_strong_review_candidates?: number;
}

export interface PrivateCodeExactSourceEvidenceReport {
  artifact?: string;
  status?:
    | "blocked_no_exact_chain_private_source_candidates"
    | "review_only_exact_chain_private_source_candidates_present";
  counts?: {
    exact_same_chain_source_rows?: number;
    private_code_rows?: number;
    review_only_exact_chain_private_source_candidates?: number;
    rows_with_chain_context?: number;
    rows_with_exact_same_chain_source_code?: number;
  };
  capability_flags?: {
    mayEnableExactPrivateSourceCodeRuntimeMatching?: boolean;
  };
}

export function buildFullCatalogRuntimeReadinessReport(
  inputs: FullCatalogRuntimeReadinessInputs,
): FullCatalogRuntimeReadinessReport {
  const codeKindCounts = inputs.stagingReport.counts?.code_kind_counts ?? {};
  const stagedGlobalCodeRows =
    count(codeKindCounts.global_ean13) + count(codeKindCounts.global_upca);
  const sourceProducts = count(
    inputs.catalogVerifyReport.databaseCounts?.source_products,
  );
  const storePrices = count(inputs.catalogVerifyReport.databaseCounts?.store_prices);
  const catalogSearchableByExactCode = sourceProducts > 0;
  const localRuntimeExactCodeEligible = catalogSearchableByExactCode && storePrices > 0;
  const privateCodeExactSource = buildPrivateCodeExactSourceSummary(
    inputs.privateCodeExactSourceEvidenceReport,
  );

  return {
    artifact: "full_catalog_runtime_readiness_report",
    artifactVersion: "1.2",
    status: localRuntimeExactCodeEligible
      ? "local_runtime_exact_code_eligible_runtime_candidates_blocked"
      : "blocked_catalog_exact_code_not_ready",
    counts: {
      importedCanonicalProducts: count(
        inputs.catalogVerifyReport.databaseCounts?.canonical_products,
      ),
      importedSourceProducts: sourceProducts,
      importedStorePrices: storePrices,
      searchableSourceCodeRows: sourceProducts,
      stagedGlobalCodeRows,
      stagedRows: count(inputs.stagingReport.counts?.staging_rows),
    },
    freshness: {
      latestSnapshotDate: latestSnapshotDate(inputs.stagingReport.sourceFiles ?? []),
      selectedSourceFiles: (inputs.stagingReport.sourceFiles ?? []).map((sourceFile) => ({
        chainKey: sourceFile.chain_key ?? null,
        externalStoreId: sourceFile.external_store_id ?? null,
        snapshotDate: sourceFile.snapshot_date ?? null,
        sourceFile: sourceFile.source_file ?? null,
        stagingRowCount: count(sourceFile.staging_row_count),
        warningCount: count(sourceFile.warning_count),
      })),
    },
    candidateScorer: {
      implementationStatus: "implemented_db_independent",
      offlineRowsWithReviewCandidates: count(
        inputs.offlineFuzzyReport.rows_with_review_candidates,
      ),
      offlineStrongReviewCandidateRows: count(
        inputs.offlineFuzzyReport.rows_with_strong_review_candidates,
      ),
      offlineAmbiguousPairCount: count(inputs.offlineFuzzyReport.ambiguous_pair_count),
    },
    privateCodeExactSource,
    promotionContract: {
      currentState: localRuntimeExactCodeEligible
        ? "local_runtime_exact_code_eligible"
        : "blocked",
      states: {
        localRuntimeExactCodeEligible,
        liveRuntimeExactCodeEligible: false,
        customerFacingCheaperEligible: false,
      },
    },
    capabilityFlags: {
      apiRuntimeCandidateMatchingEnabled: false,
      apiRuntimeCandidateMatchingWired: true,
      catalogSearchableByExactCode,
      mayUseForLocalRuntimeExactCodeLookup: localRuntimeExactCodeEligible,
      mayUseForLiveRuntimeExactCodeLookup: false,
      mayUseForCustomerFacingCheaperEvidence: false,
      mayPersistRuntimeCandidateMatches: false,
      mayPromoteBroadLiveProof: false,
      runtimeCandidateScorerImplemented: true,
    },
    blockers: [
      "live_exact_code_deploy_smoke_pending",
      "runtime_candidate_matching_disabled_by_default",
      "runtime_candidate_guardrail_env_flag_required",
      "runtime_candidate_matches_not_persisted_as_aliases",
      "broad_arbitrary_receipt_support_not_claimed",
      ...privateCodeExactSourceBlockers(privateCodeExactSource),
    ],
  };
}

function buildPrivateCodeExactSourceSummary(
  report: PrivateCodeExactSourceEvidenceReport | null | undefined,
): FullCatalogRuntimeReadinessReport["privateCodeExactSource"] {
  if (!report) {
    return {
      status: "not_provided",
      exactSameChainSourceRows: 0,
      privateCodeRows: 0,
      reviewOnlyExactChainPrivateSourceCandidates: 0,
      rowsWithChainContext: 0,
      rowsWithExactSameChainSourceCode: 0,
      mayEnableExactPrivateSourceCodeRuntimeMatching: false,
    };
  }

  if (report.capability_flags?.mayEnableExactPrivateSourceCodeRuntimeMatching === true) {
    throw new Error(
      "Private-code exact source evidence must not enable runtime matching in readiness aggregation.",
    );
  }

  return {
    status: report.status ?? "blocked_no_exact_chain_private_source_candidates",
    exactSameChainSourceRows: count(report.counts?.exact_same_chain_source_rows),
    privateCodeRows: count(report.counts?.private_code_rows),
    reviewOnlyExactChainPrivateSourceCandidates: count(
      report.counts?.review_only_exact_chain_private_source_candidates,
    ),
    rowsWithChainContext: count(report.counts?.rows_with_chain_context),
    rowsWithExactSameChainSourceCode: count(
      report.counts?.rows_with_exact_same_chain_source_code,
    ),
    mayEnableExactPrivateSourceCodeRuntimeMatching: false,
  };
}

function privateCodeExactSourceBlockers(
  summary: FullCatalogRuntimeReadinessReport["privateCodeExactSource"],
): string[] {
  if (summary.status === "not_provided") {
    return ["private_code_exact_source_evidence_not_loaded"];
  }

  if (summary.reviewOnlyExactChainPrivateSourceCandidates > 0) {
    return ["private_code_exact_source_candidates_need_separate_runtime_gate"];
  }

  return ["private_code_exact_source_overlap_missing"];
}

function latestSnapshotDate(
  sourceFiles: NonNullable<OfficialCatalogStagingReport["sourceFiles"]>,
): string | null {
  const dates = sourceFiles
    .map((sourceFile) => sourceFile.snapshot_date)
    .filter((date): date is string => Boolean(date))
    .sort();
  return dates.at(-1) ?? null;
}

function count(value: number | null | undefined): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}
