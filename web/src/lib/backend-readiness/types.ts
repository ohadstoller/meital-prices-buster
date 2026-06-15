import type {
  BarcodeBlockerResolutionReport,
  GoldSetEvaluatorReadinessBucket,
  GoldSetEvaluatorReadinessReport,
  GoldSetReviewQueueId,
  GoldSetSourceReviewAllowedOutcome,
  GoldSetSourceReviewDisallowedOutcome,
  GoldSetSourceReviewEvidenceStatus,
  GoldSetSourceReviewPacket,
  GoldSetStaticCoverageReport,
  GoldSetCaseType,
  SeedImportDryRunReport,
  SourceResolutionBarcodeReplacementStatus,
  StaticSourceOfTruthReadinessReport,
  SeedImportDryRunTargetTable,
} from "../product-identity";
import type {
  ReceiptIntakeEvaluationReport,
  ReceiptIntakeInput,
} from "../receipt-intake";

export type StaticBackendMvpReadinessStatus =
  | "blocked_static_backend_mvp_readiness"
  | "invalid_static_backend_mvp_readiness";

export type ReceiptInputContractReadinessStatus =
  | "blocked_receipt_input_contract_readiness"
  | "invalid_receipt_input_contract_readiness";

export type ReceiptInputGapHandoffStatus =
  | "blocked_receipt_input_gap_handoff"
  | "invalid_receipt_input_gap_handoff";

export type ReceiptInputAcceptanceScaffoldStatus =
  | "blocked_receipt_input_acceptance_scaffold"
  | "invalid_receipt_input_acceptance_scaffold";

export type ReceiptDemoInputAcceptanceDecisionStatus =
  | "blocked_receipt_demo_input_acceptance_decision"
  | "invalid_receipt_demo_input_acceptance_decision";

export type ImportReadinessPreflightStatus =
  | "blocked_valid_import_readiness_preflight"
  | "invalid_import_readiness_preflight";

export type ImportPolicyApprovalArtifactStatus =
  | "blocked_import_policy_approval_artifact"
  | "invalid_import_policy_approval_artifact";

export type GoldSetEvaluatorReadyGateContractStatus =
  | "blocked_gold_set_evaluator_ready_gate_contract"
  | "invalid_gold_set_evaluator_ready_gate_contract";

export type GoldSetReviewDecisionContractStatus =
  | "blocked_gold_set_review_decision_contract"
  | "invalid_gold_set_review_decision_contract";

export type GoldSetDecisionIntakeArtifactStatus =
  | "blocked_gold_set_decision_intake_artifact"
  | "invalid_gold_set_decision_intake_artifact";

export type ReviewDecisionInputContractStatus =
  | "blocked_review_decision_input_contract"
  | "invalid_review_decision_input_contract";

export type ReviewDecisionInputArtifactStatus =
  | "blocked_review_decision_input_artifact"
  | "invalid_review_decision_input_artifact";

export type HumanGoldSetReviewIntakeStatus =
  | "blocked_human_gold_set_review_intake"
  | "invalid_human_gold_set_review_intake";

export type SourceReviewDecisionInputPrepStatus =
  | "blocked_source_review_decision_input_prep"
  | "invalid_source_review_decision_input_prep";

export type SourceReviewDecisionRecordingStatus =
  | "blocked_source_review_decisions_recorded"
  | "invalid_source_review_decisions_recorded";

export type FalsePositiveEvaluatorTargetContractStatus =
  | "blocked_false_positive_evaluator_target_contract"
  | "invalid_false_positive_evaluator_target_contract";

export type BarcodeScopeFinalizationHandoffStatus =
  | "blocked_barcode_scope_finalization_handoff"
  | "invalid_barcode_scope_finalization_handoff";

export type BarcodeScopeSuccessorDecisionStatus =
  | "blocked_barcode_scope_successor_decision"
  | "invalid_barcode_scope_successor_decision";

export type BarcodeBlockerMvpScopeDecisionStatus =
  | "blocked_barcode_blocker_mvp_scope_decision"
  | "invalid_barcode_blocker_mvp_scope_decision";

export type GoldSetEvaluatorReadyGateStatus = "blocked" | "invalid";

export type GoldSetEvaluatorReadyGateId =
  | "human_gold_label_review_recorded"
  | "source_review_decisions_recorded"
  | "static_source_evidence_complete_or_scoped"
  | "receipt_inputs_accepted_for_matching_demo"
  | "barcode_placeholders_resolved_or_scoped"
  | "import_readiness_policy_approved"
  | "false_positive_evaluator_target_defined";

export interface ReceiptLineFixtureArtifactsPaths {
  receiptLineFixturesPath?: string;
}

export interface ImportReadinessPreflightArtifactPaths {
  fixturePath?: string;
  mappingContractPath?: string;
}

export type ImportPolicyApprovalArtifactPaths =
  ImportReadinessPreflightArtifactPaths;

export interface ReceiptInputContractArtifactPaths
  extends ReceiptLineFixtureArtifactsPaths {
  manifestPath?: string;
  surrogatesPath?: string;
  sourceResolutionEvidencePath?: string;
  sourceResolutionSchemaPath?: string;
}

export type ReceiptInputGapHandoffArtifactPaths = ReceiptInputContractArtifactPaths;

export interface ReceiptInputAcceptanceScaffoldArtifactPaths
  extends ReceiptInputContractArtifactPaths {
  acceptanceScaffoldPath?: string;
}

export type ReceiptDemoInputAcceptanceDecisionArtifactPaths =
  ReceiptInputAcceptanceScaffoldArtifactPaths;

export interface StaticBackendMvpReadinessArtifactPaths
  extends ReceiptLineFixtureArtifactsPaths {
  fixturePath?: string;
  mappingContractPath?: string;
  goldSetPath?: string;
  humanReviewPath?: string;
  sourceResolutionEvidencePath?: string;
}

export interface GoldSetEvaluatorReadyGateContractArtifactPaths
  extends ReceiptInputContractArtifactPaths {
  fixturePath?: string;
  mappingContractPath?: string;
  goldSetPath?: string;
}

export type GoldSetReviewDecisionContractArtifactPaths =
  GoldSetEvaluatorReadyGateContractArtifactPaths;

export type GoldSetDecisionIntakeArtifactPaths =
  GoldSetReviewDecisionContractArtifactPaths;

export type ReviewDecisionInputContractArtifactPaths =
  GoldSetDecisionIntakeArtifactPaths;

export interface ReviewDecisionInputArtifactPaths
  extends ReviewDecisionInputContractArtifactPaths {
  reviewDecisionInputsPath?: string;
}

export interface HumanGoldSetReviewIntakeArtifactPaths {
  goldSetPath?: string;
  humanReviewPath?: string;
}

export interface SourceReviewDecisionInputPrepArtifactPaths
  extends GoldSetReviewDecisionContractArtifactPaths,
    HumanGoldSetReviewIntakeArtifactPaths {}

export type SourceReviewDecisionRecordingArtifactPaths =
  SourceReviewDecisionInputPrepArtifactPaths;

export type FalsePositiveEvaluatorTargetContractArtifactPaths =
  GoldSetReviewDecisionContractArtifactPaths;

export interface BarcodeScopeFinalizationHandoffArtifactPaths {
  sourceResolutionEvidencePath?: string;
  goldSetPath?: string;
  fixturePath?: string;
  mappingContractPath?: string;
}

export type BarcodeScopeSuccessorDecisionArtifactPaths =
  BarcodeScopeFinalizationHandoffArtifactPaths;

export interface ReceiptLineFixtureLoadSuccess {
  status: "loaded";
  artifact: ReceiptLineFixtureArtifactSummary;
  artifactValidation: ReceiptLineFixtureArtifactValidation;
  blockedNextSteps: string[];
  intakeReceipts: ReceiptIntakeInput[];
  validationFailures: [];
}

export interface ReceiptLineFixtureLoadFailure {
  status: "invalid";
  artifact: ReceiptLineFixtureArtifactSummary;
  artifactValidation: ReceiptLineFixtureArtifactValidation;
  blockedNextSteps: string[];
  intakeReceipts: [];
  validationFailures: string[];
}

export type ReceiptLineFixtureLoadResult =
  | ReceiptLineFixtureLoadSuccess
  | ReceiptLineFixtureLoadFailure;

export interface ReceiptLineFixtureArtifactSummary {
  artifactVersion: "1.0" | string;
  status: "test_only_not_evidence" | string;
  fixtureKind: "derived_test_fixture_only" | string;
  sourceResolutionReceiptInputsRemainMissing: boolean;
}

export interface ReceiptLineFixtureArtifactValidation {
  fixtureReceiptCount: number;
  lineFixtureReceiptCount: number;
  totalOnlyFixtureReceiptCount: number;
  totalLineCount: number;
  summaryMatchesRows: boolean;
  receiptLineCountsMatchRows: boolean;
  nonEvidenceGatesValid: boolean;
}

export interface SourceOfTruthComponentSummary {
  status: StaticSourceOfTruthReadinessReport["status"];
  counts: StaticSourceOfTruthReadinessReport["counts"];
  fixtureReadiness: StaticSourceOfTruthReadinessReport["fixtureReadiness"];
  mappingReadiness: StaticSourceOfTruthReadinessReport["mappingReadiness"];
  promotionGates: StaticSourceOfTruthReadinessReport["promotionGates"];
  blockedReasons: string[];
  integrityFailures: string[];
  maySeedDb: false;
  mayRunImportScript: false;
  mayActivateAliases: false;
  mayMatchRuntime: false;
  mayEvaluate: false;
  mayPromoteLiveProof: false;
}

export interface GoldSetStaticCoverageComponentSummary {
  status: GoldSetStaticCoverageReport["status"];
  totals: GoldSetStaticCoverageReport["totals"];
  coverageBlockers: string[];
  promotionGates: GoldSetStaticCoverageReport["promotionGates"];
  mayEvaluateRuntime: false;
  mayActivateAliases: false;
  mayPromoteLiveProof: false;
  mayAutoAccept: false;
}

export interface ReceiptLineFixturesComponentSummary {
  artifact: ReceiptLineFixtureArtifactSummary;
  totals: ReceiptIntakeEvaluationReport["totals"];
  artifactValidation: ReceiptLineFixtureArtifactValidation;
  blockedNextSteps: string[];
  status: ReceiptIntakeEvaluationReport["status"] | "invalid_receipt_line_fixture_artifact";
  mayUseForMatching: false;
  mayUseForOcrBenchmark: false;
  mayUseForEvaluator: false;
  mayUseForLiveProof: false;
  mayUpdateSourceResolution: false;
}

export interface SeedImportDryRunComponentSummary {
  artifactKind: SeedImportDryRunReport["artifactKind"];
  artifactVersion: SeedImportDryRunReport["artifactVersion"];
  artifactRole: SeedImportDryRunReport["artifactRole"];
  status: SeedImportDryRunReport["status"];
  executable: false;
  mayConnectToDatabase: false;
  maySeedDb: false;
  mayRunImportScript: false;
  mayActivateAliases: false;
  mayWriteStorePrices: false;
  mayMatchRuntime: false;
  mayEvaluate: false;
  mayPromoteLiveProof: false;
  sourceCounts: SeedImportDryRunReport["sourceCounts"];
  targetCounts: SeedImportDryRunReport["targetCounts"];
  readiness: SeedImportDryRunReport["readiness"];
  blockedTargets: SeedImportDryRunReport["blockedTargets"];
  blockedReasons: string[];
  integrityFailures: string[];
  exitPolicy: SeedImportDryRunReport["exitPolicy"];
}

