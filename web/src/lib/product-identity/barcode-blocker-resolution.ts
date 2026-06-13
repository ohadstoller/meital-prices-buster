import type { GoldSetArtifact, GoldSetCase } from "./gold-set-evaluator";
import {
  evaluateStaticSourceOfTruthReadiness,
  inspectInactiveBarcodeAliasCandidate,
  type StaticBarcodeAliasInspectionResult,
  type StaticSourceOfTruthIndex,
} from "./source-of-truth-evaluator";

export type SourceResolutionBarcodeReplacementStatus =
  | "resolved_from_accepted_source_evidence_non_live"
  | "partially_resolved_one_chain_non_live"
  | "unresolved_variant_ambiguity_keep_placeholder"
  | "unresolved_no_accepted_row_keep_placeholder";

export interface SourceResolutionBarcodeEvidenceRow {
  store_ref: string;
  chain_key: string;
  source_candidate_id: string;
  source_row_ref: string;
  source_item_code: string;
  barcode_kind: string;
  source_item_name: string;
  identity_field_status: "accepted" | "insufficient" | "conflict";
  evidence_role:
    | "accepted_supporting"
    | "insufficient_same_code"
    | "insufficient_review_needed"
    | "rejected_conflict";
  evidence_notes: string;
}

export interface SourceResolutionBarcodeReplacement {
  case_id: string;
  placeholder_source_item_code: string;
  canonical_key: string;
  expected_barcode_kind: string;
  resolved_source_item_code: string | null;
  resolved_barcode_kind: string;
  replacement_status: SourceResolutionBarcodeReplacementStatus;
  evidence_rows: SourceResolutionBarcodeEvidenceRow[];
  cross_chain_evidence_status: string;
  supporting_fields_match: boolean;
  supporting_field_mismatches: string[];
  live_proof_allowed: false;
  source_evidence_status:
    | "accepted_source_item_code"
    | "partial_accepted_source_item_code"
    | "unresolved_insufficient_or_conflict";
  notes: string;
}

export interface SourceResolutionEvidenceArtifact {
  artifact_version: "1.3";
  generated_at: string;
  scope_status: "partial_source_evidence_collected";
  barcode_replacements: SourceResolutionBarcodeReplacement[];
  validation_summary: {
    overall_status: string;
    handoff_readiness: string;
    allowed_next_steps: string[];
    blocked_next_steps: string[];
  };
}

export type BarcodeBlockerResolutionStatus =
  | "blocked_barcode_blocker_resolution"
  | "invalid_barcode_blocker_resolution";

export interface BarcodeBlockerResolutionCase {
  caseId: string;
  canonicalKey: string;
  placeholderSourceItemCode: string;
  resolvedSourceItemCode: string | null;
  replacementStatus: SourceResolutionBarcodeReplacementStatus;
  sourceEvidenceStatus: SourceResolutionBarcodeReplacement["source_evidence_status"];
  crossChainEvidenceStatus: string;
  supportingFieldsMatch: boolean;
  supportingFieldMismatches: string[];
  evidenceRowRefs: string[];
  evidenceRows: SourceResolutionBarcodeEvidenceRow[];
  goldSetBlockers: string[];
  staticAliasCandidate: BarcodeBlockerAliasCandidateEvidence;
  nextRequiredEvidence: string[];
  liveProofAllowed: false;
  aliasActivationAllowed: false;
  runtimeMatchAllowed: false;
  evaluatorPromotionAllowed: false;
}

export interface BarcodeBlockerAliasCandidateEvidence {
  status:
    | "inactive_alias_present"
    | "inactive_alias_missing"
    | "inactive_alias_not_applicable";
  canonicalKey: string | null;
  supportingStoreRefs: string[];
  activationBlockers: string[];
  mayActivate: false;
  mayAutoAccept: false;
  mayMatchRuntime: false;
  mayPromoteLiveProof: false;
  missingReason: string | null;
}

