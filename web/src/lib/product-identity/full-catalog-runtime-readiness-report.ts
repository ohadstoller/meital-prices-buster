export interface FullCatalogRuntimeReadinessInputs {
  stagingReport: OfficialCatalogStagingReport;
  catalogVerifyReport: SelectedStoreCatalogVerifyReport;
  offlineFuzzyReport: OfflineFuzzyImportedCatalogReport;
}

export interface FullCatalogRuntimeReadinessReport {
  artifact: "full_catalog_runtime_readiness_report";
  artifactVersion: "1.1";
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

  return {
    artifact: "full_catalog_runtime_readiness_report",
    artifactVersion: "1.1",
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
    ],
  };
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