export interface ImportReadinessPreflightReport {
  artifactKind: "db_independent_import_readiness_preflight";
  artifactVersion: "1.0";
  status: ImportReadinessPreflightStatus;
  consumedArtifact: {
    artifactKind: "db_independent_seed_import_dry_run";
    artifactVersion: "1.0";
    artifactRole: "policy_resolution_artifact_not_seed_payload";
    expectedCurrentState: "blocked_valid_seed_import_dry_run";
    executable: false;
  };
  aggregateReadiness: {
    mayConnectToDatabase: false;
    maySeedDb: false;
    mayRunImportScript: false;
    mayReadSeedPayload: false;
    mayUseDryRunAsSeedPayload: false;
    mayActivateAliases: false;
    mayWriteStorePrices: false;
    mayMatchRuntime: false;
    mayEvaluateRuntime: false;
    mayRunOcr: false;
    mayPromoteLiveProof: false;
  };
  prerequisiteGates: {
    testDatabaseUrlApproved: false;
    reviewStatusPolicyApproved: false;
    importSnapshotDatePolicyApproved: false;
    aliasActivationPolicyApproved: false;
    sourceResolutionPrerequisitesAccepted: false;
    storePriceImportAvailable: false;
  };
  sourceCounts: SeedImportDryRunReport["sourceCounts"];
  targetCounts: SeedImportDryRunReport["targetCounts"];
  dryRunReadiness: SeedImportDryRunReport["readiness"];
  blockedTargets: SeedImportDryRunReport["blockedTargets"];
  blockers: string[];
  invalidReasons: string[];
  exitPolicy: {
    expectedCurrentState: "blocked_valid_import_readiness_preflight";
    exitCode: 0 | 1;
    failureReasons: string[];
  };
}

export type ImportPolicyApprovalTargetTableState =
  | "strict_lane_candidate_blocked"
  | "blocked_current_mvp";

export interface ImportPolicyApprovalTargetTablePolicy {
  targetTable: SeedImportDryRunTargetTable;
  projectedRows: number;
  policyState: ImportPolicyApprovalTargetTableState;
  futureWritePolicy:
    | "candidate_after_strict_db_verification"
    | "blocked_until_store_price_import_available";
  aliasActivationAllowed: false;
  runtimeUseAllowed: false;
  blockers: string[];
}

export interface ImportPolicyApprovalArtifactReport {
  artifactKind: "db_independent_import_policy_approval_artifact";
  artifactVersion: "1.0";
  status: ImportPolicyApprovalArtifactStatus;
  sourceReports: {
    importReadinessPreflightStatus: ImportReadinessPreflightReport["status"];
    importReadinessPreflightExpectedState: ImportReadinessPreflightReport["exitPolicy"]["expectedCurrentState"];
    importReadinessPreflightExitCode: 0 | 1;
    importReadinessPreflightFailureReasonCount: number;
    dryRunArtifactRole: ImportReadinessPreflightReport["consumedArtifact"]["artifactRole"];
  };
  policyDecision: {
    importPolicyShapeRecorded: boolean;
    strictDbPlanningHandoffAllowed: boolean;
    approvedOnlyForStrictPlanning: true;
    dryRunArtifactRoleAccepted: "policy_resolution_artifact_not_seed_payload";
    dryRunCanBecomeSeedPayload: false;
    executableImportApproved: false;
    importScriptMayReadSeedPayload: false;
    allowedFutureTargetTables: SeedImportDryRunTargetTable[];
    blockedCurrentTargetTables: SeedImportDryRunTargetTable[];
    futureSeedCandidateRows: number;
    inactiveAliasRows: number;
    storePriceRows: 0;
    reviewStatusPolicy: "blocked_requires_explicit_strict_lane_policy";
    importSnapshotDatePolicy: "blocked_requires_explicit_strict_lane_policy";
    aliasActivationPolicy: "inactive_only_until_evaluator_promotion";
    sourceResolutionPrerequisitePolicy: "blocked_requires_strict_lane_reverification";
    databaseTargetPolicy: "blocked_requires_test_db_url_verification";
  };
  downstreamCapabilityFlags: {
    mayConnectToDatabase: false;
    maySeedDb: false;
    mayRunImportScript: false;
    mayReadSeedPayload: false;
    mayUseDryRunAsSeedPayload: false;
    mayActivateAliases: false;
    mayWriteStorePrices: false;
    mayMatchRuntime: false;
    mayEvaluateRuntime: false;
    mayRunOcr: false;
    mayUseApiOrFrontend: false;
    mayUseRailway: false;
    mayPromoteLiveProof: false;
  };
  sourceCounts: ImportReadinessPreflightReport["sourceCounts"];
  targetCounts: ImportReadinessPreflightReport["targetCounts"];
  targetTablePolicies: ImportPolicyApprovalTargetTablePolicy[];
  handoffToStrictLane: {
    nextTask: "real_db_verification_migrations";
    requiresTestDatabaseUrl: true;
    requiresRealDbVerification: true;
    requiresNonProductionTarget: true;
    requiresMigrationVerification: true;
    requiresImporterRejectDryRunAsSeedPayload: true;
    importExecutionAllowed: false;
  };
  blockers: string[];
  invalidReasons: string[];
  exitPolicy: {
    expectedCurrentState: "blocked_valid_import_policy_approval_artifact";
    exitCode: 0 | 1;
    failureReasons: string[];
  };
}

export interface OfficialReceiptInputsComponentSummary {
  artifactVersion: string;
  status: string;
  evidenceState: string;
  placeholderCount: number;
  missingInputCount: number;
  acceptedInputCount: number;
  matchingDemoEligibleCount: number;
  ocrBenchmarkEligibleCount: number;
  evaluatorReadyCount: number;
  liveProofReadyCount: number;
  sourceResolutionUpdateAllowed: boolean;
  sourceResolutionSchemaUpdateAllowed: boolean;
  receiptInputDataPresent: boolean;
  agentInventionAllowed: boolean;
  collectionBlockers: string[];
  blockedNextSteps: string[];
  validationFailures: string[];
}

export interface SurrogateQuarantineComponentSummary {
  artifactVersion: string;
  status: string;
  surrogateCount: number;
  lineLevelSurrogateCount: number;
  totalOnlySurrogateCount: number;
  evidenceEligibleCount: number;
  matchingDemoEligibleCount: number;
  ocrBenchmarkEligibleCount: number;
  evaluatorReadyCount: number;
  liveProofReadyCount: number;
  sourceResolutionUpdateAllowed: boolean;
  rawImageCommitted: boolean;
  rawImagePathPersisted: boolean;
  rawImageReferencesPersisted: boolean;
  pathOrFilenamePersisted: boolean;
  hashOrDimensionPersisted: boolean;
  sourceResolutionReceiptInputsRemainMissing: boolean;
  blockedNextSteps: string[];
  validationFailures: string[];
}

export interface ReceiptLineFixtureDiagnosticsComponentSummary {
  artifact: ReceiptLineFixtureArtifactSummary;
  totals: ReceiptIntakeEvaluationReport["totals"];
  artifactValidation: ReceiptLineFixtureArtifactValidation;
  blockedNextSteps: string[];
  status: ReceiptIntakeEvaluationReport["status"] | "invalid_receipt_line_fixture_artifact";
  validationFailures: string[];
  mayUseForMatching: false;
  mayUseForOcrBenchmark: false;
  mayUseForEvaluator: false;
  mayUseForLiveProof: false;
  mayUpdateSourceResolution: false;
}

export interface SourceResolutionReceiptStateComponentSummary {
  artifactVersion: string;
  scopeStatus: string;
  receiptInputCount: number;
  missingReceiptInputCount: number;
  acceptedReceiptInputCount: number;
  ocrBenchmarkEligibleCount: number;
  receiptLineRefCount: number;
  schemaHasReceiptInputDefinition: boolean;
  schemaRequiredFields: string[];
  schemaInputKindConst: unknown;
  schemaImageStatusConst: unknown;
  schemaOcrBenchmarkEligibleConst: unknown;
  schemaReceiptLineRefsMaxItems: unknown;
  validationFailures: string[];
}

export interface ReceiptInputContractReadinessReport {
  status: ReceiptInputContractReadinessStatus;
  components: {
    officialReceiptInputs: OfficialReceiptInputsComponentSummary;
    surrogateQuarantine: SurrogateQuarantineComponentSummary;
    receiptLineFixtures: ReceiptLineFixtureDiagnosticsComponentSummary;
    sourceResolutionReceiptState: SourceResolutionReceiptStateComponentSummary;
  };
  aggregateReadiness: {
    mayAcceptReceipts: false;
    mayUpdateSourceResolution: false;
    mayRunOcr: false;
    mayUseForRuntimeMatching: false;
    mayUseForEvaluator: false;
    mayPromoteLiveProof: false;
  };
  aggregateCounts: {
    officialReceiptPlaceholders: number;
    missingOfficialReceiptInputs: number;
    surrogateReceipts: number;
    surrogateLineLevelReceipts: number;
    surrogateTotalOnlyReceipts: number;
    lineFixtureReceipts: number;
    lineFixtureLineReceipts: number;
    lineFixtureTotalOnlyReceipts: number;
    lineFixtureLines: number;
    sourceResolutionReceiptInputs: number;
    sourceResolutionMissingReceiptInputs: number;
  };
  blockers: string[];
  invalidReasons: string[];
  exitPolicy: {
    expectedCurrentState: "blocked_valid_receipt_input_contract_readiness";
    exitCode: 0 | 1;
    failureReasons: string[];
  };
}

export interface ReceiptInputGapHandoffRow {
  receiptRef: string;
  chainKey: string;
  storeRef: string;
  currentInputKind: "missing" | string;
  currentCollectionStatus: "not_collected" | string;
  acceptedFutureInputKinds: string[];
  requiredLinesMin: number;
  requiredLinesMax: number;
  canonicalOverlapMin: number;
  requiredNearMissPressure: string;
  redactionRequired: true;
  manualDemoMustBeUserProvided: true;
  agentMayGenerateManualDemoLines: false;
  ocrBenchmarkEligible: false;
  matchingDemoEligible: false;
  readyForEvaluator: false;
  readyForLiveProof: false;
  nextRequiredEvidence: string[];
  blockers: string[];
}

export interface ReceiptInputGapHandoffReport {
  artifactKind: "db_independent_receipt_input_gap_handoff";
  artifactVersion: "1.0";
  status: ReceiptInputGapHandoffStatus;
  sourceReports: {
    receiptInputContractStatus: ReceiptInputContractReadinessReport["status"];
    officialReceiptInputsStatus: OfficialReceiptInputsComponentSummary["status"];
    surrogateQuarantineStatus: SurrogateQuarantineComponentSummary["status"];
    receiptLineFixturesStatus: ReceiptLineFixtureDiagnosticsComponentSummary["status"];
    sourceResolutionReceiptInputCount: number;
    sourceResolutionMissingReceiptInputCount: number;
  };
  aggregateReadiness: {
    mayAcceptReceiptEvidence: false;
    mayUseLocalSurrogatesAsEvidence: false;
    mayGenerateManualDemoLines: false;
    mayUpdateSourceResolution: false;
    mayRunOcr: false;
    mayUseForRuntimeMatching: false;
    mayUseForEvaluator: false;
    mayPromoteLiveProof: false;
    mayUseApiOrFrontend: false;
    mayUseDatabase: false;
    mayUseRailway: false;
  };
  totals: {
    officialReceiptPlaceholders: number;
    missingOfficialReceiptInputs: number;
    acceptedOfficialReceiptInputs: number;
    shufersalReceiptGaps: number;
    ramiLevyReceiptGaps: number;
    localSurrogateReceipts: number;
    localSurrogatesAcceptedAsEvidence: number;
    lineFixtureReceipts: number;
    userProvidedManualDemoInputs: number;
    ocrBenchmarkEligibleInputs: number;
    evaluatorReadyInputs: number;
    liveProofReadyInputs: number;
  };
  receiptGaps: ReceiptInputGapHandoffRow[];
  surrogateBoundary: {
    surrogateReceipts: number;
    lineLevelSurrogates: number;
    totalOnlySurrogates: number;
    acceptedAsEvidence: 0;
    matchingDemoEligible: 0;
    ocrBenchmarkEligible: 0;
    sourceResolutionInputsRemainMissing: boolean;
    mayUseForOfficialReceiptInput: false;
  };
  sourceResolutionUpdateGate: {
    evidenceUpdateAllowed: false;
    schemaUpdateAllowed: false;
    schemaAcceptsOnlyMissingInputs: boolean;
    schemaAllowsReceiptLineRefs: boolean;
    currentReceiptInputsMissing: boolean;
  };
  blockers: string[];
  invalidReasons: string[];
  exitPolicy: {
    expectedCurrentState: "blocked_valid_receipt_input_gap_handoff";
    exitCode: 0 | 1;
    failureReasons: string[];
  };
}