export interface BarcodeBlockerResolutionReport {
  status: BarcodeBlockerResolutionStatus;
  artifactVersion: "1.0";
  sourceReports: {
    sourceResolutionArtifactVersion: SourceResolutionEvidenceArtifact["artifact_version"];
    sourceResolutionScopeStatus: SourceResolutionEvidenceArtifact["scope_status"];
    sourceResolutionHandoffReadiness: string;
    goldSetStatus: GoldSetArtifact["status"];
    staticSourceOfTruthStatus: ReturnType<typeof evaluateStaticSourceOfTruthReadiness>["status"];
    staticSourceOfTruthIntegrityFailures: string[];
  };
  dataOwnership: {
    barcodeReplacementTruth: "mvp_source_resolution_evidence_v1_3";
    goldSetTruth: "mvp_gold_set_draft";
    aliasReadinessTruth: "static_source_of_truth_index";
  };
  capabilityFlags: {
    mayActivateAliases: false;
    mayMatchRuntime: false;
    mayPromoteGoldSet: false;
    mayPromoteLiveProof: false;
    maySeedDb: false;
    mayRunImport: false;
    mayRunOcr: false;
    mayUseApiOrFrontend: false;
    mayUseRailway: false;
  };
  totals: {
    barcodeCases: number;
    resolvedFromAcceptedSourceEvidenceNonLive: number;
    partiallyResolvedOneChainNonLive: number;
    unresolvedPlaceholders: number;
    liveProofAllowed: 0;
    aliasActivationReady: 0;
    runtimeMatchReady: 0;
    evaluatorReady: 0;
  };
  cases: BarcodeBlockerResolutionCase[];
  blockers: string[];
  exitPolicy: {
    expectedCurrentState: "blocked_valid_barcode_blocker_resolution";
    exitCode: 0 | 1;
    failureReasons: string[];
  };
}

export interface BarcodeBlockerResolutionInputs {
  sourceResolutionEvidence: SourceResolutionEvidenceArtifact;
  goldSet: GoldSetArtifact;
  sourceOfTruthIndex: StaticSourceOfTruthIndex;
}

const EXPECTED_BARCODE_CASE_COUNT = 8;
const BLOCKED_CAPABILITY_FLAGS = {
  mayActivateAliases: false,
  mayMatchRuntime: false,
  mayPromoteGoldSet: false,
  mayPromoteLiveProof: false,
  maySeedDb: false,
  mayRunImport: false,
  mayRunOcr: false,
  mayUseApiOrFrontend: false,
  mayUseRailway: false,
} as const;

export function buildBarcodeBlockerResolutionReport(
  inputs: BarcodeBlockerResolutionInputs,
): BarcodeBlockerResolutionReport {
  const { sourceResolutionEvidence, goldSet, sourceOfTruthIndex } = inputs;
  const staticSourceTruthReport =
    evaluateStaticSourceOfTruthReadiness(sourceOfTruthIndex);
  const failureReasons: string[] = [];
  const replacements = sourceResolutionEvidence.barcode_replacements;
  const goldBarcodeCases = goldSet.cases.filter(
    (goldCase) => goldCase.case_type === "barcode_positive",
  );
  const replacementIds = collectUniqueIds(
    replacements.map((replacement) => replacement.case_id),
    "source_resolution_barcode_replacements",
    failureReasons,
  );
  const goldIds = collectUniqueIds(
    goldBarcodeCases.map((goldCase) => goldCase.case_id),
    "gold_set_barcode_positive_cases",
    failureReasons,
  );
  const goldByCaseId = new Map(goldBarcodeCases.map((goldCase) => [goldCase.case_id, goldCase]));
  const cases = replacements
    .slice()
    .sort((left, right) => left.case_id.localeCompare(right.case_id))
    .map((replacement) =>
      buildBarcodeBlockerResolutionCase(replacement, goldByCaseId.get(replacement.case_id), {
        sourceOfTruthIndex,
        failureReasons,
      }),
    );

  validateArtifactHeaders(sourceResolutionEvidence, goldSet, failureReasons);
  validateCaseSets(replacementIds, goldIds, failureReasons);
  validateTotals(replacements, goldBarcodeCases, cases, staticSourceTruthReport, failureReasons);

  const totals = summarizeCases(cases);
  const status =
    failureReasons.length > 0
      ? "invalid_barcode_blocker_resolution"
      : "blocked_barcode_blocker_resolution";

  return {
    status,
    artifactVersion: "1.0",
    sourceReports: {
      sourceResolutionArtifactVersion: sourceResolutionEvidence.artifact_version,
      sourceResolutionScopeStatus: sourceResolutionEvidence.scope_status,
      sourceResolutionHandoffReadiness:
        sourceResolutionEvidence.validation_summary.handoff_readiness,
      goldSetStatus: goldSet.status,
      staticSourceOfTruthStatus: staticSourceTruthReport.status,
      staticSourceOfTruthIntegrityFailures: [...sourceOfTruthIndex.integrityFailures],
    },
    dataOwnership: {
      barcodeReplacementTruth: "mvp_source_resolution_evidence_v1_3",
      goldSetTruth: "mvp_gold_set_draft",
      aliasReadinessTruth: "static_source_of_truth_index",
    },
    capabilityFlags: { ...BLOCKED_CAPABILITY_FLAGS },
    totals,
    cases,
    blockers: [
      "barcode_replacements_partially_unresolved",
      "receipt_inputs_missing",
      "gold_set_review_pending",
      "seed_import_not_implemented",
      "alias_activation_not_reviewed",
      "evaluator_live_proof_pending",
    ],
    exitPolicy: {
      expectedCurrentState: "blocked_valid_barcode_blocker_resolution",
      exitCode: failureReasons.length > 0 ? 1 : 0,
      failureReasons,
    },
  };
}

