import { readFileSync } from "node:fs";
import path from "node:path";

import {
  STATIC_MVP_EXPECTED_GOLD_SET_REVIEW_CASES,
  STATIC_MVP_EXPECTED_HUMAN_GOLD_SET_REVIEW,
} from "./static-readiness-contract";
import type {
  HumanGoldSetReviewArtifact,
  HumanGoldSetReviewDecisionOutcome,
  HumanGoldSetReviewIntakeArtifactPaths,
  HumanGoldSetReviewIntakeCase,
  HumanGoldSetReviewIntakeReport,
} from "./types";
import type {
  GoldSetArtifact,
  GoldSetCase,
  GoldSetCaseType,
} from "../product-identity";
import {
  goldSetArtifactPath,
  loadGoldSetArtifact,
} from "../product-identity/gold-set-artifact-node";

const EXPECTED_SOURCE_REFS = [
  "docs/data/mvp-gold-set.json",
  "docs/data/mvp-review-decision-inputs.json",
] as const;

const EXPECTED_DECISION_KEYS = [
  "case_id",
  "case_type",
  "human_decision",
  "source_review_decision",
  "confidence",
  "notes",
] as const;

const EXPECTED_HUMAN_DECISIONS_BY_CASE_TYPE = {
  positive_alias: "approve_gold_label_after_review",
  barcode_positive: "approve_label_keep_barcode_blocked",
  negative_near_miss: "confirm_no_auto_match",
  ambiguous_no_auto_match: "keep_review_required",
} as const satisfies Record<GoldSetCaseType, HumanGoldSetReviewDecisionOutcome>;

const FALSE_APPROVAL_FLAGS = {
  goldLabelApproved: false,
  sourceReviewAccepted: false,
  evaluatorReady: false,
  aliasActivationAllowed: false,
  autoAcceptAllowed: false,
  runtimeMatchAllowed: false,
  liveProofAllowed: false,
} as const;

const FALSE_AGGREGATE_READINESS = {
  mayTreatAsSourceEvidence: false,
  mayApproveGoldLabels: false,
  mayAcceptSourceReviewDecisions: false,
  mayPromoteEvaluatorReady: false,
  mayActivateAliases: false,
  mayRunRuntimeMatcher: false,
  mayUseDatabase: false,
  mayRunImport: false,
  mayRunOcr: false,
  mayUseApiOrFrontend: false,
  mayUseRailway: false,
  mayPromoteLiveProof: false,
} as const;

const CASE_BLOCKERS = [
  "human_gold_label_review_recorded_not_source_evidence",
  "source_review_decision_missing",
  "receipt_inputs_missing",
  "selected_product_source_evidence_gap_open",
  "barcode_scope_successor_blocked",
  "import_policy_missing",
  "false_positive_evaluator_not_run",
  "do_not_activate_aliases_from_human_review_only",
] as const;

const REPORT_BLOCKERS = [
  "human_gold_label_review_recorded_not_approval",
  "source_review_decisions_missing",
  "human_review_is_not_source_evidence",
  "receipt_inputs_missing",
  "selected_product_source_evidence_gap_open",
  "barcode_scope_successor_blocked",
  "import_policy_missing",
  "false_positive_evaluator_not_run",
  "do_not_activate_aliases_from_human_review_only",
] as const;

export function humanGoldSetReviewArtifactPath(cwd = process.cwd()): string {
  return path.join(
    cwd,
    "..",
    "docs/data/human-review/mvp-gold-set-review-ohad-20260614.json",
  );
}