export interface ReceiptInputAcceptanceFutureRealReceiptInput {
  state: "missing";
  redaction_review_passed: false;
  metadata_stripped: false;
  image_storage_allowed: false;
  raw_image_locator_present: false;
  product_area_readable: null;
  accepted_line_count: null;
}

export interface ReceiptInputAcceptanceFutureManualDemoInput {
  state: "missing";
  user_provided: false;
  agent_generated: false;
  line_items: [];
}

export interface ReceiptInputAcceptanceFutureOcrInput {
  state: "not_run";
  provider: null;
  line_items: [];
}

export interface ReceiptInputAcceptanceScaffoldGates {
  privacy_redaction_review_passed: false;
  metadata_stripping_review_passed: false;
  line_count_passed: false;
  canonical_overlap_passed: false;
  near_miss_pressure_passed: false;
  human_review_passed: false;
  source_resolution_update_allowed: false;
}

export interface ReceiptInputAcceptanceScaffoldReadiness {
  ready_for_receipt_evidence: false;
  ready_for_matching_demo: false;
  ready_for_ocr_benchmark: false;
  ready_for_evaluator: false;
  ready_for_runtime_matching: false;
  ready_for_api_frontend: false;
  ready_for_db_import: false;
  ready_for_railway: false;
  ready_for_live_proof: false;
}

export interface ReceiptInputAcceptanceScaffoldCandidateRow {
  receipt_ref: string;
  chain_key: string;
  store_ref: string;
  candidate_surrogate_id: string;
  candidate_chain_key: string;
  candidate_scope_status: "test_only_not_evidence_candidate" | string;
  acceptance_state: "blocked_not_accepted" | string;
  current_input_kind: "missing" | string;
  future_allowed_input_kinds: string[];
  required_lines_min: number;
  required_lines_max: number;
  canonical_overlap_min: number;
  required_near_miss_pressure: string;
  future_real_receipt_input: ReceiptInputAcceptanceFutureRealReceiptInput;
  future_manual_demo_input: ReceiptInputAcceptanceFutureManualDemoInput;
  future_ocr_input: ReceiptInputAcceptanceFutureOcrInput;
  gates: ReceiptInputAcceptanceScaffoldGates;
  readiness: ReceiptInputAcceptanceScaffoldReadiness;
  blocked_next_steps: string[];
}

export interface ReceiptInputAcceptanceScaffoldExcludedSurrogate {
  surrogate_id: string;
  chain_key: string;
  exclusion_reason: string;
  may_use_for_official_receipt_input: false;
}

export interface ReceiptInputAcceptanceLocalCorpusObservation {
  observation_date: string;
  observation_source: string;
  status: "local_only_not_evidence_observation";
  corpus_mode: "default_ignored_local_folder" | string;
  receipt_file_count: number;
  unique_image_count: number;
  duplicate_group_count: number;
  supported_header_count: number;
  unsupported_header_count: number;
  ocr_attempted: false;
  output_sanitized: true;
  hebrew_traineddata_available: boolean;
  accepted_as_receipt_evidence: false;
  accepted_as_matching_demo_input: false;
  accepted_as_ocr_benchmark: false;
  notes: string;
}

export interface ReceiptInputAcceptanceScaffoldArtifact {
  artifact_version: "1.0";
  artifact_kind: "db_independent_receipt_input_acceptance_scaffold";
  status: "blocked_acceptance_scaffold_no_receipts_accepted";
  receipt_collection_contract_ref: "docs/data/mvp-receipt-input-collection-contract.md";
  receipt_input_manifest_ref: "docs/data/mvp-receipt-input-intake-manifest.json";
  surrogate_artifact_ref: "docs/data/mvp-receipt-test-surrogates.json";
  source_resolution_evidence_ref: "docs/data/mvp-source-resolution-evidence.json";
  source_resolution_schema_ref: "docs/data/mvp-source-resolution-evidence.schema.json";
  source_resolution_evidence_update_allowed: false;
  source_resolution_schema_update_allowed: false;
  raw_image_locator_persisted: false;
  agent_invention_allowed: false;
  summary: {
    official_receipt_placeholders: number;
    candidate_rows: number;
    proof_chain_candidate_surrogates: number;
    excluded_local_surrogates: number;
    accepted_receipt_inputs: number;
    accepted_real_receipt_inputs: number;
    accepted_manual_demo_inputs: number;
    manual_demo_line_items: number;
    ocr_line_items: number;
  };
  aggregate_readiness: {
    may_accept_receipt_evidence: false;
    may_use_local_surrogates_as_evidence: false;
    may_generate_manual_demo_lines: false;
    may_run_ocr: false;
    may_use_for_runtime_matching: false;
    may_use_for_evaluator: false;
    may_promote_live_proof: false;
    may_use_api_or_frontend: false;
    may_use_database: false;
    may_use_railway: false;
  };
  local_corpus_observation: ReceiptInputAcceptanceLocalCorpusObservation;
  candidate_rows: ReceiptInputAcceptanceScaffoldCandidateRow[];
  excluded_local_surrogates: ReceiptInputAcceptanceScaffoldExcludedSurrogate[];
  blocked_next_steps: string[];
}

export interface ReceiptInputAcceptanceScaffoldReport {
  artifactKind: "db_independent_receipt_input_acceptance_scaffold_report";
  artifactVersion: "1.0";
  status: ReceiptInputAcceptanceScaffoldStatus;
  sourceReports: {
    receiptInputContractStatus: ReceiptInputContractReadinessReport["status"];
    receiptInputContractExitCode: 0 | 1;
    receiptInputGapHandoffStatus: ReceiptInputGapHandoffReport["status"];
    receiptInputGapHandoffExitCode: 0 | 1;
    surrogateArtifactStatus: string;
    sourceResolutionReceiptInputCount: number;
    sourceResolutionMissingReceiptInputCount: number;
  };
  aggregateReadiness: {
    mayAcceptReceiptEvidence: false;
    mayUseLocalSurrogatesAsEvidence: false;
    mayGenerateManualDemoLines: false;
    mayRunOcr: false;
    mayUseForRuntimeMatching: false;
    mayUseForEvaluator: false;
    mayPromoteLiveProof: false;
    mayUseApiOrFrontend: false;
    mayUseDatabase: false;
    mayUseRailway: false;
  };
  totals: {
    officialReceiptPlaceholders: number;
    candidateRows: number;
    proofChainCandidateSurrogates: number;
    excludedLocalSurrogates: number;
    acceptedReceiptInputs: number;
    acceptedRealReceiptInputs: number;
    acceptedManualDemoInputs: number;
    manualDemoLineItems: number;
    ocrLineItems: number;
    localSurrogateReceipts: number;
    localSurrogatesAcceptedAsEvidence: number;
    sourceResolutionReceiptInputs: number;
    sourceResolutionMissingReceiptInputs: number;
  };
  localCorpusObservation: ReceiptInputAcceptanceLocalCorpusObservation;
  candidateRows: ReceiptInputAcceptanceScaffoldCandidateRow[];
  excludedLocalSurrogates: ReceiptInputAcceptanceScaffoldExcludedSurrogate[];
  sourceResolutionUpdateGate: {
    evidenceUpdateAllowed: false;
    schemaUpdateAllowed: false;
    currentReceiptInputsMissing: boolean;
    schemaAcceptsOnlyMissingInputs: boolean;
  };
  surrogateBoundary: {
    localSurrogateReceipts: number;
    proofChainCandidateSurrogates: number;
    excludedLocalSurrogates: number;
    acceptedAsEvidence: 0;
    matchingDemoEligible: 0;
    ocrBenchmarkEligible: 0;
    mayUseForOfficialReceiptInput: false;
  };
  blockers: string[];
  invalidReasons: string[];
  exitPolicy: {
    expectedCurrentState: "blocked_valid_receipt_input_acceptance_scaffold";
    exitCode: 0 | 1;
    failureReasons: string[];
  };
}

export interface ReceiptDemoInputAcceptanceDecisionRow {
  receiptRef: string;
  chainKey: string;
  storeRef: string;
  candidateSurrogateId: string;
  acceptanceDecision: "blocked_missing_accepted_input";
  acceptedInputKind: null;
  localFixtureUse: "local_fixture_diagnostics_only";
  sourceResolutionUpdateAllowed: false;
  downstreamCapabilityFlags: {
    mayAcceptReceiptEvidence: false;
    mayUseForMatchingDemo: false;
    mayUseForOcrBenchmark: false;
    mayUseForEvaluator: false;
    mayUseForRuntimeMatching: false;
    mayPromoteLiveProof: false;
    mayUseApiOrFrontend: false;
    mayUseDatabase: false;
    mayUseRailway: false;
  };
  requiredNextAction:
    | "collect_real_redacted_receipt_or_user_manual_demo_lines"
    | "keep_missing_until_future_receipt_input";
  blockers: string[];
}

export interface ReceiptDemoInputAcceptanceFixtureDiagnostic {
  receiptId: string;
  status: ReceiptIntakeEvaluationReport["receipts"][number]["status"];
  lineCount: number;
  arithmeticMatchesPaidTotal: boolean;
  mayUseForMatching: false;
  mayUseForOcrBenchmark: false;
  mayUseForEvaluator: false;
  mayUseForLiveProof: false;
  mayUpdateSourceResolution: false;
  blockers: string[];
}

export interface ReceiptDemoInputAcceptanceDecisionReport {
  artifactKind: "db_independent_receipt_demo_input_acceptance_decision";
  artifactVersion: "1.0";
  status: ReceiptDemoInputAcceptanceDecisionStatus;
  sourceReports: {
    receiptInputAcceptanceScaffoldStatus: ReceiptInputAcceptanceScaffoldReport["status"];
    receiptInputAcceptanceScaffoldExpectedState: ReceiptInputAcceptanceScaffoldReport["exitPolicy"]["expectedCurrentState"];
    receiptInputAcceptanceScaffoldExitCode: 0 | 1;
    receiptInputAcceptanceScaffoldFailureReasonCount: number;
    receiptLineFixtureLoadStatus: ReceiptLineFixtureLoadResult["status"];
    receiptLineFixtureEvaluationStatus: ReceiptIntakeEvaluationReport["status"];
  };
  aggregateReadiness: {
    receiptDemoInputDecisionRecorded: boolean;
    localFixtureDiagnosticsAvailable: boolean;
    mayAcceptReceiptEvidence: false;
    mayUseLocalSurrogatesAsEvidence: false;
    mayUseManualDemoForMatching: false;
    mayRunOcr: false;
    mayUseForMatchingDemo: false;
    mayUseForOcrBenchmark: false;
    mayUseForEvaluator: false;
    mayUseForRuntimeMatching: false;
    mayPromoteLiveProof: false;
    mayUseApiOrFrontend: false;
    mayUseDatabase: false;
    mayUseRailway: false;
  };
  totals: {
    officialReceiptPlaceholders: number;
    scaffoldCandidateRows: number;
    acceptedOfficialReceiptInputs: number;
    acceptedRealReceiptInputs: number;
    acceptedManualDemoInputs: number;
    acceptedMatchingDemoInputs: number;
    acceptedOcrBenchmarkInputs: number;
    acceptedEvaluatorInputs: number;
    acceptedLiveProofInputs: number;
    sourceResolutionReceiptInputs: number;
    sourceResolutionMissingReceiptInputs: number;
    fixtureReceiptCount: number;
    fixtureLineReceiptCount: number;
    fixtureTotalOnlyReceiptCount: number;
    fixtureLineCount: number;
    fixtureArithmeticPassCount: number;
    fixtureArithmeticFailureCount: number;
    fixtureInvalidLineCount: number;
  };
  receiptRows: ReceiptDemoInputAcceptanceDecisionRow[];
  fixtureDiagnostics: ReceiptDemoInputAcceptanceFixtureDiagnostic[];
  blockers: string[];
  invalidReasons: string[];
  exitPolicy: {
    expectedCurrentState: "blocked_valid_receipt_demo_input_acceptance_decision";
    exitCode: 0 | 1;
    failureReasons: string[];
  };
}