function buildBarcodeBlockerResolutionCase(
  replacement: SourceResolutionBarcodeReplacement,
  goldCase: GoldSetCase | undefined,
  context: {
    sourceOfTruthIndex: StaticSourceOfTruthIndex;
    failureReasons: string[];
  },
): BarcodeBlockerResolutionCase {
  const evidenceRows = extractEvidenceRows(replacement);
  const supportingFieldMismatches = extractSupportingFieldMismatches(replacement);
  const evidenceRowRefs = evidenceRows.map((row) => row.source_row_ref);
  const aliasEvidence = inspectResolvedAliasCandidate(
    replacement,
    context.sourceOfTruthIndex,
    context.failureReasons,
  );
  const nextRequiredEvidence = nextEvidenceForReplacement(replacement);

  validateReplacementShape(replacement, context.failureReasons);
  validateGoldSetCoherence(replacement, goldCase, evidenceRowRefs, context.failureReasons);

  return {
    caseId: replacement.case_id,
    canonicalKey: replacement.canonical_key,
    placeholderSourceItemCode: replacement.placeholder_source_item_code,
    resolvedSourceItemCode: replacement.resolved_source_item_code,
    replacementStatus: replacement.replacement_status,
    sourceEvidenceStatus: replacement.source_evidence_status,
    crossChainEvidenceStatus: replacement.cross_chain_evidence_status,
    supportingFieldsMatch: replacement.supporting_fields_match,
    supportingFieldMismatches: [...supportingFieldMismatches],
    evidenceRowRefs,
    evidenceRows: evidenceRows.map((row) => ({ ...row })),
    goldSetBlockers: goldCase ? [...goldCase.blockers] : [],
    staticAliasCandidate: aliasEvidence,
    nextRequiredEvidence,
    liveProofAllowed: false,
    aliasActivationAllowed: false,
    runtimeMatchAllowed: false,
    evaluatorPromotionAllowed: false,
  };
}

