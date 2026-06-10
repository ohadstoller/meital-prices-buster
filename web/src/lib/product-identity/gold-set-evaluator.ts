export type GoldSetCaseType =
  | "positive_alias"
  | "barcode_positive"
  | "negative_near_miss"
  | "ambiguous_no_auto_match";

export type GoldSetExpectedDecision =
  | "accept"
  | "reject"
  | "unmatched"
  | "needs_review";

export type GoldSetExpectedMatchType = "barcode" | "fuzzy" | "unmatched";

export type GoldSetExpectedRuntimeMatchMethod =
  | "barcode_global"
  | "alias_exact"
  | "alias_fuzzy"
  | "unmatched";

export type GoldSetExpectedConfidenceBand =
  | "exact"
  | "high"
  | "review"
  | "none";

export type GoldSetExpectationKind =
  | "intended_positive"
  | "blocked_barcode_positive"
  | "blocked_near_miss_negative"
  | "blocked_ambiguous_review";

export interface BarcodeEvidence {
  placeholder_source_item_code: string;
  resolved_source_item_code: string | null;
  expected_barcode_kind: string;
  resolved_barcode_kind: string;
  replacement_status: string;
  cross_chain_evidence_status: string;
  supporting_fields_match: boolean;
  supporting_field_mismatches?: string[];
  evidence_row_refs?: string[];
  live_proof_allowed: boolean;
  source_evidence_status_from_v1_3: string;
  notes?: string | null;
}

export interface GoldSetCase {
  case_id: string;
  case_type: GoldSetCaseType;
  expected_canonical_key: string | null;
  expected_decision: GoldSetExpectedDecision;
  expected_match_type: GoldSetExpectedMatchType;
  expected_runtime_match_method: GoldSetExpectedRuntimeMatchMethod;
  expected_confidence_band: GoldSetExpectedConfidenceBand;
  expected_unmatched_reason: string | null;
  barcode_kind: string;
  source_item_code: string;
  barcode_evidence: BarcodeEvidence | null;
  review_required: boolean;
  auto_accept_allowed: boolean;
  ready_for_evaluator: boolean;
  ready_for_live_proof: boolean;
  blockers: string[];
}

export interface GoldSetArtifact {
  artifact_version: "1.0";
  status: "draft_review_required";
  cases: GoldSetCase[];
  validation_summary: {
    case_count: number;
    case_type_counts: Record<GoldSetCaseType, number>;
    review_required_count: number;
    auto_accept_allowed_count: number;
    ready_for_evaluator_count: number;
    ready_for_live_proof_count: number;
  };
  blocked_next_steps: string[];
}

export interface GoldSetEvaluationCase {
  caseId: string;
  caseType: GoldSetCaseType;
  expectationKind: GoldSetExpectationKind;
  expectedDecision: GoldSetExpectedDecision;
  expectedCanonicalKey: string | null;
  mayAutoAccept: false;
  mayEvaluateRuntime: false;
  mayPromoteLiveProof: false;
  blockedReasons: string[];
}

export interface GoldSetEvaluationReport {
  artifactVersion: "1.0";
  status: "blocked_draft_gold_set";
  totals: {
    cases: number;
    intendedPositives: number;
    barcodePositives: number;
    nearMissNegatives: number;
    ambiguousReviewOnly: number;
    evaluatorReady: number;
    liveProofReady: number;
    autoAcceptAllowed: number;
  };
  cases: GoldSetEvaluationCase[];
  failures: string[];
}

const CASE_TYPE_TO_EXPECTATION: Record<
  GoldSetCaseType,
  GoldSetExpectationKind
> = {
  positive_alias: "intended_positive",
  barcode_positive: "blocked_barcode_positive",
  negative_near_miss: "blocked_near_miss_negative",
  ambiguous_no_auto_match: "blocked_ambiguous_review",
};

const NON_ACCEPT_NEGATIVE_DECISIONS = new Set<GoldSetExpectedDecision>([
  "reject",
  "unmatched",
  "needs_review",
]);