export type SelectedProductEvidenceGapReportStatus =
  | "blocked_selected_product_evidence_gap_report"
  | "invalid_selected_product_evidence_gap_report";

export type SelectedProductEvidenceScopeDecisionStatus =
  | "blocked_selected_product_evidence_scope_decision"
  | "invalid_selected_product_evidence_scope_decision";

export type SelectedProductCoverageStatus =
  | "resolved"
  | "partial"
  | "conflict"
  | "missing"
  | string;

export type SelectedProductStoreIdentityStatus =
  | "accepted"
  | "insufficient"
  | "conflict"
  | "missing"
  | string;

export interface SelectedProductEvidenceGapStoreRow {
  chainKey: string;
  storeRef: string;
  identityFieldStatus: SelectedProductStoreIdentityStatus;
  sourceItemCode: string | null;
  sourceRowRef: string | null;
  sourceItemName: string | null;
  priceUpdateDate: string | null;
  blocker: string | null;
}

export interface SelectedProductEvidenceGapProduct {
  canonicalKey: string;
  canonicalName: string;
  coverageStatus: SelectedProductCoverageStatus;
  usableRowsFound: number;
  candidateSourceRowsFound: number;
  exactIdentityRowsFound: number;
  acceptedChainCount: number;
  blockingCategory:
    | "none_resolved"
    | "partial_one_chain_or_insufficient"
    | "conflict_requires_source_review"
    | "missing_or_insufficient_source_rows";
  missingRequiredIdentityFields: string[];
  perStore: SelectedProductEvidenceGapStoreRow[];
  blocksEvaluatorReadiness: boolean;
  nextRequiredEvidence: string[];
}

export interface SelectedProductEvidenceGapBarcodeCase {
  caseId: string;
  canonicalKey: string;
  replacementStatus: SourceResolutionBarcodeReplacementStatus;
  resolvedSourceItemCode: string | null;
  bucket:
    | "two_store_non_live_candidate_blocked"
    | "partial_one_chain_requires_more_evidence"
    | "unresolved_or_excluded_from_mvp_live_proof";
  gateClearAllowed: false;
  nextRequiredEvidence: string[];
}

export interface SelectedProductEvidenceGapReport {
  artifactKind: "db_independent_selected_product_evidence_gap_report";
  artifactVersion: "1.0";
  status: SelectedProductEvidenceGapReportStatus;
  sourceReports: {
    sourceResolutionArtifactVersion: string;
    sourceResolutionScopeStatus: string;
    sourceResolutionHandoffReadiness: string;
  };
  aggregateReadiness: {
    mayPromoteEvaluatorReady: false;
    mayUseForRuntimeMatching: false;
    mayActivateAliases: false;
    maySeedDb: false;
    mayRunImport: false;
    mayRunOcr: false;
    mayUseApiOrFrontend: false;
    mayUseRailway: false;
    mayPromoteLiveProof: false;
  };
  totals: {
    canonicalProducts: number;
    resolvedProducts: number;
    partialProducts: number;
    conflictProducts: number;
    missingOrInsufficientProducts: number;
    evaluatorBlockingProducts: number;
    acceptedSourceRowsTotal: number;
    acceptedShufersalRows: number;
    acceptedRamiLevyRows: number;
    barcodeCases: number;
    barcodeTwoStoreNonLiveCandidates: number;
    barcodePartialOneChainCases: number;
    barcodeUnresolvedOrExcludedCases: number;
    barcodeGateClearableCases: 0;
  };
  products: SelectedProductEvidenceGapProduct[];
  barcodeCases: SelectedProductEvidenceGapBarcodeCase[];
  blockers: string[];
  invalidReasons: string[];
  exitPolicy: {
    expectedCurrentState: "blocked_valid_selected_product_evidence_gap_report";
    exitCode: 0 | 1;
    failureReasons: string[];
  };
}

export type SelectedProductEvidenceScopeDisposition =
  | "keep_static_candidate_blocked_until_receipt_import_false_positive_gates"
  | "keep_one_chain_gap_blocked"
  | "keep_conflict_blocked_for_source_review"
  | "keep_missing_or_insufficient_blocked";

export type SelectedProductEvidenceMvpProofUse =
  | "static_candidate_only_not_evaluator_ready"
  | "not_in_live_proof_until_second_chain_or_scope_decision"
  | "not_in_live_proof_until_source_conflict_resolved_or_scoped"
  | "not_in_live_proof_until_source_rows_collected_or_scoped";

export type SelectedProductEvidenceRequiredNextAction =
  | "await_receipt_import_policy_false_positive_and_evaluator_preflight"
  | "collect_second_chain_source_row_or_explicit_scope_decision"
  | "resolve_source_identity_conflict_or_explicit_scope_out"
  | "collect_source_rows_or_explicit_scope_out";

export interface SelectedProductEvidenceScopeDecisionProduct {
  canonicalKey: string;
  canonicalName: string;
  coverageStatus: SelectedProductCoverageStatus;
  acceptedChainCount: number;
  acceptedSourceRows: number;
  missingOrRejectedSourceRows: number;
  scopeDisposition: SelectedProductEvidenceScopeDisposition;
  mvpProofUse: SelectedProductEvidenceMvpProofUse;
  requiredNextAction: SelectedProductEvidenceRequiredNextAction;
  downstreamCapabilityFlags: {
    evaluatorReady: false;
    importReady: false;
    runtimeMatchReady: false;
    aliasActivationReady: false;
    liveProofReady: false;
  };
  sourceRows: SelectedProductEvidenceGapStoreRow[];
  blockers: string[];
}

export interface SelectedProductEvidenceScopeDecisionReport {
  artifactKind: "db_independent_selected_product_evidence_scope_decision";
  artifactVersion: "1.0";
  status: SelectedProductEvidenceScopeDecisionStatus;
  sourceReports: {
    selectedProductEvidenceGapStatus: SelectedProductEvidenceGapReport["status"];
    selectedProductEvidenceGapExpectedState: SelectedProductEvidenceGapReport["exitPolicy"]["expectedCurrentState"];
    selectedProductEvidenceGapExitCode: SelectedProductEvidenceGapReport["exitPolicy"]["exitCode"];
    selectedProductEvidenceGapFailureReasonCount: number;
  };
  aggregateReadiness: {
    selectedProductScopeRecorded: boolean;
    mayPromoteEvaluatorReady: false;
    mayUseForRuntimeMatching: false;
    mayActivateAliases: false;
    maySeedDb: false;
    mayRunImport: false;
    mayRunOcr: false;
    mayUseApiOrFrontend: false;
    mayUseRailway: false;
    mayPromoteLiveProof: false;
  };
  totals: {
    canonicalProducts: number;
    staticCandidateOnlyProducts: number;
    oneChainGapBlockedProducts: number;
    conflictBlockedProducts: number;
    missingOrInsufficientBlockedProducts: number;
    unresolvedOrBlockedProducts: number;
    acceptedSourceRowsRetained: number;
    evaluatorReadyProducts: 0;
    importReadyProducts: 0;
    runtimeReadyProducts: 0;
    liveProofReadyProducts: 0;
  };
  staticCandidateOnlyProductKeys: string[];
  oneChainGapProductKeys: string[];
  conflictProductKeys: string[];
  missingOrInsufficientProductKeys: string[];
  products: SelectedProductEvidenceScopeDecisionProduct[];
  blockers: string[];
  invalidReasons: string[];
  exitPolicy: {
    expectedCurrentState: "blocked_valid_selected_product_evidence_scope_decision";
    exitCode: 0 | 1;
    failureReasons: string[];
  };
}

export interface GoldSetEvaluatorReadyGate {
  gateId: GoldSetEvaluatorReadyGateId;
  status: GoldSetEvaluatorReadyGateStatus;
  requiredEvidence: string[];
  currentEvidence: string[];
  blockers: string[];
}

export interface GoldSetEvaluatorReadyGateCase {
  caseId: string;
  caseType: GoldSetEvaluatorReadinessReport["cases"][number]["caseType"];
  expectedCanonicalKey: string | null;
  reviewQueue: GoldSetReviewQueueId | "missing_from_source_review_packet";
  evaluatorBucket: GoldSetEvaluatorReadinessBucket;
  sourceEvidenceStatus: GoldSetSourceReviewEvidenceStatus | "missing_source_review_case";
  barcodeAliasStatus:
    | GoldSetSourceReviewPacket["queues"][GoldSetReviewQueueId][number]["barcodeAliasEvidence"]["status"]
    | "missing_source_review_case";
  promotionAllowed: false;
  requiredGates: GoldSetEvaluatorReadyGateId[];
  blockers: string[];
  readinessFlags: {
    readyForEvaluator: false;
    readyForLiveProof: false;
    mayEvaluateRuntime: false;
    mayActivateAliases: false;
    mayMatchRuntime: false;
    mayAutoAccept: false;
    mayPromoteGoldSet: false;
  };
}

export interface GoldSetEvaluatorReadyGateContractReport {
  artifactKind: "db_independent_gold_set_evaluator_ready_gate_contract";
  artifactVersion: "1.0";
  status: GoldSetEvaluatorReadyGateContractStatus;
  sourceReports: {
    evaluatorReadinessStatus: GoldSetEvaluatorReadinessReport["status"];
    sourceReviewPacketStatus: GoldSetSourceReviewPacket["status"];
    receiptInputContractStatus: ReceiptInputContractReadinessReport["status"];
  };
  aggregateReadiness: {
    mayPromoteEvaluatorReady: false;
    mayWriteGoldSet: false;
    mayActivateAliases: false;
    mayRunRuntimeMatcher: false;
    mayUseDatabase: false;
    mayRunOcr: false;
    mayUseApiOrFrontend: false;
    mayUseRailway: false;
    mayRunImport: false;
    mayPromoteLiveProof: false;
  };
  totals: {
    cases: number;
    promotionAllowed: 0;
    gatesBlocked: number;
    gatesInvalid: number;
    staticEvidenceReviewable: number;
    sourceEvidenceMissing: number;
    barcodeLiveProofBlocked: number;
    negativeSafety: number;
    ambiguousManualReview: number;
    invalidContracts: number;
  };
  gates: GoldSetEvaluatorReadyGate[];
  cases: GoldSetEvaluatorReadyGateCase[];
  blockers: string[];
  invalidReasons: string[];
  exitPolicy: {
    expectedCurrentState: "blocked_valid_gold_set_evaluator_ready_gate_contract";
    exitCode: 0 | 1;
    failureReasons: string[];
  };
}

export interface GoldSetReviewDecisionContractQueue {
  queueId: GoldSetReviewQueueId;
  itemCount: number;
  requiredDecisionState: "missing";
  allowedOutcomes: GoldSetSourceReviewAllowedOutcome[];
  disallowedOutcomes: GoldSetSourceReviewDisallowedOutcome[];
  blockers: string[];
}

export interface GoldSetReviewDecisionContractCase {
  caseId: string;
  caseType: GoldSetEvaluatorReadyGateCase["caseType"];
  expectedCanonicalKey: string | null;
  reviewQueue: GoldSetReviewQueueId | "missing_from_source_review_packet";
  evaluatorBucket: GoldSetEvaluatorReadinessBucket;
  sourceEvidenceStatus: GoldSetSourceReviewEvidenceStatus | "missing_source_review_case";
  barcodeAliasStatus: GoldSetEvaluatorReadyGateCase["barcodeAliasStatus"];
  requiredDecisionState: "missing";
  currentDecisionState: "missing";
  allowedOutcomes: GoldSetSourceReviewAllowedOutcome[];
  disallowedOutcomes: GoldSetSourceReviewDisallowedOutcome[];
  requiredGates: GoldSetEvaluatorReadyGateId[];
  promotionAllowed: false;
  blockers: string[];
  readinessFlags: GoldSetEvaluatorReadyGateCase["readinessFlags"];
}