function inspectResolvedAliasCandidate(
  replacement: SourceResolutionBarcodeReplacement,
  index: StaticSourceOfTruthIndex,
  failureReasons: string[],
): BarcodeBlockerAliasCandidateEvidence {
  if (!replacement.resolved_source_item_code) {
    return {
      status: "inactive_alias_not_applicable",
      canonicalKey: null,
      supportingStoreRefs: [],
      activationBlockers: [],
      mayActivate: false,
      mayAutoAccept: false,
      mayMatchRuntime: false,
      mayPromoteLiveProof: false,
      missingReason: "barcode_placeholder_unresolved",
    };
  }

  const inspection = inspectInactiveBarcodeAliasCandidate(
    index,
    replacement.resolved_source_item_code,
  );

  if (inspection.status !== "found") {
    return missingAliasEvidence(inspection);
  }

  if (inspection.canonicalProduct.canonical_key !== replacement.canonical_key) {
    failureReasons.push(`static_alias_canonical_mismatch:${replacement.case_id}`);
  }

  return {
    status: "inactive_alias_present",
    canonicalKey: inspection.canonicalProduct.canonical_key,
    supportingStoreRefs: [...inspection.aliasCandidate.supporting_store_refs],
    activationBlockers: [...inspection.blockedReasons],
    mayActivate: false,
    mayAutoAccept: false,
    mayMatchRuntime: false,
    mayPromoteLiveProof: false,
    missingReason: null,
  };
}

function missingAliasEvidence(
  inspection: Exclude<StaticBarcodeAliasInspectionResult, { status: "found" }>,
): BarcodeBlockerAliasCandidateEvidence {
  return {
    status: "inactive_alias_missing",
    canonicalKey: null,
    supportingStoreRefs: [],
    activationBlockers: [],
    mayActivate: false,
    mayAutoAccept: false,
    mayMatchRuntime: false,
    mayPromoteLiveProof: false,
    missingReason: inspection.reason,
  };
}

function validateArtifactHeaders(
  sourceResolutionEvidence: SourceResolutionEvidenceArtifact,
  goldSet: GoldSetArtifact,
  failureReasons: string[],
): void {
  if (
    sourceResolutionEvidence.validation_summary.handoff_readiness !==
    "blocked_pending_product_barcode_receipt_gold_evidence"
  ) {
    failureReasons.push("source_resolution_handoff_readiness_drift");
  }

  if (goldSet.status !== "draft_review_required") {
    failureReasons.push("gold_set_status_drift");
  }
}

function validateCaseSets(
  replacementIds: Set<string>,
  goldIds: Set<string>,
  failureReasons: string[],
): void {
  for (const caseId of replacementIds) {
    if (!goldIds.has(caseId)) {
      failureReasons.push(`source_case_missing_from_gold_set:${caseId}`);
    }
  }

  for (const caseId of goldIds) {
    if (!replacementIds.has(caseId)) {
      failureReasons.push(`gold_case_missing_from_source_resolution:${caseId}`);
    }
  }
}

function validateTotals(
  replacements: SourceResolutionBarcodeReplacement[],
  goldBarcodeCases: GoldSetCase[],
  cases: BarcodeBlockerResolutionCase[],
  staticSourceTruthReport: ReturnType<typeof evaluateStaticSourceOfTruthReadiness>,
  failureReasons: string[],
): void {
  if (replacements.length !== EXPECTED_BARCODE_CASE_COUNT) {
    failureReasons.push(`barcode_replacement_count_drift:${replacements.length}`);
  }

  if (goldBarcodeCases.length !== EXPECTED_BARCODE_CASE_COUNT) {
    failureReasons.push(`gold_barcode_case_count_drift:${goldBarcodeCases.length}`);
  }

  if (staticSourceTruthReport.status !== "blocked_static_fixture_scaffold") {
    failureReasons.push("static_source_truth_invalid");
  }

  const totals = summarizeCases(cases);

  if (totals.resolvedFromAcceptedSourceEvidenceNonLive !== 3) {
    failureReasons.push(
      `resolved_barcode_count_drift:${totals.resolvedFromAcceptedSourceEvidenceNonLive}`,
    );
  }

  if (totals.partiallyResolvedOneChainNonLive !== 3) {
    failureReasons.push(
      `partial_barcode_count_drift:${totals.partiallyResolvedOneChainNonLive}`,
    );
  }

  if (totals.unresolvedPlaceholders !== 2) {
    failureReasons.push(`unresolved_barcode_count_drift:${totals.unresolvedPlaceholders}`);
  }

  if (
    totals.liveProofAllowed !== 0 ||
    totals.aliasActivationReady !== 0 ||
    totals.runtimeMatchReady !== 0 ||
    totals.evaluatorReady !== 0
  ) {
    failureReasons.push("barcode_capability_totals_promoted");
  }
}

