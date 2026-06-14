import { readFileSync } from "node:fs";
import path from "node:path";

import type {
  ReviewDecisionInputArtifact,
  ReviewDecisionInputArtifactReport,
  ReviewDecisionInputArtifactRow,
  ReviewDecisionInputContractCase,
  ReviewDecisionInputContractReport,
} from "./types";

const FALSE_AGGREGATE_READINESS = {
  mayRecordHumanInputs: false,
  mayApproveGoldLabels: false,
  mayAcceptSourceReviewInputs: false,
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

const REQUIRED_READY_FALSE_KEYS = [
  "ready_for_gold_label_approval",
  "ready_for_source_review_acceptance",
  "ready_for_evaluator",
  "ready_for_alias_activation",
  "ready_for_runtime_matching",
  "ready_for_db_import",
  "ready_for_ocr",
  "ready_for_api_frontend",
  "ready_for_railway",
  "ready_for_live_proof",
] as const;

const REQUIRED_PROMOTION_FALSE_KEYS = [
  "gold_label_approved",
  "source_review_accepted",
  "evaluator_ready",
  "alias_activation_allowed",
  "auto_accept_allowed",
  "runtime_match_allowed",
  "live_proof_allowed",
] as const;

const SUMMARY_ZERO_KEYS = [
  "recorded_human_gold_label_inputs",
  "accepted_human_gold_label_inputs",
  "rejected_human_gold_label_inputs",
  "recorded_source_review_inputs",
  "accepted_source_review_inputs",
  "rejected_source_review_inputs",
  "promotion_allowed",
] as const;

const TOP_LEVEL_KEYS = [
  "artifact_version",
  "artifact_kind",
  "status",
  "source_contract_ref",
  "source_contract_command",
  "readiness",
  "summary",
  "review_queues",
  "rows",
  "blocked_next_steps",
] as const;

const SUMMARY_KEYS = [
  "case_count",
  "pending_human_gold_label_inputs",
  "recorded_human_gold_label_inputs",
  "accepted_human_gold_label_inputs",
  "rejected_human_gold_label_inputs",
  "pending_source_review_inputs",
  "recorded_source_review_inputs",
  "accepted_source_review_inputs",
  "rejected_source_review_inputs",
  "promotion_allowed",
] as const;

const QUEUE_KEYS = [
  "queue_id",
  "item_count",
  "pending_human_gold_label_inputs",
  "pending_source_review_inputs",
  "recorded_human_gold_label_inputs",
  "recorded_source_review_inputs",
] as const;

const ROW_KEYS = [
  "case_id",
  "case_type",
  "expected_canonical_key",
  "review_queue",
  "evaluator_bucket",
  "source_evidence_status",
  "barcode_alias_status",
  "human_gold_label_input",
  "source_review_input",
  "promotion_flags",
  "blocked_next_steps",
] as const;

const HUMAN_INPUT_KEYS = [
  "state",
  "current_outcome",
  "allowed_future_outcomes",
  "reviewer_id",
  "reviewed_at",
  "evidence_refs",
  "notes",
] as const;

const SOURCE_INPUT_KEYS = [
  "state",
  "current_outcome",
  "allowed_future_outcomes",
  "disallowed_outcomes",
  "reviewer_id",
  "reviewed_at",
  "evidence_refs",
  "notes",
] as const;

export function reviewDecisionInputsArtifactPath(cwd = process.cwd()): string {
  return path.join(cwd, "..", "docs/data/mvp-review-decision-inputs.json");
}

export function loadReviewDecisionInputArtifact(
  filePath = reviewDecisionInputsArtifactPath(),
): unknown {
  const text = readFileSync(filePath, "utf8");

  try {
    return JSON.parse(text) as unknown;
  } catch (error) {
    throw new Error(
      `Invalid review-decision inputs JSON at ${filePath}: ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
  }
}

export interface ReviewDecisionInputArtifactReportInput {
  reviewDecisionInputContract: ReviewDecisionInputContractReport;
  artifact: unknown;
}

export function buildReviewDecisionInputArtifactReport(
  input: ReviewDecisionInputArtifactReportInput,
): ReviewDecisionInputArtifactReport {
  const artifact = recordValue(input.artifact);
  const summary = recordValue(artifact.summary);
  const queues = arrayValue(artifact.review_queues).map(toQueueReport);
  const rows = arrayValue(artifact.rows).map(toRowReport);
  const totals = toTotals(summary);
  const invalidReasons = collectInvalidReasons({
    reviewDecisionInputContract: input.reviewDecisionInputContract,
    artifact,
    queues,
    rows,
    totals,
    rawRows: arrayValue(artifact.rows),
  });

  return {
    artifactKind: "db_independent_review_decision_input_artifact_report",
    artifactVersion: "1.0",
    status:
      invalidReasons.length === 0
        ? "blocked_review_decision_input_artifact"
        : "invalid_review_decision_input_artifact",
    sourceReports: {
      reviewDecisionInputContractStatus: input.reviewDecisionInputContract.status,
      reviewDecisionInputContractExpectedState:
        input.reviewDecisionInputContract.exitPolicy.expectedCurrentState,
      reviewDecisionInputContractExitCode:
        input.reviewDecisionInputContract.exitPolicy.exitCode,
      reviewDecisionInputContractInvalidReasonCount:
        input.reviewDecisionInputContract.invalidReasons.length,
    },
    aggregateReadiness: { ...FALSE_AGGREGATE_READINESS },
    totals,
    queues,
    rows,
    blockers: collectBlockers(input.reviewDecisionInputContract, rows),
    invalidReasons,
    exitPolicy: {
      expectedCurrentState: "blocked_valid_review_decision_input_artifact",
      exitCode: invalidReasons.length === 0 ? 0 : 1,
      failureReasons: [...invalidReasons],
    },
  };
}

function toTotals(
  summary: Record<string, unknown>,
): ReviewDecisionInputArtifact["summary"] {
  return {
    case_count: numberValue(summary.case_count),
    pending_human_gold_label_inputs: numberValue(
      summary.pending_human_gold_label_inputs,
    ),
    recorded_human_gold_label_inputs: numberValue(
      summary.recorded_human_gold_label_inputs,
    ),
    accepted_human_gold_label_inputs: numberValue(
      summary.accepted_human_gold_label_inputs,
    ),
    rejected_human_gold_label_inputs: numberValue(
      summary.rejected_human_gold_label_inputs,
    ),
    pending_source_review_inputs: numberValue(summary.pending_source_review_inputs),
    recorded_source_review_inputs: numberValue(
      summary.recorded_source_review_inputs,
    ),
    accepted_source_review_inputs: numberValue(
      summary.accepted_source_review_inputs,
    ),
    rejected_source_review_inputs: numberValue(
      summary.rejected_source_review_inputs,
    ),
    promotion_allowed: numberValue(summary.promotion_allowed),
  };
}

function toQueueReport(value: unknown): ReviewDecisionInputArtifact["review_queues"][number] {
  const queue = recordValue(value);

  return {
    queue_id: stringValue(queue.queue_id) as ReviewDecisionInputArtifact["review_queues"][number]["queue_id"],
    item_count: numberValue(queue.item_count),
    pending_human_gold_label_inputs: numberValue(
      queue.pending_human_gold_label_inputs,
    ),
    pending_source_review_inputs: numberValue(
      queue.pending_source_review_inputs,
    ),
    recorded_human_gold_label_inputs: numberValue(
      queue.recorded_human_gold_label_inputs,
    ) as 0,
    recorded_source_review_inputs: numberValue(
      queue.recorded_source_review_inputs,
    ) as 0,
  };
}

function toRowReport(value: unknown): ReviewDecisionInputArtifactRow {
  const row = recordValue(value);
  const human = recordValue(row.human_gold_label_input);
  const source = recordValue(row.source_review_input);
  const flags = recordValue(row.promotion_flags);

  return {
    case_id: stringValue(row.case_id),
    case_type: stringValue(row.case_type) as ReviewDecisionInputArtifactRow["case_type"],
    expected_canonical_key:
      row.expected_canonical_key === null
        ? null
        : stringValue(row.expected_canonical_key),
    review_queue: stringValue(row.review_queue) as ReviewDecisionInputArtifactRow["review_queue"],
    evaluator_bucket: stringValue(row.evaluator_bucket) as ReviewDecisionInputArtifactRow["evaluator_bucket"],
    source_evidence_status: stringValue(
      row.source_evidence_status,
    ) as ReviewDecisionInputArtifactRow["source_evidence_status"],
    barcode_alias_status: stringValue(
      row.barcode_alias_status,
    ) as ReviewDecisionInputArtifactRow["barcode_alias_status"],
    human_gold_label_input: {
      state: stringValue(human.state) as "pending",
      current_outcome: human.current_outcome as null,
      allowed_future_outcomes:
        stringArrayValue(human.allowed_future_outcomes) as ReviewDecisionInputArtifactRow["human_gold_label_input"]["allowed_future_outcomes"],
      reviewer_id: human.reviewer_id as null,
      reviewed_at: human.reviewed_at as null,
      evidence_refs: arrayValue(human.evidence_refs) as [],
      notes: human.notes as null,
    },
    source_review_input: {
      state: stringValue(source.state) as "pending",
      current_outcome: source.current_outcome as null,
      allowed_future_outcomes:
        stringArrayValue(source.allowed_future_outcomes) as ReviewDecisionInputArtifactRow["source_review_input"]["allowed_future_outcomes"],
      disallowed_outcomes:
        stringArrayValue(source.disallowed_outcomes) as ReviewDecisionInputArtifactRow["source_review_input"]["disallowed_outcomes"],
      reviewer_id: source.reviewer_id as null,
      reviewed_at: source.reviewed_at as null,
      evidence_refs: arrayValue(source.evidence_refs) as [],
      notes: source.notes as null,
    },
    promotion_flags: {
      gold_label_approved: flags.gold_label_approved as false,
      source_review_accepted: flags.source_review_accepted as false,
      evaluator_ready: flags.evaluator_ready as false,
      alias_activation_allowed: flags.alias_activation_allowed as false,
      auto_accept_allowed: flags.auto_accept_allowed as false,
      runtime_match_allowed: flags.runtime_match_allowed as false,
      live_proof_allowed: flags.live_proof_allowed as false,
    },
    blocked_next_steps: stringArrayValue(row.blocked_next_steps),
  };
}

function collectInvalidReasons(input: {
  reviewDecisionInputContract: ReviewDecisionInputContractReport;
  artifact: Record<string, unknown>;
  queues: ReviewDecisionInputArtifact["review_queues"];
  rows: ReviewDecisionInputArtifactRow[];
  totals: ReviewDecisionInputArtifact["summary"];
  rawRows: unknown[];
}): string[] {
  const reasons: string[] = [];

  collectContractReasons(input.reviewDecisionInputContract, reasons);
  collectTopLevelReasons(input.artifact, reasons);
  collectSummaryReasons(input, reasons);
  collectQueueReasons(input, reasons);
  collectRowReasons(input, reasons);

  return uniqueStrings(reasons);
}

function collectContractReasons(
  contract: ReviewDecisionInputContractReport,
  reasons: string[],
): void {
  if (contract.status !== "blocked_review_decision_input_contract") {
    reasons.push(`review_decision_input_contract_status:${contract.status}`);
  }

  if (
    contract.exitPolicy.expectedCurrentState !==
    "blocked_valid_review_decision_input_contract"
  ) {
    reasons.push(
      `review_decision_input_contract_expected_state:${contract.exitPolicy.expectedCurrentState}`,
    );
  }

  if (contract.exitPolicy.exitCode !== 0) {
    reasons.push(
      `review_decision_input_contract_exit_code:${contract.exitPolicy.exitCode}`,
    );
  }

  reasons.push(
    ...contract.invalidReasons.map(
      (reason) => `review_decision_input_contract_invalid:${reason}`,
    ),
    ...contract.exitPolicy.failureReasons.map(
      (reason) => `review_decision_input_contract_failure:${reason}`,
    ),
  );

  collectTrueFlags(
    contract.aggregateReadiness,
    "reviewDecisionInputContract.aggregateReadiness",
    reasons,
  );
}

function collectTopLevelReasons(
  artifact: Record<string, unknown>,
  reasons: string[],
): void {
  collectExactKeyReasons(artifact, TOP_LEVEL_KEYS, "artifact", reasons);
  expectLiteral(artifact.artifact_version, "1.0", "artifact_version", reasons);
  expectLiteral(
    artifact.artifact_kind,
    "db_independent_review_decision_inputs",
    "artifact_kind",
    reasons,
  );
  expectLiteral(
    artifact.status,
    "pending_review_decision_inputs_empty",
    "status",
    reasons,
  );
  expectLiteral(
    artifact.source_contract_ref,
    "docs/data/mvp-review-decision-input-contract.md",
    "source_contract_ref",
    reasons,
  );
  expectLiteral(
    artifact.source_contract_command,
    "pnpm --dir web exec tsx scripts/backend-readiness/review-decision-input-contract-report.ts",
    "source_contract_command",
    reasons,
  );

  const readiness = recordValue(artifact.readiness);

  collectExactKeyReasons(readiness, REQUIRED_READY_FALSE_KEYS, "readiness", reasons);

  for (const key of REQUIRED_READY_FALSE_KEYS) {
    if (readiness[key] !== false) {
      reasons.push(`readiness_must_be_false:${key}`);
    }
  }

  if (stringArrayValue(artifact.blocked_next_steps).length === 0) {
    reasons.push("blocked_next_steps_missing");
  }
}

function collectSummaryReasons(
  input: {
    reviewDecisionInputContract: ReviewDecisionInputContractReport;
    artifact: Record<string, unknown>;
    rows: ReviewDecisionInputArtifactRow[];
    totals: ReviewDecisionInputArtifact["summary"];
  },
  reasons: string[],
): void {
  const expectedCases = input.reviewDecisionInputContract.cases.length;
  const summary = recordValue(input.artifact.summary);

  collectExactKeyReasons(summary, SUMMARY_KEYS, "summary", reasons);

  if (input.totals.case_count !== expectedCases) {
    reasons.push(`summary_case_count:${input.totals.case_count}:${expectedCases}`);
  }

  if (
    input.totals.pending_human_gold_label_inputs !== expectedCases ||
    input.totals.pending_source_review_inputs !== expectedCases
  ) {
    reasons.push("summary_pending_input_count_mismatch");
  }

  for (const key of SUMMARY_ZERO_KEYS) {
    if (input.totals[key] !== 0) {
      reasons.push(`summary_count_must_be_zero:${key}`);
    }
  }

  if (input.rows.length !== expectedCases) {
    reasons.push(`artifact_row_count:${input.rows.length}:${expectedCases}`);
  }
}

function collectQueueReasons(
  input: {
    reviewDecisionInputContract: ReviewDecisionInputContractReport;
    artifact: Record<string, unknown>;
    queues: ReviewDecisionInputArtifact["review_queues"];
  },
  reasons: string[],
): void {
  const rawQueues = arrayValue(input.artifact.review_queues);

  if (input.queues.length !== input.reviewDecisionInputContract.inputQueues.length) {
    reasons.push(
      `queue_count:${input.queues.length}:${input.reviewDecisionInputContract.inputQueues.length}`,
    );
  }

  for (const [index, expected] of input.reviewDecisionInputContract.inputQueues.entries()) {
    const queue = input.queues[index];
    const rawQueue = rawQueues[index];

    if (!queue) {
      reasons.push(`queue_missing:${expected.queueId}`);
      continue;
    }

    if (!isRecord(rawQueue)) {
      reasons.push(`queue_not_object:${index}`);
    } else {
      collectExactKeyReasons(
        rawQueue,
        QUEUE_KEYS,
        `review_queues.${expected.queueId}`,
        reasons,
      );
    }

    if (queue.queue_id !== expected.queueId) {
      reasons.push(`queue_order:${index}:${queue.queue_id}:${expected.queueId}`);
    }

    if (queue.item_count !== expected.itemCount) {
      reasons.push(`queue_item_count:${expected.queueId}`);
    }

    if (
      queue.pending_human_gold_label_inputs !== expected.itemCount ||
      queue.pending_source_review_inputs !== expected.itemCount
    ) {
      reasons.push(`queue_pending_count_mismatch:${expected.queueId}`);
    }

    if (
      queue.recorded_human_gold_label_inputs !== 0 ||
      queue.recorded_source_review_inputs !== 0
    ) {
      reasons.push(`queue_recorded_inputs_present:${expected.queueId}`);
    }
  }
}

function collectRowReasons(
  input: {
    reviewDecisionInputContract: ReviewDecisionInputContractReport;
    rows: ReviewDecisionInputArtifactRow[];
    rawRows: unknown[];
  },
  reasons: string[],
): void {
  const seen = new Set<string>();
  const rowById = new Map<string, ReviewDecisionInputArtifactRow>();
  const rawRowById = new Map<string, Record<string, unknown>>();

  for (const [index, row] of input.rows.entries()) {
    const rawRow = input.rawRows[index];

    if (!isRecord(rawRow)) {
      reasons.push(`row_not_object:${index}`);
      continue;
    }

    collectExactKeyReasons(rawRow, ROW_KEYS, `rows.${row.case_id || index}`, reasons);

    if (seen.has(row.case_id)) {
      reasons.push(`duplicate_row:${row.case_id}`);
    }

    seen.add(row.case_id);
    rowById.set(row.case_id, row);
    rawRowById.set(row.case_id, rawRow);
  }

  const expectedOrder = input.reviewDecisionInputContract.cases.map(
    (goldCase) => goldCase.caseId,
  );
  const actualOrder = input.rows.map((row) => row.case_id);

  if (actualOrder.join(",") !== expectedOrder.join(",")) {
    reasons.push("row_order_or_membership_drift");
  }

  for (const expected of input.reviewDecisionInputContract.cases) {
    const row = rowById.get(expected.caseId);

    if (!row) {
      reasons.push(`missing_row:${expected.caseId}`);
      continue;
    }

    collectSingleRowReasons(row, expected, rawRowById.get(expected.caseId), reasons);
  }

  for (const row of input.rows) {
    if (!expectedOrder.includes(row.case_id)) {
      reasons.push(`extra_row:${row.case_id}`);
    }
  }
}

function collectSingleRowReasons(
  row: ReviewDecisionInputArtifactRow,
  expected: ReviewDecisionInputContractCase,
  rawRow: Record<string, unknown> | undefined,
  reasons: string[],
): void {
  const rawHuman = recordValue(rawRow?.human_gold_label_input);
  const rawSource = recordValue(rawRow?.source_review_input);
  const rawFlags = recordValue(rawRow?.promotion_flags);

  collectExactKeyReasons(
    rawHuman,
    HUMAN_INPUT_KEYS,
    `rows.${expected.caseId}.human_gold_label_input`,
    reasons,
  );
  collectExactKeyReasons(
    rawSource,
    SOURCE_INPUT_KEYS,
    `rows.${expected.caseId}.source_review_input`,
    reasons,
  );
  collectExactKeyReasons(
    rawFlags,
    REQUIRED_PROMOTION_FALSE_KEYS,
    `rows.${expected.caseId}.promotion_flags`,
    reasons,
  );

  if (
    row.case_type !== expected.caseType ||
    row.expected_canonical_key !== expected.expectedCanonicalKey ||
    row.review_queue !== expected.reviewQueue ||
    row.evaluator_bucket !== expected.evaluatorBucket ||
    row.source_evidence_status !== expected.sourceEvidenceStatus ||
    row.barcode_alias_status !== expected.barcodeAliasStatus
  ) {
    reasons.push(`row_identity_drift:${expected.caseId}`);
  }

  if (
    row.human_gold_label_input.state !== "pending" ||
    row.human_gold_label_input.current_outcome !== null ||
    row.human_gold_label_input.reviewer_id !== null ||
    row.human_gold_label_input.reviewed_at !== null ||
    row.human_gold_label_input.evidence_refs.length !== 0 ||
    row.human_gold_label_input.notes !== null
  ) {
    reasons.push(`human_input_not_pending_empty:${expected.caseId}`);
  }

  if (!Array.isArray(rawHuman.evidence_refs)) {
    reasons.push(`human_evidence_refs_must_be_empty_array:${expected.caseId}`);
  }

  if (
    row.source_review_input.state !== "pending" ||
    row.source_review_input.current_outcome !== null ||
    row.source_review_input.reviewer_id !== null ||
    row.source_review_input.reviewed_at !== null ||
    row.source_review_input.evidence_refs.length !== 0 ||
    row.source_review_input.notes !== null
  ) {
    reasons.push(`source_input_not_pending_empty:${expected.caseId}`);
  }

  if (!Array.isArray(rawSource.evidence_refs)) {
    reasons.push(`source_evidence_refs_must_be_empty_array:${expected.caseId}`);
  }

  if (
    !sameStrings(
      row.human_gold_label_input.allowed_future_outcomes,
      expected.humanGoldLabelInput.allowedFutureOutcomes,
    )
  ) {
    reasons.push(`human_allowed_outcome_drift:${expected.caseId}`);
  }

  if (
    !sameStrings(
      row.source_review_input.allowed_future_outcomes,
      expected.sourceReviewInput.allowedFutureOutcomes,
    )
  ) {
    reasons.push(`source_allowed_outcome_drift:${expected.caseId}`);
  }

  if (
    row.source_review_input.disallowed_outcomes.length === 0 ||
    !sameStrings(
      row.source_review_input.disallowed_outcomes,
      expected.sourceReviewInput.disallowedOutcomes,
    )
  ) {
    reasons.push(`source_disallowed_outcome_drift:${expected.caseId}`);
  }

  for (const key of REQUIRED_PROMOTION_FALSE_KEYS) {
    if (row.promotion_flags[key] !== false) {
      reasons.push(`promotion_flag_must_be_false:${expected.caseId}:${key}`);
    }
  }

  if (row.blocked_next_steps.length === 0) {
    reasons.push(`row_blocked_next_steps_missing:${expected.caseId}`);
  }
}

function collectBlockers(
  contract: ReviewDecisionInputContractReport,
  rows: ReviewDecisionInputArtifactRow[],
): string[] {
  return uniqueStrings([
    "review_decision_inputs_pending",
    "human_gold_label_inputs_pending",
    "source_review_inputs_pending",
    ...contract.blockers,
    ...rows.flatMap((row) => row.blocked_next_steps),
  ]);
}

function expectLiteral(
  value: unknown,
  expected: string,
  name: string,
  reasons: string[],
): void {
  if (value !== expected) {
    reasons.push(`${name}_mismatch:${String(value)}`);
  }
}

function collectTrueFlags(
  value: Record<string, unknown>,
  prefix: string,
  reasons: string[],
): void {
  for (const [key, child] of Object.entries(value)) {
    if (child === true) {
      reasons.push(`promoted_flag:${prefix}.${key}`);
    }
  }
}

function collectExactKeyReasons(
  value: Record<string, unknown>,
  allowedKeys: readonly string[],
  label: string,
  reasons: string[],
): void {
  const allowed = new Set(allowedKeys);

  for (const key of Object.keys(value)) {
    if (!allowed.has(key)) {
      reasons.push(`unexpected_key:${label}.${key}`);
    }
  }

  for (const key of allowedKeys) {
    if (!Object.prototype.hasOwnProperty.call(value, key)) {
      reasons.push(`missing_key:${label}.${key}`);
    }
  }
}

function sameStrings(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((value, index) => value === right[index]);
}

function recordValue(value: unknown): Record<string, unknown> {
  return isRecord(value) ? value : {};
}

function arrayValue(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function stringArrayValue(value: unknown): string[] {
  return Array.isArray(value) ? value.map(String) : [];
}

function stringValue(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function numberValue(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : Number.NaN;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function uniqueStrings(values: readonly string[]): string[] {
  return [...new Set(values)];
}