export interface GoldSetReviewDecisionContractReport {
  artifactKind: "db_independent_gold_set_review_decision_contract";
  artifactVersion: "1.0";
  status: GoldSetReviewDecisionContractStatus;
  sourceReports: {
    sourceReviewPacketStatus: GoldSetSourceReviewPacket["status"];
    evaluatorReadyGateContractStatus: GoldSetEvaluatorReadyGateContractReport["status"];
    evaluatorGateBlockedCount: number;
    evaluatorGateInvalidCount: number;
  };
  aggregateReadiness: {
    mayRecordHumanDecisions: false;
    mayApproveGoldLabels: false;
    mayPromoteEvaluatorReady: false;
    mayActivateAliases: false;
    mayRunRuntimeMatcher: false;
    mayUseDatabase: false;
    mayRunImport: false;
    mayRunOcr: false;
    mayUseApiOrFrontend: false;
    mayUseRailway: false;
    mayPromoteLiveProof: false;
  };
  totals: {
    cases: number;
    requiredHumanGoldLabelDecisions: number;
    recordedHumanGoldLabelDecisions: number;
    requiredSourceReviewDecisions: number;
    recordedSourceReviewDecisions: number;
    staticEvidenceReviewable: number;
    sourceEvidenceMissing: number;
    barcodeLiveProofBlocked: number;
    negativeSafety: number;
    ambiguousManualReview: number;
    invalidContracts: number;
    promotionAllowed: number;
  };
  decisionQueues: GoldSetReviewDecisionContractQueue[];
  cases: GoldSetReviewDecisionContractCase[];
  blockers: string[];
  invalidReasons: string[];
  exitPolicy: {
    expectedCurrentState: "blocked_valid_gold_set_review_decision_contract";
    exitCode: 0 | 1;
    failureReasons: string[];
  };
}

export type GoldSetHumanGoldLabelDecisionOutcome =
  | "approve_gold_label_after_review"
  | "reject_gold_label"
  | "keep_review_required";

export interface GoldSetDecisionIntakeMissingHumanDecision {
  state: "missing";
  currentOutcome: null;
  allowedFutureOutcomes: GoldSetHumanGoldLabelDecisionOutcome[];
  recordedBy: null;
  recordedAt: null;
  evidenceRefs: [];
  notes: null;
}

export interface GoldSetDecisionIntakeMissingSourceDecision {
  state: "missing";
  currentOutcome: null;
  allowedFutureOutcomes: GoldSetSourceReviewAllowedOutcome[];
  disallowedOutcomes: GoldSetSourceReviewDisallowedOutcome[];
  recordedBy: null;
  recordedAt: null;
  evidenceRefs: [];
  notes: null;
}

export interface GoldSetDecisionIntakeQueue {
  queueId: GoldSetReviewQueueId;
  itemCount: number;
  missingHumanGoldLabelDecisions: number;
  missingSourceReviewDecisions: number;
  recordedHumanGoldLabelDecisions: 0;
  recordedSourceReviewDecisions: 0;
  allowedSourceReviewOutcomes: GoldSetSourceReviewAllowedOutcome[];
  disallowedSourceReviewOutcomes: GoldSetSourceReviewDisallowedOutcome[];
  blockers: string[];
}

export interface GoldSetDecisionIntakeCase {
  caseId: string;
  caseType: GoldSetReviewDecisionContractCase["caseType"];
  expectedCanonicalKey: string | null;
  reviewQueue: GoldSetReviewDecisionContractCase["reviewQueue"];
  evaluatorBucket: GoldSetEvaluatorReadinessBucket;
  sourceEvidenceStatus: GoldSetReviewDecisionContractCase["sourceEvidenceStatus"];
  barcodeAliasStatus: GoldSetReviewDecisionContractCase["barcodeAliasStatus"];
  humanGoldLabelDecision: GoldSetDecisionIntakeMissingHumanDecision;
  sourceReviewDecision: GoldSetDecisionIntakeMissingSourceDecision;
  approvalFlags: {
    goldLabelApproved: false;
    sourceReviewAccepted: false;
    evaluatorReady: false;
    aliasActivationAllowed: false;
    autoAcceptAllowed: false;
    runtimeMatchAllowed: false;
    liveProofAllowed: false;
  };
  promotionAllowed: false;
  blockers: string[];
  readinessFlags: GoldSetReviewDecisionContractCase["readinessFlags"];
}

export interface GoldSetDecisionIntakeArtifactReport {
  artifactKind: "db_independent_gold_set_decision_intake_artifact";
  artifactVersion: "1.0";
  status: GoldSetDecisionIntakeArtifactStatus;
  sourceReports: {
    reviewDecisionContractStatus: GoldSetReviewDecisionContractReport["status"];
    reviewDecisionContractExpectedState: GoldSetReviewDecisionContractReport["exitPolicy"]["expectedCurrentState"];
    reviewDecisionContractExitCode: 0 | 1;
    reviewDecisionContractInvalidReasonCount: number;
  };
  aggregateReadiness: {
    mayRecordHumanDecisions: false;
    mayApproveGoldLabels: false;
    mayAcceptSourceReviewDecisions: false;
    mayPromoteEvaluatorReady: false;
    mayActivateAliases: false;
    mayRunRuntimeMatcher: false;
    mayUseDatabase: false;
    mayRunImport: false;
    mayRunOcr: false;
    mayUseApiOrFrontend: false;
    mayUseRailway: false;
    mayPromoteLiveProof: false;
  };
  totals: {
    cases: number;
    requiredHumanGoldLabelDecisions: number;
    missingHumanGoldLabelDecisions: number;
    recordedHumanGoldLabelDecisions: number;
    requiredSourceReviewDecisions: number;
    missingSourceReviewDecisions: number;
    recordedSourceReviewDecisions: number;
    acceptedHumanGoldLabelDecisions: number;
    rejectedHumanGoldLabelDecisions: number;
    acceptedSourceReviewDecisions: number;
    rejectedSourceReviewDecisions: number;
    staticEvidenceReviewable: number;
    sourceEvidenceMissing: number;
    barcodeLiveProofBlocked: number;
    negativeSafety: number;
    ambiguousManualReview: number;
    invalidContracts: number;
    promotionAllowed: number;
  };
  decisionQueues: GoldSetDecisionIntakeQueue[];
  cases: GoldSetDecisionIntakeCase[];
  blockers: string[];
  invalidReasons: string[];
  exitPolicy: {
    expectedCurrentState: "blocked_valid_gold_set_decision_intake_artifact";
    exitCode: 0 | 1;
    failureReasons: string[];
  };
}

export interface ReviewDecisionPendingHumanGoldLabelInput {
  state: "pending";
  currentOutcome: null;
  allowedFutureOutcomes: GoldSetHumanGoldLabelDecisionOutcome[];
  reviewerId: null;
  reviewedAt: null;
  evidenceRefs: [];
  notes: null;
}

export interface ReviewDecisionPendingSourceReviewInput {
  state: "pending";
  currentOutcome: null;
  allowedFutureOutcomes: GoldSetSourceReviewAllowedOutcome[];
  disallowedOutcomes: GoldSetSourceReviewDisallowedOutcome[];
  reviewerId: null;
  reviewedAt: null;
  evidenceRefs: [];
  notes: null;
}

export interface ReviewDecisionInputContractQueue {
  queueId: GoldSetReviewQueueId;
  itemCount: number;
  pendingHumanGoldLabelInputs: number;
  pendingSourceReviewInputs: number;
  recordedHumanGoldLabelInputs: 0;
  recordedSourceReviewInputs: 0;
  allowedHumanGoldLabelOutcomes: GoldSetHumanGoldLabelDecisionOutcome[];
  allowedSourceReviewOutcomes: GoldSetSourceReviewAllowedOutcome[];
  disallowedSourceReviewOutcomes: GoldSetSourceReviewDisallowedOutcome[];
  blockers: string[];
}

export interface ReviewDecisionInputContractCase {
  caseId: string;
  caseType: GoldSetDecisionIntakeCase["caseType"];
  expectedCanonicalKey: string | null;
  reviewQueue: GoldSetDecisionIntakeCase["reviewQueue"];
  evaluatorBucket: GoldSetEvaluatorReadinessBucket;
  sourceEvidenceStatus: GoldSetDecisionIntakeCase["sourceEvidenceStatus"];
  barcodeAliasStatus: GoldSetDecisionIntakeCase["barcodeAliasStatus"];
  humanGoldLabelInput: ReviewDecisionPendingHumanGoldLabelInput;
  sourceReviewInput: ReviewDecisionPendingSourceReviewInput;
  approvalFlags: GoldSetDecisionIntakeCase["approvalFlags"];
  promotionAllowed: false;
  blockers: string[];
  readinessFlags: GoldSetDecisionIntakeCase["readinessFlags"];
}

export interface ReviewDecisionInputContractReport {
  artifactKind: "db_independent_review_decision_input_contract";
  artifactVersion: "1.0";
  status: ReviewDecisionInputContractStatus;
  sourceReports: {
    decisionIntakeStatus: GoldSetDecisionIntakeArtifactReport["status"];
    decisionIntakeExpectedState: GoldSetDecisionIntakeArtifactReport["exitPolicy"]["expectedCurrentState"];
    decisionIntakeExitCode: 0 | 1;
    decisionIntakeInvalidReasonCount: number;
  };
  inputContract: {
    inputMode: "future_human_supplied_only";
    currentState: "all_rows_pending_empty";
    humanGoldLabelState: "pending";
    sourceReviewState: "pending";
    requiredEmptyFields: [
      "currentOutcome",
      "reviewerId",
      "reviewedAt",
      "evidenceRefs",
      "notes",
    ];
    forbiddenCurrentActions: [
      "approve_gold_label",
      "accept_source_review",
      "promote_evaluator_ready",
      "activate_alias",
      "run_runtime_match",
      "seed_database",
      "run_import",
      "run_ocr",
      "use_api_or_frontend",
      "change_railway",
      "promote_live_proof",
    ];
  };
  aggregateReadiness: {
    mayRecordHumanInputs: false;
    mayApproveGoldLabels: false;
    mayAcceptSourceReviewInputs: false;
    mayPromoteEvaluatorReady: false;
    mayActivateAliases: false;
    mayRunRuntimeMatcher: false;
    mayUseDatabase: false;
    mayRunImport: false;
    mayRunOcr: false;
    mayUseApiOrFrontend: false;
    mayUseRailway: false;
    mayPromoteLiveProof: false;
  };
  totals: {
    cases: number;
    pendingHumanGoldLabelInputs: number;
    recordedHumanGoldLabelInputs: number;
    acceptedHumanGoldLabelInputs: number;
    rejectedHumanGoldLabelInputs: number;
    pendingSourceReviewInputs: number;
    recordedSourceReviewInputs: number;
    acceptedSourceReviewInputs: number;
    rejectedSourceReviewInputs: number;
    staticEvidenceReviewable: number;
    sourceEvidenceMissing: number;
    barcodeLiveProofBlocked: number;
    negativeSafety: number;
    ambiguousManualReview: number;
    invalidContracts: number;
    promotionAllowed: number;
  };
  inputQueues: ReviewDecisionInputContractQueue[];
  cases: ReviewDecisionInputContractCase[];
  blockers: string[];
  invalidReasons: string[];
  exitPolicy: {
    expectedCurrentState: "blocked_valid_review_decision_input_contract";
    exitCode: 0 | 1;
    failureReasons: string[];
  };
}

export interface ReviewDecisionInputArtifactHumanInput {
  state: "pending";
  current_outcome: null;
  allowed_future_outcomes: GoldSetHumanGoldLabelDecisionOutcome[];
  reviewer_id: null;
  reviewed_at: null;
  evidence_refs: [];
  notes: null;
}