function validateReplacementShape(
  replacement: SourceResolutionBarcodeReplacement,
  failureReasons: string[],
): void {
  const evidenceRows = extractEvidenceRows(replacement);
  const supportingFieldMismatches = extractSupportingFieldMismatches(replacement);

  if (replacement.live_proof_allowed !== false) {
    failureReasons.push(`source_live_proof_promoted:${replacement.case_id}`);
  }

  if (!Array.isArray((replacement as { evidence_rows?: unknown }).evidence_rows)) {
    failureReasons.push(`source_replacement_evidence_rows_invalid:${replacement.case_id}`);
  } else if (evidenceRows.length !== replacement.evidence_rows.length) {
    failureReasons.push(`source_replacement_evidence_row_shape_invalid:${replacement.case_id}`);
  } else if (evidenceRows.length === 0) {
    failureReasons.push(`source_replacement_evidence_rows_empty:${replacement.case_id}`);
  }

  if (
    !Array.isArray(
      (replacement as { supporting_field_mismatches?: unknown }).supporting_field_mismatches,
    ) ||
    supportingFieldMismatches.length !== replacement.supporting_field_mismatches.length
  ) {
    failureReasons.push(
      `source_replacement_supporting_mismatches_invalid:${replacement.case_id}`,
    );
  }

  validateBaseEvidenceRows(replacement, evidenceRows, failureReasons);

  switch (replacement.replacement_status) {
    case "resolved_from_accepted_source_evidence_non_live":
      validateResolvedReplacement(replacement, evidenceRows, failureReasons);
      break;
    case "partially_resolved_one_chain_non_live":
      validatePartialReplacement(
        replacement,
        evidenceRows,
        supportingFieldMismatches,
        failureReasons,
      );
      break;
    case "unresolved_variant_ambiguity_keep_placeholder":
    case "unresolved_no_accepted_row_keep_placeholder":
      validateUnresolvedReplacement(replacement, evidenceRows, failureReasons);
      break;
  }
}

function validateResolvedReplacement(
  replacement: SourceResolutionBarcodeReplacement,
  evidenceRows: SourceResolutionBarcodeEvidenceRow[],
  failureReasons: string[],
): void {
  if (!replacement.resolved_source_item_code) {
    failureReasons.push(`resolved_barcode_missing_code:${replacement.case_id}`);
  }

  if (replacement.resolved_source_item_code === replacement.placeholder_source_item_code) {
    failureReasons.push(`resolved_barcode_conflates_placeholder:${replacement.case_id}`);
  }

  if (replacement.source_evidence_status !== "accepted_source_item_code") {
    failureReasons.push(`resolved_barcode_source_status_drift:${replacement.case_id}`);
  }

  if (
    replacement.cross_chain_evidence_status !== "accepted_both_same_code" ||
    replacement.supporting_fields_match !== true
  ) {
    failureReasons.push(`resolved_barcode_cross_chain_drift:${replacement.case_id}`);
  }

  const acceptedRows = evidenceRows.filter((row, index) =>
    validateAcceptedResolvedEvidenceRow(replacement, row, index, failureReasons),
  );

  if (acceptedRows.length < 2) {
    failureReasons.push(`resolved_barcode_requires_two_accepted_rows:${replacement.case_id}`);
  }

  if (new Set(acceptedRows.map((row) => row.chain_key)).size < 2) {
    failureReasons.push(`resolved_barcode_requires_two_chains:${replacement.case_id}`);
  }

  if (new Set(acceptedRows.map((row) => row.store_ref)).size < 2) {
    failureReasons.push(`resolved_barcode_requires_two_stores:${replacement.case_id}`);
  }
}