export function classifyGoldSetExpectation(
  goldCase: GoldSetCase,
): GoldSetEvaluationCase {
  return {
    caseId: goldCase.case_id,
    caseType: goldCase.case_type,
    expectationKind: CASE_TYPE_TO_EXPECTATION[goldCase.case_type],
    expectedDecision: goldCase.expected_decision,
    expectedCanonicalKey: goldCase.expected_canonical_key,
    mayAutoAccept: false,
    mayEvaluateRuntime: false,
    mayPromoteLiveProof: false,
    blockedReasons: [...goldCase.blockers],
  };
}

export function evaluateGoldSetReadiness(
  artifact: GoldSetArtifact,
): GoldSetEvaluationReport {
  const totals = {
    cases: artifact.cases.length,
    intendedPositives: 0,
    barcodePositives: 0,
    nearMissNegatives: 0,
    ambiguousReviewOnly: 0,
    evaluatorReady: 0,
    liveProofReady: 0,
    autoAcceptAllowed: 0,
  };
  const failures: string[] = [];

  for (const goldCase of artifact.cases) {
    switch (goldCase.case_type) {
      case "positive_alias":
        totals.intendedPositives += 1;
        failures.push(...validatePositiveAlias(goldCase));
        break;
      case "barcode_positive":
        totals.barcodePositives += 1;
        failures.push(...validateBarcodePositive(goldCase));
        break;
      case "negative_near_miss":
        totals.nearMissNegatives += 1;
        failures.push(...validateNearMissNegative(goldCase));
        break;
      case "ambiguous_no_auto_match":
        totals.ambiguousReviewOnly += 1;
        failures.push(...validateAmbiguousReviewOnly(goldCase));
        break;
    }

    if (goldCase.ready_for_evaluator) {
      totals.evaluatorReady += 1;
      failures.push(
        `${goldCase.case_id}: ready_for_evaluator must stay false for the draft scaffold.`,
      );
    }

    if (goldCase.ready_for_live_proof) {
      totals.liveProofReady += 1;
      failures.push(
        `${goldCase.case_id}: ready_for_live_proof must stay false for the draft scaffold.`,
      );
    }

    if (goldCase.auto_accept_allowed) {
      totals.autoAcceptAllowed += 1;
      failures.push(
        `${goldCase.case_id}: auto_accept_allowed must stay false for the draft scaffold.`,
      );
    }

    if (!goldCase.review_required) {
      failures.push(
        `${goldCase.case_id}: review_required must stay true for the draft scaffold.`,
      );
    }

    if (!goldCase.blockers.includes("not_ready_for_evaluator")) {
      failures.push(
        `${goldCase.case_id}: blocker not_ready_for_evaluator is required.`,
      );
    }

    if (!goldCase.blockers.includes("not_ready_for_live_proof")) {
      failures.push(
        `${goldCase.case_id}: blocker not_ready_for_live_proof is required.`,
      );
    }
  }

  return {
    artifactVersion: artifact.artifact_version,
    status: "blocked_draft_gold_set",
    totals,
    cases: artifact.cases.map(classifyGoldSetExpectation),
    failures,
  };
}

function validatePositiveAlias(goldCase: GoldSetCase): string[] {
  const failures: string[] = [];

  if (goldCase.expected_decision !== "accept") {
    failures.push(
      `${goldCase.case_id}: positive_alias must expect an accept decision.`,
    );
  }

  if (goldCase.expected_canonical_key === null) {
    failures.push(
      `${goldCase.case_id}: positive_alias requires expected_canonical_key.`,
    );
  }

  return failures;
}