export interface ReviewDecisionInputArtifactSourceInput {
  state: "pending";
  current_outcome: null;
  allowed_future_outcomes: GoldSetSourceReviewAllowedOutcome[];
  disallowed_outcomes: GoldSetSourceReviewDisallowedOutcome[];
  reviewer_id: null;
  reviewed_at: null;
  evidence_refs: [];
  notes: null;
}

export interface ReviewDecisionInputArtifactPromotionFlags {
  gold_label_approved: false;
  source_review_accepted: false;
  evaluator_ready: false;
  alias_activation_allowed: false;
  auto_accept_allowed: false;
  runtime_match_allowed: false;
  live_proof_allowed: false;
}

export interface ReviewDecisionInputArtifactRow {
  case_id: string;
  case_type: ReviewDecisionInputContractCase["caseType"];
  expected_canonical_key: string | null;
  review_queue: ReviewDecisionInputContractCase["reviewQueue"];
  evaluator_bucket: GoldSetEvaluatorReadinessBucket;
  source_evidence_status: ReviewDecisionInputContractCase["sourceEvidenceStatus"];
  barcode_alias_status: ReviewDecisionInputContractCase["barcodeAliasStatus"];
  human_gold_label_input: ReviewDecisionInputArtifactHumanInput;
  source_review_input: ReviewDecisionInputArtifactSourceInput;
  promotion_flags: ReviewDecisionInputArtifactPromotionFlags;
  blocked_next_steps: string[];
}

export interface ReviewDecisionInputArtifact {
  artifact_version: "1.0";
  artifact_kind: "db_independent_review_decision_inputs";
  status: "pending_review_decision_inputs_empty";
  source_contract_ref: "docs/data/mvp-review-decision-input-contract.md";
  source_contract_command: "pnpm --dir web exec tsx scripts/backend-readiness/review-decision-input-contract-report.ts";
  readiness: {
    ready_for_gold_label_approval: false;
    ready_for_source_review_acceptance: false;
    ready_for_evaluator: false;
    ready_for_alias_activation: false;
    ready_for_runtime_matching: false;
    ready_for_db_import: false;
    ready_for_ocr: false;
    ready_for_api_frontend: false;
    ready_for_railway: false;
    ready_for_live_proof: false;
  };
  summary: {
    case_count: number;
    pending_human_gold_label_inputs: number;
    recorded_human_gold_label_inputs: number;
    accepted_human_gold_label_inputs: number;
    rejected_human_gold_label_inputs: number;
    pending_source_review_inputs: number;
    recorded_source_review_inputs: number;
    accepted_source_review_inputs: number;
    rejected_source_review_inputs: number;
    promotion_allowed: number;
  };
  review_queues: Array<{
    queue_id: GoldSetReviewQueueId;
    item_count: number;
    pending_human_gold_label_inputs: number;
    pending_source_review_inputs: number;
    recorded_human_gold_label_inputs: 0;
    recorded_source_review_inputs: 0;
  }>;
  rows: ReviewDecisionInputArtifactRow[];
  blocked_next_steps: string[];
}

export interface ReviewDecisionInputArtifactReport {
  artifactKind: "db_independent_review_decision_input_artifact_report";
  artifactVersion: "1.0";
  status: ReviewDecisionInputArtifactStatus;
  sourceReports: {
    reviewDecisionInputContractStatus: ReviewDecisionInputContractReport["status"];
    reviewDecisionInputContractExpectedState: ReviewDecisionInputContractReport["exitPolicy"]["expectedCurrentState"];
    reviewDecisionInputContractExitCode: 0 | 1;
    reviewDecisionInputContractInvalidReasonCount: number;
  };
  aggregateReadiness: {
    mayRecordHumanInputs: false;
    mayApproveGoldLabels: false;
    mayAcceptSourceReviewInputs: false;
    mayPromoteEvaluatorReady: false;
    mayActivateAliases: false;
    mayRunRuntimeMatcher: false;
    mayUseDatabase: false;
    mayRunImport: false;
    mayRunOcr: false;
    mayUseApiOrFrontend: false;
    mayUseRailway: false;
    mayPromoteLiveProof: false;
  };
  totals: ReviewDecisionInputArtifact["summary"];
  queues: ReviewDecisionInputArtifact["review_queues"];
  rows: ReviewDecisionInputArtifactRow[];
  blockers: string[];
  invalidReasons: string[];
  exitPolicy: {
    expectedCurrentState: "blocked_valid_review_decision_input_artifact";
    exitCode: 0 | 1;
    failureReasons: string[];
  };
}

export type HumanGoldSetReviewDecisionOutcome =
  | "approve_gold_label_after_review"
  | "approve_label_keep_barcode_blocked"
  | "confirm_no_auto_match"
  | "keep_review_required";

export interface HumanGoldSetReviewArtifactDecision {
  case_id: string;
  case_type: GoldSetCaseType;
  human_decision: HumanGoldSetReviewDecisionOutcome;
  source_review_decision: null;
  confidence: string;
  notes: string;
}

export interface HumanGoldSetReviewArtifact {
  artifact_kind: "human_mvp_gold_set_review";
  review_status: "complete";
  reviewer_id: string;
  created_at: string;
  updated_at: string;
  source_refs: string[];
  decisions: HumanGoldSetReviewArtifactDecision[];
  open_questions: [];
}

export interface HumanGoldSetReviewIntakeCase {
  caseId: string;
  caseType: GoldSetCaseType;
  expectedHumanDecision: HumanGoldSetReviewDecisionOutcome;
  humanDecision: HumanGoldSetReviewDecisionOutcome;
  sourceReviewDecision: null;
  confidence: string;
  notes: string;
  humanGoldLabelRecorded: boolean;
  sourceReviewRecorded: false;
  sourceEvidenceApproval: false;
  promotionAllowed: false;
  approvalFlags: {
    goldLabelApproved: false;
    sourceReviewAccepted: false;
    evaluatorReady: false;
    aliasActivationAllowed: false;
    autoAcceptAllowed: false;
    runtimeMatchAllowed: false;
    liveProofAllowed: false;
  };
  blockers: string[];
}

export interface HumanGoldSetReviewIntakeReport {
  artifactKind: "db_independent_human_gold_set_review_intake";
  artifactVersion: "1.0";
  status: HumanGoldSetReviewIntakeStatus;
  sourceReports: {
    goldSetArtifactStatus: "draft_review_required" | string;
    humanReviewArtifactKind: "human_mvp_gold_set_review" | string;
    humanReviewStatus: "complete" | string;
    reviewerId: string | null;
    sourceReviewDecisionMode: "intentionally_null";
  };
  aggregateReadiness: {
    mayTreatAsSourceEvidence: false;
    mayApproveGoldLabels: false;
    mayAcceptSourceReviewDecisions: false;
    mayPromoteEvaluatorReady: false;
    mayActivateAliases: false;
    mayRunRuntimeMatcher: false;
    mayUseDatabase: false;
    mayRunImport: false;
    mayRunOcr: false;
    mayUseApiOrFrontend: false;
    mayUseRailway: false;
    mayPromoteLiveProof: false;
  };
  totals: {
    goldSetCases: number;
    humanReviewDecisions: number;
    recordedHumanGoldLabelDecisions: number;
    missingHumanGoldLabelDecisions: number;
    recordedSourceReviewDecisions: number;
    nullSourceReviewDecisions: number;
    openQuestions: number;
    positiveAliasApproved: number;
    barcodePositiveApprovedKeepBlocked: number;
    negativeNearMissConfirmedNoAutoMatch: number;
    ambiguousKeptReviewRequired: number;
    duplicateCaseIds: number;
    missingCaseIds: number;
    extraCaseIds: number;
    caseTypeMismatches: number;
    humanDecisionMismatches: number;
    sourceReviewDecisionViolations: number;
    promotionAllowed: number;
  };
  duplicateCaseIds: string[];
  missingCaseIds: string[];
  extraCaseIds: string[];
  cases: HumanGoldSetReviewIntakeCase[];
  blockers: string[];
  invalidReasons: string[];
  exitPolicy: {
    expectedCurrentState: "blocked_valid_human_gold_set_review_intake";
    exitCode: 0 | 1;
    failureReasons: string[];
  };
}

export interface SourceReviewDecisionInputPrepQueue {
  queueId: GoldSetReviewQueueId;
  itemCount: number;
  pendingSourceReviewDecisions: number;
  recordedSourceReviewDecisions: 0;
  allowedSourceReviewOutcomes: GoldSetSourceReviewAllowedOutcome[];
  disallowedSourceReviewOutcomes: GoldSetSourceReviewDisallowedOutcome[];
  blockers: string[];
}

export interface SourceReviewDecisionInputPrepCase {
  caseId: string;
  caseType: GoldSetReviewDecisionContractCase["caseType"];
  expectedCanonicalKey: string | null;
  reviewQueue: GoldSetReviewDecisionContractCase["reviewQueue"];
  evaluatorBucket: GoldSetEvaluatorReadinessBucket;
  sourceEvidenceStatus: GoldSetReviewDecisionContractCase["sourceEvidenceStatus"];
  barcodeAliasStatus: GoldSetReviewDecisionContractCase["barcodeAliasStatus"];
  humanGoldLabelDecision: HumanGoldSetReviewDecisionOutcome | null;
  humanGoldLabelRecorded: boolean;
  sourceReviewPrompt: {
    reviewMode: "manual_only";
    requiredReview: string;
  };
  sourceReviewInput: {
    state: "pending";
    currentOutcome: null;
    allowedOutcomes: GoldSetSourceReviewAllowedOutcome[];
    disallowedOutcomes: GoldSetSourceReviewDisallowedOutcome[];
    reviewerId: null;
    reviewedAt: null;
    evidenceRefs: [];
    notes: null;
  };
  sourceEvidenceSnapshot: {
    canonicalKey: string | null;
    sourceRowRefs: string[];
    sourceRowCount: number;
    missingReason: string | null;
    resolvedBarcode: string | null;
    barcodeAliasEvidenceStatus:
      | GoldSetSourceReviewPacket["queues"][GoldSetReviewQueueId][number]["barcodeAliasEvidence"]["status"]
      | "missing_source_review_case";
    barcodeActivationBlockers: string[];
    supportingStoreRefs: string[];
  };
  approvalFlags: {
    sourceReviewAccepted: false;
    evaluatorReady: false;
    aliasActivationAllowed: false;
    autoAcceptAllowed: false;
    runtimeMatchAllowed: false;
    liveProofAllowed: false;
  };
  promotionAllowed: false;
  blockers: string[];
}

export interface SourceReviewDecisionInputPrepReport {
  artifactKind: "db_independent_source_review_decision_input_prep";
  artifactVersion: "1.0";
  status: SourceReviewDecisionInputPrepStatus;
  sourceReports: {
    sourceReviewPacketStatus: GoldSetSourceReviewPacket["status"];
    reviewDecisionContractStatus: GoldSetReviewDecisionContractReport["status"];
    humanGoldSetReviewIntakeStatus: HumanGoldSetReviewIntakeReport["status"];
    humanGoldSetReviewRecordedLabels: number;
    humanGoldSetReviewRecordedSourceReviews: number;
  };
  aggregateReadiness: {
    mayRecordSourceReviewDecisions: false;
    mayAcceptSourceReviewDecisions: false;
    mayTreatAsSourceEvidence: false;
    mayApproveGoldLabels: false;
    mayPromoteEvaluatorReady: false;
    mayActivateAliases: false;
    mayRunRuntimeMatcher: false;
    mayUseDatabase: false;
    mayRunImport: false;
    mayRunOcr: false;
    mayUseApiOrFrontend: false;
    mayUseRailway: false;
    mayPromoteLiveProof: false;
  };
  totals: {
    cases: number;
    preparedSourceReviewInputs: number;
    pendingSourceReviewDecisions: number;
    recordedSourceReviewDecisions: number;
    linkedHumanGoldLabelDecisions: number;
    missingHumanGoldLabelContext: number;
    staticEvidenceReviewable: number;
    sourceEvidenceMissing: number;
    barcodeLiveProofBlocked: number;
    negativeSafety: number;
    ambiguousManualReview: number;
    invalidContracts: number;
    promotionAllowed: number;
  };
  queues: SourceReviewDecisionInputPrepQueue[];
  cases: SourceReviewDecisionInputPrepCase[];
  blockers: string[];
  invalidReasons: string[];
  exitPolicy: {
    expectedCurrentState: "blocked_valid_source_review_decision_input_prep";
    exitCode: 0 | 1;
    failureReasons: string[];
  };
}