function validatePartialReplacement(
  replacement: SourceResolutionBarcodeReplacement,
  evidenceRows: SourceResolutionBarcodeEvidenceRow[],
  supportingFieldMismatches: string[],
  failureReasons: string[],
): void {
  if (!replacement.resolved_source_item_code) {
    failureReasons.push(`partial_barcode_missing_code:${replacement.case_id}`);
  }

  if (replacement.resolved_source_item_code === replacement.placeholder_source_item_code) {
    failureReasons.push(`partial_barcode_conflates_placeholder:${replacement.case_id}`);
  }

  if (replacement.source_evidence_status !== "partial_accepted_source_item_code") {
    failureReasons.push(`partial_barcode_source_status_drift:${replacement.case_id}`);
  }

  if (replacement.supporting_fields_match !== false) {
    failureReasons.push(`partial_barcode_supporting_fields_promoted:${replacement.case_id}`);
  }

  const acceptedRows = evidenceRows.filter((row, index) =>
    validateAcceptedResolvedEvidenceRow(replacement, row, index, failureReasons, {
      onlyMatchingAcceptedRows: true,
    }),
  );
  const blockerRows = evidenceRows.filter(isExplicitPartialBlockerRow);

  if (acceptedRows.length < 1) {
    failureReasons.push(`partial_barcode_requires_accepted_row:${replacement.case_id}`);
  }

  if (blockerRows.length < 1) {
    failureReasons.push(`partial_barcode_requires_blocker_evidence:${replacement.case_id}`);
  }

  if (supportingFieldMismatches.length < 1) {
    failureReasons.push(`partial_barcode_requires_supporting_mismatch:${replacement.case_id}`);
  }
}

function validateUnresolvedReplacement(
  replacement: SourceResolutionBarcodeReplacement,
  evidenceRows: SourceResolutionBarcodeEvidenceRow[],
  failureReasons: string[],
): void {
  if (replacement.resolved_source_item_code !== null) {
    failureReasons.push(`unresolved_barcode_has_code:${replacement.case_id}`);
  }

  if (replacement.source_evidence_status !== "unresolved_insufficient_or_conflict") {
    failureReasons.push(`unresolved_barcode_source_status_drift:${replacement.case_id}`);
  }

  if (replacement.supporting_fields_match !== false) {
    failureReasons.push(`unresolved_barcode_supporting_fields_promoted:${replacement.case_id}`);
  }

  if (evidenceRows.some(isAcceptedSupportingRow)) {
    failureReasons.push(`unresolved_barcode_has_accepted_supporting_row:${replacement.case_id}`);
  }
}

function validateGoldSetCoherence(
  replacement: SourceResolutionBarcodeReplacement,
  goldCase: GoldSetCase | undefined,
  evidenceRowRefs: string[],
  failureReasons: string[],
): void {
  if (!goldCase) {
    return;
  }

  const evidence = goldCase.barcode_evidence;

  if (goldCase.expected_canonical_key !== replacement.canonical_key) {
    failureReasons.push(`gold_set_canonical_mismatch:${replacement.case_id}`);
  }

  if (goldCase.source_item_code !== replacement.placeholder_source_item_code) {
    failureReasons.push(`gold_set_placeholder_mismatch:${replacement.case_id}`);
  }

  if (
    goldCase.ready_for_evaluator !== false ||
    goldCase.ready_for_live_proof !== false ||
    goldCase.auto_accept_allowed !== false
  ) {
    failureReasons.push(`gold_set_promoted_flags:${replacement.case_id}`);
  }

  if (!goldCase.review_required) {
    failureReasons.push(`gold_set_review_not_required:${replacement.case_id}`);
  }

  if (!evidence) {
    failureReasons.push(`gold_set_barcode_evidence_missing:${replacement.case_id}`);
    return;
  }

  if (evidence.placeholder_source_item_code !== replacement.placeholder_source_item_code) {
    failureReasons.push(`gold_set_evidence_placeholder_mismatch:${replacement.case_id}`);
  }

  if (evidence.resolved_source_item_code !== replacement.resolved_source_item_code) {
    failureReasons.push(`gold_set_evidence_resolved_code_mismatch:${replacement.case_id}`);
  }

  if (evidence.replacement_status !== replacement.replacement_status) {
    failureReasons.push(`gold_set_evidence_replacement_status_mismatch:${replacement.case_id}`);
  }

  if (evidence.cross_chain_evidence_status !== replacement.cross_chain_evidence_status) {
    failureReasons.push(`gold_set_evidence_cross_chain_status_mismatch:${replacement.case_id}`);
  }

  if (evidence.supporting_fields_match !== replacement.supporting_fields_match) {
    failureReasons.push(`gold_set_evidence_supporting_fields_mismatch:${replacement.case_id}`);
  }

  if (evidence.live_proof_allowed !== false) {
    failureReasons.push(`gold_set_evidence_live_proof_promoted:${replacement.case_id}`);
  }

  if (evidence.source_evidence_status_from_v1_3 !== replacement.source_evidence_status) {
    failureReasons.push(`gold_set_evidence_source_status_mismatch:${replacement.case_id}`);
  }

  if (!sameStringArray(evidence.evidence_row_refs ?? [], evidenceRowRefs)) {
    failureReasons.push(`gold_set_evidence_row_refs_mismatch:${replacement.case_id}`);
  }
}