function validateBarcodePositive(goldCase: GoldSetCase): string[] {
  const failures: string[] = [];
  const evidence = goldCase.barcode_evidence;

  if (goldCase.expected_decision !== "accept") {
    failures.push(
      `${goldCase.case_id}: barcode_positive must expect an accept decision.`,
    );
  }

  if (goldCase.expected_match_type !== "barcode") {
    failures.push(`${goldCase.case_id}: barcode_positive must expect barcode matching.`);
  }

  if (goldCase.expected_runtime_match_method !== "barcode_global") {
    failures.push(`${goldCase.case_id}: barcode_positive must expect barcode_global.`);
  }

  if (goldCase.expected_confidence_band !== "exact") {
    failures.push(`${goldCase.case_id}: barcode_positive must expect exact confidence.`);
  }

  if (evidence === null) {
    failures.push(`${goldCase.case_id}: barcode_positive requires barcode_evidence.`);
    return failures;
  }

  if (evidence.placeholder_source_item_code !== goldCase.source_item_code) {
    failures.push(
      `${goldCase.case_id}: barcode placeholder must match source_item_code.`,
    );
  }

  if (evidence.resolved_source_item_code === goldCase.source_item_code) {
    failures.push(
      `${goldCase.case_id}: resolved barcode evidence must not reuse the proof placeholder.`,
    );
  }

  if (evidence.live_proof_allowed) {
    failures.push(
      `${goldCase.case_id}: barcode live proof must remain blocked for draft evidence.`,
    );
  }

  if (!goldCase.blockers.includes("barcode_live_proof_blocked")) {
    failures.push(
      `${goldCase.case_id}: barcode_positive requires barcode_live_proof_blocked.`,
    );
  }

  return failures;
}

function validateNearMissNegative(goldCase: GoldSetCase): string[] {
  const failures: string[] = [];

  if (goldCase.expected_canonical_key !== null) {
    failures.push(
      `${goldCase.case_id}: negative_near_miss must not expect a canonical key.`,
    );
  }

  if (goldCase.expected_match_type !== "unmatched") {
    failures.push(`${goldCase.case_id}: negative_near_miss must remain unmatched.`);
  }

  if (goldCase.expected_runtime_match_method !== "unmatched") {
    failures.push(
      `${goldCase.case_id}: negative_near_miss must not select a runtime match method.`,
    );
  }

  if (!NON_ACCEPT_NEGATIVE_DECISIONS.has(goldCase.expected_decision)) {
    failures.push(
      `${goldCase.case_id}: negative_near_miss must reject, stay unmatched, or need review.`,
    );
  }

  if (goldCase.expected_unmatched_reason === null) {
    failures.push(
      `${goldCase.case_id}: negative_near_miss requires expected_unmatched_reason.`,
    );
  }

  return failures;
}

function validateAmbiguousReviewOnly(goldCase: GoldSetCase): string[] {
  const failures: string[] = [];

  if (goldCase.expected_decision !== "needs_review") {
    failures.push(
      `${goldCase.case_id}: ambiguous_no_auto_match must need review.`,
    );
  }

  if (goldCase.expected_canonical_key !== null) {
    failures.push(
      `${goldCase.case_id}: ambiguous_no_auto_match must not expect a canonical key.`,
    );
  }

  if (goldCase.expected_match_type !== "unmatched") {
    failures.push(`${goldCase.case_id}: ambiguous_no_auto_match must stay unmatched.`);
  }

  if (goldCase.expected_runtime_match_method !== "unmatched") {
    failures.push(
      `${goldCase.case_id}: ambiguous_no_auto_match must not select a runtime match method.`,
    );
  }

  if (goldCase.expected_confidence_band !== "none") {
    failures.push(
      `${goldCase.case_id}: ambiguous_no_auto_match must have none confidence.`,
    );
  }

  if (goldCase.expected_unmatched_reason !== "ambiguous_candidates") {
    failures.push(
      `${goldCase.case_id}: ambiguous_no_auto_match requires ambiguous_candidates.`,
    );
  }

  if (!goldCase.blockers.includes("manual_review_required")) {
    failures.push(
      `${goldCase.case_id}: ambiguous_no_auto_match requires manual_review_required.`,
    );
  }

  return failures;
}