export function loadHumanGoldSetReviewArtifact(
  filePath = humanGoldSetReviewArtifactPath(),
): HumanGoldSetReviewArtifact {
  const json = readFileSync(filePath, "utf8");

  try {
    const parsed = JSON.parse(json) as unknown;

    if (!isRecord(parsed)) {
      throw new Error("expected object");
    }

    return parsed as unknown as HumanGoldSetReviewArtifact;
  } catch (error) {
    throw new Error(
      `Invalid human gold-set review JSON at ${filePath}: ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
  }
}

export function buildHumanGoldSetReviewIntakeReport(
  paths: HumanGoldSetReviewIntakeArtifactPaths = {},
): HumanGoldSetReviewIntakeReport {
  return buildHumanGoldSetReviewIntakeReportFromArtifacts({
    goldSet: loadGoldSetArtifact(paths.goldSetPath ?? goldSetArtifactPath()),
    humanReview: loadHumanGoldSetReviewArtifact(paths.humanReviewPath),
  });
}

export function buildHumanGoldSetReviewIntakeReportFromArtifacts(input: {
  goldSet: GoldSetArtifact;
  humanReview: HumanGoldSetReviewArtifact;
}): HumanGoldSetReviewIntakeReport {
  const invalidReasons: string[] = [];
  const goldSetCaseMap = new Map(
    input.goldSet.cases.map((goldCase) => [goldCase.case_id, goldCase]),
  );
  const decisionRows = Array.isArray(input.humanReview.decisions)
    ? input.humanReview.decisions
    : [];
  const decisionCaseIds = decisionRows
    .map((decision) => (isRecord(decision) ? decision.case_id : undefined))
    .filter((caseId): caseId is string => typeof caseId === "string");
  const duplicateCaseIds = findDuplicateStrings(decisionCaseIds);
  const missingCaseIds = input.goldSet.cases
    .map((goldCase) => goldCase.case_id)
    .filter((caseId) => !decisionCaseIds.includes(caseId));
  const extraCaseIds = decisionCaseIds.filter((caseId) => !goldSetCaseMap.has(caseId));
  const cases = buildIntakeCases(decisionRows, goldSetCaseMap, invalidReasons);
  const totals = buildTotals({
    goldSetCases: input.goldSet.cases.length,
    decisionRows,
    cases,
    openQuestions: Array.isArray(input.humanReview.open_questions)
      ? input.humanReview.open_questions.length
      : 0,
    duplicateCaseIds,
    missingCaseIds,
    extraCaseIds,
  });

  collectArtifactShapeReasons(input.humanReview, invalidReasons);
  collectCoverageReasons(input.goldSet, {
    totals,
    duplicateCaseIds,
    missingCaseIds,
    extraCaseIds,
    decisions: decisionRows,
  }, invalidReasons);
  collectHumanReviewDecisionReasons(cases, invalidReasons);
  collectTotalsReasons(totals, invalidReasons);

  const status =
    invalidReasons.length === 0
      ? "blocked_human_gold_set_review_intake"
      : "invalid_human_gold_set_review_intake";

  return {
    artifactKind: "db_independent_human_gold_set_review_intake",
    artifactVersion: "1.0",
    status,
    sourceReports: {
      goldSetArtifactStatus: input.goldSet.status,
      humanReviewArtifactKind:
        typeof input.humanReview.artifact_kind === "string"
          ? input.humanReview.artifact_kind
          : "missing",
      humanReviewStatus:
        typeof input.humanReview.review_status === "string"
          ? input.humanReview.review_status
          : "missing",
      reviewerId:
        typeof input.humanReview.reviewer_id === "string"
          ? input.humanReview.reviewer_id
          : null,
      sourceReviewDecisionMode: "intentionally_null",
    },
    aggregateReadiness: { ...FALSE_AGGREGATE_READINESS },
    totals,
    duplicateCaseIds,
    missingCaseIds,
    extraCaseIds,
    cases,
    blockers: [...REPORT_BLOCKERS],
    invalidReasons: uniqueStrings(invalidReasons),
    exitPolicy: {
      expectedCurrentState: "blocked_valid_human_gold_set_review_intake",
      exitCode: invalidReasons.length === 0 ? 0 : 1,
      failureReasons: uniqueStrings(invalidReasons),
    },
  };
}

function buildIntakeCases(
  decisionRows: unknown[],
  goldSetCaseMap: ReadonlyMap<string, GoldSetCase>,
  invalidReasons: string[],
): HumanGoldSetReviewIntakeCase[] {
  const cases: HumanGoldSetReviewIntakeCase[] = [];

  for (const [index, decision] of decisionRows.entries()) {
    if (!isRecord(decision)) {
      invalidReasons.push(`human_review_decision_row_not_object:${index}`);
      continue;
    }

    if (typeof decision.case_id !== "string") {
      invalidReasons.push(`human_review_decision_missing_case_id:${index}`);
      continue;
    }

    const goldCase = goldSetCaseMap.get(decision.case_id);

    if (!goldCase) {
      continue;
    }

    const expectedHumanDecision =
      EXPECTED_HUMAN_DECISIONS_BY_CASE_TYPE[goldCase.case_type];
    const humanDecision =
      typeof decision.human_decision === "string"
        ? decision.human_decision
        : "keep_review_required";

    cases.push({
      caseId: decision.case_id,
      caseType: asGoldSetCaseType(decision.case_type, goldCase.case_type),
      expectedHumanDecision,
      humanDecision: humanDecision as HumanGoldSetReviewDecisionOutcome,
      sourceReviewDecision: null,
      confidence:
        typeof decision.confidence === "string" ? decision.confidence : "",
      notes: typeof decision.notes === "string" ? decision.notes : "",
      humanGoldLabelRecorded: isHumanReviewDecisionOutcome(decision.human_decision),
      sourceReviewRecorded: false,
      sourceEvidenceApproval: false,
      promotionAllowed: false,
      approvalFlags: { ...FALSE_APPROVAL_FLAGS },
      blockers: [...CASE_BLOCKERS],
    });
  }

  return cases;
}

function buildTotals(input: {
  goldSetCases: number;
  decisionRows: unknown[];
  cases: HumanGoldSetReviewIntakeCase[];
  openQuestions: number;
  duplicateCaseIds: string[];
  missingCaseIds: string[];
  extraCaseIds: string[];
}): HumanGoldSetReviewIntakeReport["totals"] {
  const decisions = input.decisionRows.filter(isRecord);

  return {
    goldSetCases: input.goldSetCases,
    humanReviewDecisions: input.decisionRows.length,
    recordedHumanGoldLabelDecisions: input.cases.filter(
      (goldCase) => goldCase.humanGoldLabelRecorded,
    ).length,
    missingHumanGoldLabelDecisions: input.goldSetCases - input.cases.length,
    recordedSourceReviewDecisions: decisions.filter(
      (decision) => decision.source_review_decision !== null,
    ).length,
    nullSourceReviewDecisions: decisions.filter(
      (decision) => decision.source_review_decision === null,
    ).length,
    openQuestions: input.openQuestions,
    positiveAliasApproved: countDecision(
      input.cases,
      "positive_alias",
      "approve_gold_label_after_review",
    ),
    barcodePositiveApprovedKeepBlocked: countDecision(
      input.cases,
      "barcode_positive",
      "approve_label_keep_barcode_blocked",
    ),
    negativeNearMissConfirmedNoAutoMatch: countDecision(
      input.cases,
      "negative_near_miss",
      "confirm_no_auto_match",
    ),
    ambiguousKeptReviewRequired: countDecision(
      input.cases,
      "ambiguous_no_auto_match",
      "keep_review_required",
    ),
    duplicateCaseIds: input.duplicateCaseIds.length,
    missingCaseIds: input.missingCaseIds.length,
    extraCaseIds: input.extraCaseIds.length,
    caseTypeMismatches: input.cases.filter(
      (goldCase) => !matchesExpectedCaseType(goldCase),
    ).length,
    humanDecisionMismatches: input.cases.filter(
      (goldCase) => goldCase.humanDecision !== goldCase.expectedHumanDecision,
    ).length,
    sourceReviewDecisionViolations: decisions.filter(
      (decision) => decision.source_review_decision !== null,
    ).length,
    promotionAllowed: input.cases.filter((goldCase) => goldCase.promotionAllowed)
      .length,
  };
}

function collectArtifactShapeReasons(
  humanReview: HumanGoldSetReviewArtifact,
  reasons: string[],
): void {
  if (humanReview.artifact_kind !== "human_mvp_gold_set_review") {
    reasons.push(`human_review_artifact_kind:${String(humanReview.artifact_kind)}`);
  }
  if (humanReview.review_status !== "complete") {
    reasons.push(`human_review_status:${String(humanReview.review_status)}`);
  }
  if (typeof humanReview.reviewer_id !== "string" || humanReview.reviewer_id === "") {
    reasons.push("human_review_reviewer_id_missing");
  }
  if (!isStringArray(humanReview.source_refs)) {
    reasons.push("human_review_source_refs_invalid");
  } else {
    for (const expectedSourceRef of EXPECTED_SOURCE_REFS) {
      if (!humanReview.source_refs.includes(expectedSourceRef)) {
        reasons.push(`human_review_source_ref_missing:${expectedSourceRef}`);
      }
    }
  }
  if (!Array.isArray(humanReview.decisions)) {
    reasons.push("human_review_decisions_missing");
  } else {
    for (const [index, decision] of humanReview.decisions.entries()) {
      collectDecisionRowShapeReasons(decision, index, reasons);
    }
  }
  if (!Array.isArray(humanReview.open_questions)) {
    reasons.push("human_review_open_questions_missing");
  } else if (humanReview.open_questions.length > 0) {
    reasons.push(`human_review_open_questions:${humanReview.open_questions.length}`);
  }
}

function collectDecisionRowShapeReasons(
  decision: unknown,
  index: number,
  reasons: string[],
): void {
  if (!isRecord(decision)) {
    return;
  }

  const rowKeys = Object.keys(decision).sort();
  const expectedKeys = [...EXPECTED_DECISION_KEYS].sort();

  if (!sameStringArray(rowKeys, expectedKeys)) {
    reasons.push(`human_review_decision_keys:${index}:${rowKeys.join(",")}`);
  }
  if (typeof decision.case_id !== "string" || decision.case_id === "") {
    reasons.push(`human_review_decision_case_id_invalid:${index}`);
  }
  if (!isGoldSetCaseType(decision.case_type)) {
    reasons.push(`human_review_decision_case_type_invalid:${index}`);
  }
  if (!isHumanReviewDecisionOutcome(decision.human_decision)) {
    reasons.push(`human_review_decision_outcome_invalid:${index}`);
  }
  if (decision.source_review_decision !== null) {
    reasons.push(`human_review_source_review_decision_not_null:${index}`);
  }
  if (typeof decision.confidence !== "string" || decision.confidence === "") {
    reasons.push(`human_review_decision_confidence_invalid:${index}`);
  }
  if (typeof decision.notes !== "string" || decision.notes === "") {
    reasons.push(`human_review_decision_notes_invalid:${index}`);
  }
}

function collectCoverageReasons(
  goldSet: GoldSetArtifact,
  input: {
    totals: HumanGoldSetReviewIntakeReport["totals"];
    duplicateCaseIds: string[];
    missingCaseIds: string[];
    extraCaseIds: string[];
    decisions: unknown[];
  },
  reasons: string[],
): void {
  if (goldSet.cases.length !== STATIC_MVP_EXPECTED_GOLD_SET_REVIEW_CASES) {
    reasons.push(`human_review_gold_set_case_count:${goldSet.cases.length}`);
  }
  if (input.duplicateCaseIds.length > 0) {
    reasons.push(`human_review_duplicate_case_ids:${input.duplicateCaseIds.join(",")}`);
  }
  if (input.missingCaseIds.length > 0) {
    reasons.push(`human_review_missing_case_ids:${input.missingCaseIds.join(",")}`);
  }
  if (input.extraCaseIds.length > 0) {
    reasons.push(`human_review_extra_case_ids:${input.extraCaseIds.join(",")}`);
  }

  for (const [index, decision] of input.decisions.entries()) {
    if (!isRecord(decision) || typeof decision.case_id !== "string") {
      continue;
    }

    const goldCase = goldSet.cases[index];

    if (goldCase && goldCase.case_id !== decision.case_id) {
      reasons.push(
        `human_review_case_order_drift:${index}:${String(decision.case_id)}`,
      );
    }
  }
}

function collectHumanReviewDecisionReasons(
  cases: HumanGoldSetReviewIntakeCase[],
  reasons: string[],
): void {
  for (const goldCase of cases) {
    if (!matchesExpectedCaseType(goldCase)) {
      reasons.push(`human_review_case_type_mismatch:${goldCase.caseId}`);
    }
    if (goldCase.humanDecision !== goldCase.expectedHumanDecision) {
      reasons.push(
        `human_review_decision_mismatch:${goldCase.caseId}:${goldCase.humanDecision}`,
      );
    }
    if (goldCase.sourceReviewDecision !== null || goldCase.sourceReviewRecorded) {
      reasons.push(`human_review_source_decision_present:${goldCase.caseId}`);
    }
    if (goldCase.promotionAllowed) {
      reasons.push(`human_review_case_promotion_allowed:${goldCase.caseId}`);
    }
  }
}

function collectTotalsReasons(
  totals: HumanGoldSetReviewIntakeReport["totals"],
  reasons: string[],
): void {
  const expected = STATIC_MVP_EXPECTED_HUMAN_GOLD_SET_REVIEW;

  if (totals.goldSetCases !== expected.cases) {
    reasons.push(`human_review_gold_set_cases:${totals.goldSetCases}`);
  }
  if (totals.humanReviewDecisions !== expected.humanReviewDecisions) {
    reasons.push(`human_review_decisions:${totals.humanReviewDecisions}`);
  }
  if (
    totals.recordedHumanGoldLabelDecisions !==
    expected.recordedHumanGoldLabelDecisions
  ) {
    reasons.push(
      `human_review_recorded_human_gold_label_decisions:${totals.recordedHumanGoldLabelDecisions}`,
    );
  }
  if (
    totals.missingHumanGoldLabelDecisions !==
    expected.missingHumanGoldLabelDecisions
  ) {
    reasons.push(
      `human_review_missing_human_gold_label_decisions:${totals.missingHumanGoldLabelDecisions}`,
    );
  }
  if (
    totals.recordedSourceReviewDecisions !==
    expected.recordedSourceReviewDecisions
  ) {
    reasons.push(
      `human_review_recorded_source_review_decisions:${totals.recordedSourceReviewDecisions}`,
    );
  }
  if (totals.nullSourceReviewDecisions !== expected.nullSourceReviewDecisions) {
    reasons.push(
      `human_review_null_source_review_decisions:${totals.nullSourceReviewDecisions}`,
    );
  }
  if (totals.openQuestions !== expected.openQuestions) {
    reasons.push(`human_review_open_question_count:${totals.openQuestions}`);
  }
  if (totals.positiveAliasApproved !== expected.positiveAliasApproved) {
    reasons.push(
      `human_review_positive_alias_approved:${totals.positiveAliasApproved}`,
    );
  }
  if (
    totals.barcodePositiveApprovedKeepBlocked !==
    expected.barcodePositiveApprovedKeepBlocked
  ) {
    reasons.push(
      `human_review_barcode_positive_approved_keep_blocked:${totals.barcodePositiveApprovedKeepBlocked}`,
    );
  }
  if (
    totals.negativeNearMissConfirmedNoAutoMatch !==
    expected.negativeNearMissConfirmedNoAutoMatch
  ) {
    reasons.push(
      `human_review_negative_near_miss_confirmed_no_auto_match:${totals.negativeNearMissConfirmedNoAutoMatch}`,
    );
  }
  if (totals.ambiguousKeptReviewRequired !== expected.ambiguousKeptReviewRequired) {
    reasons.push(
      `human_review_ambiguous_kept_review_required:${totals.ambiguousKeptReviewRequired}`,
    );
  }
  if (totals.caseTypeMismatches > 0) {
    reasons.push(`human_review_case_type_mismatches:${totals.caseTypeMismatches}`);
  }
  if (totals.humanDecisionMismatches > 0) {
    reasons.push(
      `human_review_human_decision_mismatches:${totals.humanDecisionMismatches}`,
    );
  }
  if (totals.sourceReviewDecisionViolations > 0) {
    reasons.push(
      `human_review_source_review_decision_violations:${totals.sourceReviewDecisionViolations}`,
    );
  }
  if (totals.promotionAllowed !== expected.promotionAllowed) {
    reasons.push(`human_review_promotion_allowed:${totals.promotionAllowed}`);
  }
}

function countDecision(
  cases: HumanGoldSetReviewIntakeCase[],
  caseType: GoldSetCaseType,
  decision: HumanGoldSetReviewDecisionOutcome,
): number {
  return cases.filter(
    (goldCase) =>
      goldCase.caseType === caseType && goldCase.humanDecision === decision,
  ).length;
}

function matchesExpectedCaseType(goldCase: HumanGoldSetReviewIntakeCase): boolean {
  return (
    EXPECTED_HUMAN_DECISIONS_BY_CASE_TYPE[goldCase.caseType] ===
    goldCase.expectedHumanDecision
  );
}

function asGoldSetCaseType(
  value: unknown,
  fallback: GoldSetCaseType,
): GoldSetCaseType {
  return isGoldSetCaseType(value) ? value : fallback;
}

function isGoldSetCaseType(value: unknown): value is GoldSetCaseType {
  return (
    value === "positive_alias" ||
    value === "barcode_positive" ||
    value === "negative_near_miss" ||
    value === "ambiguous_no_auto_match"
  );
}

function isHumanReviewDecisionOutcome(
  value: unknown,
): value is HumanGoldSetReviewDecisionOutcome {
  return (
    value === "approve_gold_label_after_review" ||
    value === "approve_label_keep_barcode_blocked" ||
    value === "confirm_no_auto_match" ||
    value === "keep_review_required"
  );
}

function findDuplicateStrings(values: string[]): string[] {
  const seen = new Set<string>();
  const duplicates = new Set<string>();

  for (const value of values) {
    if (seen.has(value)) {
      duplicates.add(value);
    }

    seen.add(value);
  }

  return [...duplicates].sort();
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

function sameStringArray(left: readonly string[], right: readonly string[]): boolean {
  if (left.length !== right.length) {
    return false;
  }

  return left.every((value, index) => value === right[index]);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function uniqueStrings(values: string[]): string[] {
  return [...new Set(values)];
}