export interface SourceReviewDecisionRecordingQueue {
  queueId: GoldSetReviewQueueId;
  itemCount: number;
  recordedSourceReviewDecisions: number;
  selectedOutcome: GoldSetSourceReviewAllowedOutcome | null;
  blockers: string[];
}

export interface SourceReviewDecisionRecordingCase {
  caseId: string;
  caseType: SourceReviewDecisionInputPrepCase["caseType"];
  expectedCanonicalKey: string | null;
  reviewQueue: SourceReviewDecisionInputPrepCase["reviewQueue"];
  sourceEvidenceStatus: SourceReviewDecisionInputPrepCase["sourceEvidenceStatus"];
  barcodeAliasStatus: SourceReviewDecisionInputPrepCase["barcodeAliasStatus"];
  humanGoldLabelDecision: SourceReviewDecisionInputPrepCase["humanGoldLabelDecision"];
  sourceReviewDecision: {
    state: "recorded_conservative";
    outcome: GoldSetSourceReviewAllowedOutcome;
    reviewerId: "system_conservative_source_review";
    reviewedAt: "2026-06-15";
    evidenceRefs: string[];
    notes: string;
  };
  sourceEvidenceSnapshot: SourceReviewDecisionInputPrepCase["sourceEvidenceSnapshot"];
  approvalFlags: {
    sourceReviewAcceptedForPromotion: false;
    evaluatorReady: false;
    aliasActivationAllowed: false;
    autoAcceptAllowed: false;
    runtimeMatchAllowed: false;
    databaseImportAllowed: false;
    liveProofAllowed: false;
  };
  promotionAllowed: false;
  blockers: string[];
}

export interface SourceReviewDecisionRecordingReport {
  artifactKind: "db_independent_source_review_decision_recording";
  artifactVersion: "1.0";
  status: SourceReviewDecisionRecordingStatus;
  sourceReports: {
    sourceReviewDecisionInputPrepStatus: SourceReviewDecisionInputPrepReport["status"];
    sourceReviewDecisionInputPrepExpectedState: SourceReviewDecisionInputPrepReport["exitPolicy"]["expectedCurrentState"];
    sourceReviewDecisionInputPrepExitCode: SourceReviewDecisionInputPrepReport["exitPolicy"]["exitCode"];
    humanGoldLabelContextRows: number;
  };
  aggregateReadiness: {
    sourceReviewDecisionsRecorded: boolean;
    mayAcceptSourceReviewForPromotion: false;
    mayTreatAsCompleteSourceEvidence: false;
    mayApproveGoldLabels: false;
    mayPromoteEvaluatorReady: false;
    mayActivateAliases: false;
    mayRunRuntimeMatcher: false;
    mayUseDatabase: false;
    mayRunImport: false;
    mayRunOcr: false;
    mayUseApiOrFrontend: false;
    mayUseRailway: false;
    mayPromoteLiveProof: false;
  };
  totals: {
    cases: number;
    recordedSourceReviewDecisions: number;
    missingSourceReviewDecisions: number;
    linkedHumanGoldLabelDecisions: number;
    confirmedStaticSourceEvidenceOnly: number;
    keptMissingSourceBlocker: number;
    keptBarcodeLiveProofBlocked: number;
    confirmedNegativeNoAutoMatch: number;
    keptAmbiguousManualReview: number;
    acceptedSourceReviewForPromotion: number;
    promotionAllowed: number;
  };
  queues: SourceReviewDecisionRecordingQueue[];
  cases: SourceReviewDecisionRecordingCase[];
  blockers: string[];
  invalidReasons: string[];
  exitPolicy: {
    expectedCurrentState: "blocked_valid_source_review_decisions_recorded";
    exitCode: 0 | 1;
    failureReasons: string[];
  };
}

export type FalsePositiveEvaluatorSafetyBucket =
  | "positive_alias_after_review_required"
  | "barcode_live_proof_blocked"
  | "negative_safety_no_match"
  | "ambiguous_manual_review_no_auto_match";

export interface FalsePositiveEvaluatorTargetPolicy {
  targetName: "zero_false_positive_mvp_static_contract";
  allowedFalsePositives: number;
  falsePositiveRateTarget: number;
  autoAcceptWithoutReviewAllowed: boolean;
  matchingExecutionAllowed: boolean;
  evaluatorExecutionRequired: boolean;
  requiresHumanGoldLabelDecisions: number;
  requiresSourceReviewDecisions: number;
  requiresFullGoldSetCases: number;
  negativeSafetyCasesMustRemainUnmatched: boolean;
  ambiguousCasesRequireManualReview: boolean;
}

export interface FalsePositiveEvaluatorTargetCase {
  caseId: string;
  caseType: GoldSetEvaluatorReadyGateCase["caseType"];
  expectedCanonicalKey: string | null;
  reviewQueue: GoldSetReviewDecisionContractCase["reviewQueue"];
  evaluatorBucket: GoldSetEvaluatorReadinessBucket;
  safetyBucket: FalsePositiveEvaluatorSafetyBucket;
  expectedEvaluatorOutcome:
    | "candidate_allowed_after_review_only"
    | "barcode_blocked_until_live_proof_scope"
    | "must_remain_unmatched"
    | "manual_review_only";
  currentEvaluatorState: "not_run";
  autoMatchAllowed: false;
  falsePositiveAllowed: false;
  promotionAllowed: false;
  requiredPreconditions: string[];
  blockers: string[];
  readinessFlags: {
    targetDefinedForFutureEvaluator: false;
    mayClearEvaluatorGate: false;
    mayRunEvaluator: false;
    mayAutoAccept: false;
    mayActivateAliases: false;
    mayMatchRuntime: false;
    mayUseDatabase: false;
    mayPromoteLiveProof: false;
  };
}

export interface FalsePositiveEvaluatorTargetContractReport {
  artifactKind: "db_independent_false_positive_evaluator_target_contract";
  artifactVersion: "1.0";
  status: FalsePositiveEvaluatorTargetContractStatus;
  sourceReports: {
    evaluatorReadyGateContractStatus: GoldSetEvaluatorReadyGateContractReport["status"];
    reviewDecisionContractStatus: GoldSetReviewDecisionContractReport["status"];
    falsePositiveGateStatus: GoldSetEvaluatorReadyGateStatus | "missing";
    falsePositiveGateCurrentEvidenceCount: number;
  };
  aggregateReadiness: {
    mayClearEvaluatorGate: false;
    mayRunEvaluator: false;
    mayAcceptAutoMatches: false;
    mayPromoteEvaluatorReady: false;
    mayActivateAliases: false;
    mayRunRuntimeMatcher: false;
    mayUseDatabase: false;
    mayRunImport: false;
    mayRunOcr: false;
    mayUseApiOrFrontend: false;
    mayUseRailway: false;
    mayPromoteLiveProof: false;
  };
  targetPolicy: FalsePositiveEvaluatorTargetPolicy;
  totals: {
    cases: number;
    positiveAliasCases: number;
    barcodePositiveCases: number;
    negativeSafetyCases: number;
    ambiguousManualReviewCases: number;
    allowedFalsePositives: number;
    falsePositiveRateTarget: number;
    executedEvaluatorRuns: number;
    acceptedAutoMatches: number;
    promotionAllowed: number;
    requiredHumanGoldLabelDecisions: number;
    recordedHumanGoldLabelDecisions: number;
    requiredSourceReviewDecisions: number;
    recordedSourceReviewDecisions: number;
    falsePositiveGateBlocked: number;
    falsePositiveGateSatisfied: number;
  };
  cases: FalsePositiveEvaluatorTargetCase[];
  blockers: string[];
  invalidReasons: string[];
  exitPolicy: {
    expectedCurrentState: "blocked_valid_false_positive_evaluator_target_contract";
    exitCode: 0 | 1;
    failureReasons: string[];
  };
}

export type BarcodeScopeFinalizationBucket =
  | "two_store_non_live_candidate"
  | "partial_one_chain_needs_scope_decision"
  | "unresolved_placeholder_scope_blocked";

export type BarcodeScopeFinalizationDecisionState = "missing";

export type BarcodeScopeEvaluatorPreflightAction =
  | "await_human_source_receipt_import_and_false_positive_gates"
  | "collect_second_chain_evidence_or_explicit_scope_decision"
  | "keep_out_of_live_proof_until_source_or_scope_decision";

export interface BarcodeScopeFinalizationHandoffCase {
  caseId: string;
  canonicalKey: string;
  placeholderSourceItemCode: string;
  resolvedSourceItemCode: string | null;
  replacementStatus: SourceResolutionBarcodeReplacementStatus;
  sourceEvidenceStatus: BarcodeBlockerResolutionReport["cases"][number]["sourceEvidenceStatus"];
  crossChainEvidenceStatus: string;
  staticAliasCandidateStatus: BarcodeBlockerResolutionReport["cases"][number]["staticAliasCandidate"]["status"];
  scopeBucket: BarcodeScopeFinalizationBucket;
  finalScopeDecisionState: BarcodeScopeFinalizationDecisionState;
  evaluatorPreflightAction: BarcodeScopeEvaluatorPreflightAction;
  gateClearAllowed: false;
  downstreamCapabilityFlags: {
    mayClearBarcodeGate: false;
    mayPromoteEvaluatorReady: false;
    mayActivateAliases: false;
    mayRunRuntimeMatcher: false;
    mayUseDatabase: false;
    mayRunImport: false;
    mayRunOcr: false;
    mayUseApiOrFrontend: false;
    mayUseRailway: false;
    mayPromoteLiveProof: false;
  };
  nextRequiredEvidence: string[];
  blockers: string[];
}

export interface BarcodeScopeFinalizationHandoffReport {
  artifactKind: "db_independent_barcode_scope_finalization_handoff";
  artifactVersion: "1.0";
  status: BarcodeScopeFinalizationHandoffStatus;
  sourceReports: {
    barcodeBlockerResolutionStatus: BarcodeBlockerResolutionReport["status"];
    barcodeBlockerResolutionExpectedState: BarcodeBlockerResolutionReport["exitPolicy"]["expectedCurrentState"];
    barcodeBlockerResolutionExitCode: 0 | 1;
    barcodeBlockerResolutionFailureReasonCount: number;
  };
  aggregateReadiness: {
    mayClearBarcodeGate: false;
    mayPromoteEvaluatorReady: false;
    mayActivateAliases: false;
    mayRunRuntimeMatcher: false;
    mayUseDatabase: false;
    mayRunImport: false;
    mayRunOcr: false;
    mayUseApiOrFrontend: false;
    mayUseRailway: false;
    mayPromoteLiveProof: false;
  };
  totals: {
    barcodeCases: number;
    twoStoreNonLiveCandidates: number;
    partialOneChainCases: number;
    unresolvedCases: number;
    scopedOutCases: number;
    gateClearableCases: number;
    aliasActivationReady: number;
    runtimeMatchReady: number;
    evaluatorReady: number;
    liveProofReady: number;
  };
  unresolvedCaseIds: string[];
  cases: BarcodeScopeFinalizationHandoffCase[];
  blockers: string[];
  invalidReasons: string[];
  exitPolicy: {
    expectedCurrentState: "blocked_valid_barcode_scope_finalization_handoff";
    exitCode: 0 | 1;
    failureReasons: string[];
  };
}

export type BarcodeScopeSuccessorDisposition =
  | "keep_blocked_candidate_for_future_evaluator_preflight"
  | "requires_more_source_evidence_before_scope_decision"
  | "excluded_from_mvp_live_proof_until_replaced_or_scoped";

export type BarcodeScopeSuccessorLiveProofScope =
  | "candidate_blocked_not_live_proof_ready"
  | "not_in_mvp_live_proof_requires_more_evidence"
  | "excluded_from_mvp_live_proof";