function summarizeCases(cases: BarcodeBlockerResolutionCase[]): BarcodeBlockerResolutionReport["totals"] {
  return {
    barcodeCases: cases.length,
    resolvedFromAcceptedSourceEvidenceNonLive: cases.filter(
      (row) => row.replacementStatus === "resolved_from_accepted_source_evidence_non_live",
    ).length,
    partiallyResolvedOneChainNonLive: cases.filter(
      (row) => row.replacementStatus === "partially_resolved_one_chain_non_live",
    ).length,
    unresolvedPlaceholders: cases.filter(
      (row) =>
        row.replacementStatus === "unresolved_variant_ambiguity_keep_placeholder" ||
        row.replacementStatus === "unresolved_no_accepted_row_keep_placeholder",
    ).length,
    liveProofAllowed: 0,
    aliasActivationReady: 0,
    runtimeMatchReady: 0,
    evaluatorReady: 0,
  };
}

function nextEvidenceForReplacement(
  replacement: SourceResolutionBarcodeReplacement,
): string[] {
  switch (replacement.replacement_status) {
    case "resolved_from_accepted_source_evidence_non_live":
      return [
        "human_review_gold_label",
        "import_inactive_alias_candidate",
        "receipt_input_overlap",
        "evaluator_false_positive_gate",
        "live_proof_after_import",
      ];
    case "partially_resolved_one_chain_non_live":
      return [
        "second_chain_accepted_source_row_or_explicit_scope_decision",
        "human_review_gold_label",
        "receipt_input_overlap",
        "evaluator_false_positive_gate",
      ];
    case "unresolved_variant_ambiguity_keep_placeholder":
      return [
        "variant_decision_or_scope_exclusion",
        "accepted_source_row_for_selected_variant",
        "human_review_gold_label",
      ];
    case "unresolved_no_accepted_row_keep_placeholder":
      return [
        "accepted_source_row_or_scope_exclusion",
        "quantity_field_review",
        "human_review_gold_label",
      ];
  }
}

function collectUniqueIds(
  caseIds: string[],
  label: string,
  failureReasons: string[],
): Set<string> {
  const seen = new Set<string>();

  for (const caseId of caseIds) {
    if (seen.has(caseId)) {
      failureReasons.push(`duplicate_${label}:${caseId}`);
    }

    seen.add(caseId);
  }

  return seen;
}

function sameStringArray(left: string[], right: string[]): boolean {
  if (left.length !== right.length) {
    return false;
  }

  return left.every((value, index) => value === right[index]);
}

function extractEvidenceRows(
  replacement: SourceResolutionBarcodeReplacement,
): SourceResolutionBarcodeEvidenceRow[] {
  const rawRows = (replacement as { evidence_rows?: unknown }).evidence_rows;

  if (!Array.isArray(rawRows)) {
    return [];
  }

  return rawRows.filter(isSourceResolutionBarcodeEvidenceRow);
}