export type BarcodeScopeSuccessorRequiredNextAction =
  | "await_human_source_receipt_import_and_false_positive_gates"
  | "collect_second_chain_evidence_or_future_human_scope_decision"
  | "keep_out_of_mvp_live_proof_until_source_replacement_or_scope_decision";

export interface BarcodeScopeSuccessorDecisionCase {
  caseId: string;
  canonicalKey: string;
  placeholderSourceItemCode: string;
  resolvedSourceItemCode: string | null;
  replacementStatus: SourceResolutionBarcodeReplacementStatus;
  scopeBucket: BarcodeScopeFinalizationBucket;
  successorDisposition: BarcodeScopeSuccessorDisposition;
  liveProofScope: BarcodeScopeSuccessorLiveProofScope;
  requiredNextAction: BarcodeScopeSuccessorRequiredNextAction;
  gateClearAllowed: false;
  downstreamCapabilityFlags: {
    mayClearBarcodeGate: false;
    mayPromoteEvaluatorReady: false;
    mayActivateAliases: false;
    mayRunRuntimeMatcher: false;
    mayUseDatabase: false;
    mayRunImport: false;
    mayRunOcr: false;
    mayUseApiOrFrontend: false;
    mayUseRailway: false;
    mayPromoteLiveProof: false;
  };
  nextRequiredEvidence: string[];
  blockers: string[];
}

export interface BarcodeScopeSuccessorDecisionReport {
  artifactKind: "db_independent_barcode_scope_successor_decision";
  artifactVersion: "1.0";
  status: BarcodeScopeSuccessorDecisionStatus;
  sourceReports: {
    barcodeScopeFinalizationStatus: BarcodeScopeFinalizationHandoffReport["status"];
    barcodeScopeFinalizationExpectedState: BarcodeScopeFinalizationHandoffReport["exitPolicy"]["expectedCurrentState"];
    barcodeScopeFinalizationExitCode: 0 | 1;
    barcodeScopeFinalizationFailureReasonCount: number;
  };
  aggregateReadiness: {
    mayClearBarcodeGate: false;
    mayPromoteEvaluatorReady: false;
    mayActivateAliases: false;
    mayRunRuntimeMatcher: false;
    mayUseDatabase: false;
    mayRunImport: false;
    mayRunOcr: false;
    mayUseApiOrFrontend: false;
    mayUseRailway: false;
    mayPromoteLiveProof: false;
  };
  totals: {
    barcodeCases: number;
    keptBlockedCandidateCases: number;
    requiresMoreEvidenceCases: number;
    excludedFromMvpLiveProofCases: number;
    gateClearableCases: number;
    aliasActivationReady: number;
    runtimeMatchReady: number;
    evaluatorReady: number;
    liveProofReady: number;
  };
  keptBlockedCandidateCaseIds: string[];
  requiresMoreEvidenceCaseIds: string[];
  excludedFromMvpLiveProofCaseIds: string[];
  cases: BarcodeScopeSuccessorDecisionCase[];
  blockers: string[];
  invalidReasons: string[];
  exitPolicy: {
    expectedCurrentState: "blocked_valid_barcode_scope_successor_decision";
    exitCode: 0 | 1;
    failureReasons: string[];
  };
}

export type BarcodeBlockerMvpScopeDisposition =
  | "keep_blocked_candidate_not_live_proof_ready"
  | "exclude_from_mvp_live_proof_until_second_chain_evidence_or_scope_decision"
  | "exclude_from_mvp_live_proof_until_replacement_or_scope_decision";

export type BarcodeBlockerMvpScopeUse =
  | "blocked_candidate_only_not_live_proof_ready"
  | "excluded_from_current_mvp_live_proof";

export type BarcodeBlockerMvpRequiredNextAction =
  | "await_receipt_import_false_positive_and_evaluator_preflight"
  | "collect_second_chain_evidence_or_future_human_scope_decision"
  | "keep_out_of_mvp_live_proof_until_source_replacement_or_scope_decision";

export interface BarcodeBlockerMvpScopeDecisionCase {
  caseId: string;
  canonicalKey: string;
  placeholderSourceItemCode: string;
  resolvedSourceItemCode: string | null;
  successorDisposition: BarcodeScopeSuccessorDisposition;
  mvpScopeDisposition: BarcodeBlockerMvpScopeDisposition;
  mvpProofUse: BarcodeBlockerMvpScopeUse;
  requiredNextAction: BarcodeBlockerMvpRequiredNextAction;
  gateClearAllowed: false;
  downstreamCapabilityFlags: {
    mayClearBarcodeGate: false;
    mayPromoteEvaluatorReady: false;
    mayActivateAliases: false;
    mayRunRuntimeMatcher: false;
    mayUseDatabase: false;
    mayRunImport: false;
    mayRunOcr: false;
    mayUseApiOrFrontend: false;
    mayUseRailway: false;
    mayPromoteLiveProof: false;
  };
  blockers: string[];
}

export interface BarcodeBlockerMvpScopeDecisionReport {
  artifactKind: "db_independent_barcode_blocker_mvp_scope_decision";
  artifactVersion: "1.0";
  status: BarcodeBlockerMvpScopeDecisionStatus;
  sourceReports: {
    barcodeScopeSuccessorStatus: BarcodeScopeSuccessorDecisionReport["status"];
    barcodeScopeSuccessorExpectedState: BarcodeScopeSuccessorDecisionReport["exitPolicy"]["expectedCurrentState"];
    barcodeScopeSuccessorExitCode: 0 | 1;
    barcodeScopeSuccessorFailureReasonCount: number;
  };
  aggregateReadiness: {
    barcodeMvpScopeRecorded: boolean;
    mayClearBarcodeGate: false;
    mayPromoteEvaluatorReady: false;
    mayActivateAliases: false;
    mayRunRuntimeMatcher: false;
    mayUseDatabase: false;
    mayRunImport: false;
    mayRunOcr: false;
    mayUseApiOrFrontend: false;
    mayUseRailway: false;
    mayPromoteLiveProof: false;
  };
  totals: {
    barcodeCases: number;
    blockedCandidateCases: number;
    partialOneChainExcludedCases: number;
    unresolvedExcludedCases: number;
    excludedFromCurrentMvpLiveProofCases: number;
    mvpLiveProofIncludedCases: 0;
    gateClearableCases: number;
    aliasActivationReady: number;
    runtimeMatchReady: number;
    evaluatorReady: number;
    liveProofReady: number;
  };
  blockedCandidateCaseIds: string[];
  partialOneChainExcludedCaseIds: string[];
  unresolvedExcludedCaseIds: string[];
  cases: BarcodeBlockerMvpScopeDecisionCase[];
  blockers: string[];
  invalidReasons: string[];
  exitPolicy: {
    expectedCurrentState: "blocked_valid_barcode_blocker_mvp_scope_decision";
    exitCode: 0 | 1;
    failureReasons: string[];
  };
}

export interface StaticBackendMvpReadinessReport {
  status: StaticBackendMvpReadinessStatus;
  components: {
    sourceOfTruth: SourceOfTruthComponentSummary;
    goldSetStaticCoverage: GoldSetStaticCoverageComponentSummary;
    receiptLineFixtures: ReceiptLineFixturesComponentSummary;
    seedImportDryRun: SeedImportDryRunComponentSummary;
    receiptInputContract: ReceiptInputContractReadinessReport;
    decisionIntake: GoldSetDecisionIntakeArtifactReport;
    humanGoldSetReviewIntake: HumanGoldSetReviewIntakeReport;
    falsePositiveTarget: FalsePositiveEvaluatorTargetContractReport;
    barcodeScopeFinalization: BarcodeScopeFinalizationHandoffReport;
    barcodeScopeSuccessorDecision: BarcodeScopeSuccessorDecisionReport;
  };
  aggregateReadiness: {
    maySeedDb: false;
    mayRunImportScript: false;
    mayActivateAliases: false;
    mayMatchRuntime: false;
    mayEvaluateRuntime: false;
    mayUseReceiptFixturesForMatching: false;
    mayUseReceiptFixturesForOcrBenchmark: false;
    mayUpdateSourceResolution: false;
    mayPromoteLiveProof: false;
  };
  aggregateCounts: {
    canonicalProducts: number;
    sourceProductRows: number;
    inactiveBarcodeAliasCandidates: number;
    goldSetCases: number;
    goldSetPositiveAndBarcodeCases: number;
    goldSetCoveredStaticPositives: number;
    receiptFixtureReceipts: number;
    receiptFixtureLines: number;
    receiptFixtureLineReceipts: number;
    receiptFixtureTotalOnlyReceipts: number;
    receiptFixtureArithmeticPasses: number;
    receiptFixtureArithmeticFailures: number;
    seedImportDryRunChains: number;
    seedImportDryRunStores: number;
    seedImportDryRunCanonicalProducts: number;
    seedImportDryRunSourceProducts: number;
    seedImportDryRunInactiveProductAliases: number;
    seedImportDryRunStorePrices: number;
    receiptInputOfficialPlaceholders: number;
    receiptInputMissingOfficialInputs: number;
    receiptInputSurrogateReceipts: number;
    receiptInputSurrogateLineLevelReceipts: number;
    receiptInputSurrogateTotalOnlyReceipts: number;
    receiptInputSourceResolutionRows: number;
    receiptInputSourceResolutionMissingRows: number;
    decisionIntakeCases: number;
    decisionIntakeMissingHumanGoldLabelDecisions: number;
    decisionIntakeRecordedHumanGoldLabelDecisions: number;
    decisionIntakeMissingSourceReviewDecisions: number;
    decisionIntakeRecordedSourceReviewDecisions: number;
    decisionIntakeAcceptedHumanGoldLabelDecisions: number;
    decisionIntakeAcceptedSourceReviewDecisions: number;
    decisionIntakePromotionAllowed: number;
    humanReviewGoldSetCases: number;
    humanReviewDecisions: number;
    humanReviewRecordedGoldLabelDecisions: number;
    humanReviewMissingGoldLabelDecisions: number;
    humanReviewRecordedSourceReviewDecisions: number;
    humanReviewNullSourceReviewDecisions: number;
    humanReviewOpenQuestions: number;
    humanReviewPositiveAliasApproved: number;
    humanReviewBarcodePositiveApprovedKeepBlocked: number;
    humanReviewNegativeNearMissConfirmedNoAutoMatch: number;
    humanReviewAmbiguousKeptReviewRequired: number;
    humanReviewPromotionAllowed: number;
    falsePositiveTargetCases: number;
    falsePositiveTargetAllowedFalsePositives: number;
    falsePositiveTargetExecutedEvaluatorRuns: number;
    falsePositiveTargetAcceptedAutoMatches: number;
    falsePositiveTargetGateSatisfied: number;
    barcodeScopeCases: number;
    barcodeScopeTwoStoreNonLiveCandidates: number;
    barcodeScopePartialOneChainCases: number;
    barcodeScopeUnresolvedCases: number;
    barcodeScopeGateClearableCases: number;
    barcodeScopeAliasActivationReady: number;
    barcodeScopeRuntimeMatchReady: number;
    barcodeScopeEvaluatorReady: number;
    barcodeScopeLiveProofReady: number;
    barcodeScopeSuccessorCases: number;
    barcodeScopeSuccessorKeptBlockedCandidateCases: number;
    barcodeScopeSuccessorRequiresMoreEvidenceCases: number;
    barcodeScopeSuccessorExcludedFromMvpLiveProofCases: number;
    barcodeScopeSuccessorGateClearableCases: number;
    barcodeScopeSuccessorAliasActivationReady: number;
    barcodeScopeSuccessorRuntimeMatchReady: number;
    barcodeScopeSuccessorEvaluatorReady: number;
    barcodeScopeSuccessorLiveProofReady: number;
  };
  blockers: string[];
  invalidReasons: string[];
  exitPolicy: {
    expectedCurrentState: "blocked_valid_static_backend_mvp_readiness";
    exitCode: 0 | 1;
    failureReasons: string[];
  };
}