function extractSupportingFieldMismatches(
  replacement: SourceResolutionBarcodeReplacement,
): string[] {
  const rawMismatches = (replacement as { supporting_field_mismatches?: unknown })
    .supporting_field_mismatches;

  if (!Array.isArray(rawMismatches)) {
    return [];
  }

  return rawMismatches.filter((value): value is string => typeof value === "string");
}

function validateBaseEvidenceRows(
  replacement: SourceResolutionBarcodeReplacement,
  evidenceRows: SourceResolutionBarcodeEvidenceRow[],
  failureReasons: string[],
): void {
  for (const [index, row] of evidenceRows.entries()) {
    if (row.source_row_ref.trim().length === 0) {
      failureReasons.push(`source_replacement_evidence_row_ref_missing:${replacement.case_id}:${index}`);
    }

    if (row.source_item_code.trim().length === 0) {
      failureReasons.push(`source_replacement_evidence_item_code_missing:${replacement.case_id}:${index}`);
    }

    if (row.chain_key.trim().length === 0 || row.store_ref.trim().length === 0) {
      failureReasons.push(`source_replacement_evidence_store_missing:${replacement.case_id}:${index}`);
    }
  }
}

function validateAcceptedResolvedEvidenceRow(
  replacement: SourceResolutionBarcodeReplacement,
  row: SourceResolutionBarcodeEvidenceRow,
  index: number,
  failureReasons: string[],
  options: { onlyMatchingAcceptedRows?: boolean } = {},
): boolean {
  const isAcceptedMatchingRow =
    isAcceptedSupportingRow(row) &&
    row.source_item_code === replacement.resolved_source_item_code &&
    row.barcode_kind === replacement.expected_barcode_kind;

  if (!isAcceptedMatchingRow && !options.onlyMatchingAcceptedRows) {
    if (!isAcceptedSupportingRow(row)) {
      failureReasons.push(`resolved_barcode_evidence_not_accepted:${replacement.case_id}:${index}`);
    }

    if (row.source_item_code !== replacement.resolved_source_item_code) {
      failureReasons.push(`resolved_barcode_evidence_code_mismatch:${replacement.case_id}:${index}`);
    }

    if (row.barcode_kind !== replacement.expected_barcode_kind) {
      failureReasons.push(`resolved_barcode_evidence_kind_mismatch:${replacement.case_id}:${index}`);
    }
  }

  return isAcceptedMatchingRow;
}

function isAcceptedSupportingRow(row: SourceResolutionBarcodeEvidenceRow): boolean {
  return row.identity_field_status === "accepted" && row.evidence_role === "accepted_supporting";
}

function isExplicitPartialBlockerRow(row: SourceResolutionBarcodeEvidenceRow): boolean {
  return (
    row.identity_field_status === "insufficient" ||
    row.identity_field_status === "conflict" ||
    row.evidence_role === "insufficient_same_code" ||
    row.evidence_role === "insufficient_review_needed" ||
    row.evidence_role === "rejected_conflict"
  );
}

function isSourceResolutionBarcodeEvidenceRow(
  value: unknown,
): value is SourceResolutionBarcodeEvidenceRow {
  if (!isRecord(value)) {
    return false;
  }

  return (
    typeof value.store_ref === "string" &&
    typeof value.chain_key === "string" &&
    typeof value.source_candidate_id === "string" &&
    typeof value.source_row_ref === "string" &&
    typeof value.source_item_code === "string" &&
    typeof value.barcode_kind === "string" &&
    typeof value.source_item_name === "string" &&
    isEvidenceIdentityStatus(value.identity_field_status) &&
    isEvidenceRole(value.evidence_role) &&
    typeof value.evidence_notes === "string"
  );
}

function isEvidenceIdentityStatus(
  value: unknown,
): value is SourceResolutionBarcodeEvidenceRow["identity_field_status"] {
  return value === "accepted" || value === "insufficient" || value === "conflict";
}

function isEvidenceRole(
  value: unknown,
): value is SourceResolutionBarcodeEvidenceRow["evidence_role"] {
  return (
    value === "accepted_supporting" ||
    value === "insufficient_same_code" ||
    value === "insufficient_review_needed" ||
    value === "rejected_conflict"
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
