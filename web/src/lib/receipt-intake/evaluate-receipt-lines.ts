import type {
  ReceiptIntakeEvaluationReport,
  ReceiptIntakeInput,
  ReceiptIntakeLine,
  ReceiptIntakeLineEvaluation,
  ReceiptIntakeReceiptEvaluation,
} from "./types";

const MONEY_TOLERANCE = 0.01;
const VALID_SOURCE_KINDS = new Set(["manual_visual_transcription", "not_transcribed"]);
const VALID_CONTRACT_LINE_COUNT_STATUSES = new Set([
  "below_required_minimum",
  "not_transcribed",
]);
const VALID_LINE_TYPES = new Set([
  "product",
  "product_or_produce",
  "weighted_produce",
  "checkout_bag",
]);
const VALID_TRANSCRIPTION_CONFIDENCE = new Set(["low", "medium", "high"]);

const BLOCKED_FLAGS = {
  mayUseForMatching: false,
  mayUseForOcrBenchmark: false,
  mayUseForEvaluator: false,
  mayUseForLiveProof: false,
  mayUpdateSourceResolution: false,
} as const;

export function evaluateReceiptIntakeFixtures(
  receipts: ReceiptIntakeInput[],
): ReceiptIntakeEvaluationReport {
  const evaluatedReceipts = receipts.map(evaluateReceipt);
  const evidenceReadinessViolationCount = evaluatedReceipts.filter((receipt) =>
    receipt.blockers.includes("evidence_or_readiness_flag_enabled"),
  ).length;
  const officialManualDemoViolationCount = evaluatedReceipts.filter((receipt) =>
    receipt.blockers.includes("official_or_manual_demo_input_present"),
  ).length;
  const invalidLineCount = evaluatedReceipts.reduce(
    (total, receipt) =>
      total +
      receipt.lines.filter((line) => line.status === "invalid_receipt_line_contract").length,
    0,
  );
  const arithmeticFailureCount = evaluatedReceipts.filter(
    (receipt) => receipt.lineCount > 0 && !receipt.arithmeticMatchesPaidTotal,
  ).length;
  const hasInvalidReceipts = evaluatedReceipts.some(
    (receipt) => receipt.status === "invalid_receipt_intake_contract",
  );

  return {
    status:
      hasInvalidReceipts || invalidLineCount > 0
        ? "invalid_receipt_intake_contract"
        : "blocked_receipt_intake_fixture_only",
    totals: {
      receiptCount: evaluatedReceipts.length,
      lineCount: evaluatedReceipts.reduce((total, receipt) => total + receipt.lineCount, 0),
      lineReceiptCount: evaluatedReceipts.filter((receipt) => receipt.lineCount > 0).length,
      totalOnlyReceiptCount: evaluatedReceipts.filter((receipt) => receipt.lineCount === 0)
        .length,
      arithmeticPassCount: evaluatedReceipts.filter(
        (receipt) => receipt.lineCount > 0 && receipt.arithmeticMatchesPaidTotal,
      ).length,
      arithmeticFailureCount,
      evidenceReadinessViolationCount,
      officialManualDemoViolationCount,
      invalidLineCount,
    },
    receipts: evaluatedReceipts,
    ...BLOCKED_FLAGS,
  };
}

function evaluateReceipt(receipt: ReceiptIntakeInput): ReceiptIntakeReceiptEvaluation {
  const linesContractValid = Array.isArray(receipt.lines);
  const lines: Array<ReceiptIntakeLine | null | undefined> = linesContractValid
    ? receipt.lines
    : [];
  const receiptId = stringValue(receipt.receiptId);
  const paidTotalObserved = numberValue(receipt.paidTotalObserved);
  const lineEvaluations = lines.map(evaluateLine);
  const lineTotalSum = roundMoney(
    lines.reduce((total, line) => {
      const lineTotal = numberValue(line?.lineTotal);
      return Number.isFinite(lineTotal) ? total + lineTotal : total;
    }, 0),
  );
  const lineTotalDelta = roundMoney(lineTotalSum - paidTotalObserved);
  const arithmeticMatchesPaidTotal =
    lines.length === 0 ? false : Math.abs(lineTotalDelta) <= MONEY_TOLERANCE;
  const blockers = getReceiptBlockers(
    receipt,
    lines,
    linesContractValid,
    arithmeticMatchesPaidTotal,
    lineEvaluations,
  );
  const invalid = blockers.some((blocker) =>
    [
      "missing_receipt_id",
      "missing_lines_array",
      "non_finite_or_negative_total",
      "evidence_or_readiness_flag_enabled",
      "official_or_manual_demo_input_present",
      "matching_readiness_claim_present",
      "invalid_source_kind",
      "invalid_contract_line_count_status",
      "line_total_mismatch",
      "invalid_line_contract",
    ].includes(blocker),
  );

  return {
    receiptId,
    status: invalid
      ? "invalid_receipt_intake_contract"
      : lines.length === 0
        ? "blocked_total_only_fixture"
        : "blocked_receipt_fixture_only",
    lineCount: lines.length,
    lineTotalSum,
    lineTotalDelta,
    arithmeticMatchesPaidTotal,
    blockers,
    lines: lineEvaluations,
    ...BLOCKED_FLAGS,
  };
}

function evaluateLine(line: ReceiptIntakeLine | null | undefined): ReceiptIntakeLineEvaluation {
  const blockers: string[] = ["fixture_line_only_not_matching_input"];
  const lineId = stringValue(line?.lineId);
  const rawName = stringValue(line?.rawName);
  const normalizedHint = stringValue(line?.normalizedHint);
  const lineType = stringValue(line?.lineType);
  const itemCode = stringValue(line?.itemCode);
  const lineTotal = numberValue(line?.lineTotal);
  const quantity = nullableNumberValue(line?.quantity);
  const unitPrice = nullableNumberValue(line?.unitPrice);

  if (!lineId.trim()) {
    blockers.push("missing_line_id");
  }
  if (!rawName.trim() || !normalizedHint.trim()) {
    blockers.push("missing_line_name");
  }
  if (!lineType.trim() || !VALID_LINE_TYPES.has(lineType)) {
    blockers.push("invalid_line_type");
  }
  if (!itemCode.trim()) {
    blockers.push("missing_item_code");
  }
  if (!VALID_TRANSCRIPTION_CONFIDENCE.has(stringValue(line?.transcriptionConfidence))) {
    blockers.push("invalid_transcription_confidence");
  }
  if (!Number.isFinite(lineTotal) || lineTotal < 0) {
    blockers.push("non_finite_or_negative_line_total");
  }
  if (quantity !== null && (!Number.isFinite(quantity) || quantity < 0)) {
    blockers.push("invalid_quantity");
  }
  if (unitPrice !== null && (!Number.isFinite(unitPrice) || unitPrice < 0)) {
    blockers.push("invalid_unit_price");
  }
  if (
    line?.matchingHintAllowed !== false ||
    line?.evidenceUseAllowed !== false ||
    line?.canonicalProductKey !== null ||
    line?.officialReceiptLineRef !== null
  ) {
    blockers.push("line_matching_or_evidence_gate_enabled");
  }

  const invalid = blockers.some((blocker) =>
    [
      "missing_line_id",
      "missing_line_name",
      "invalid_line_type",
      "missing_item_code",
      "invalid_transcription_confidence",
      "non_finite_or_negative_line_total",
      "invalid_quantity",
      "invalid_unit_price",
      "line_matching_or_evidence_gate_enabled",
    ].includes(blocker),
  );

  return {
    lineId,
    status: invalid ? "invalid_receipt_line_contract" : "blocked_fixture_line_only",
    blockers,
    ...BLOCKED_FLAGS,
  };
}

function getReceiptBlockers(
  receipt: ReceiptIntakeInput,
  lines: Array<ReceiptIntakeLine | null | undefined>,
  linesContractValid: boolean,
  arithmeticMatchesPaidTotal: boolean,
  lineEvaluations: ReceiptIntakeLineEvaluation[],
) {
  const blockers = ["fixture_only_not_official_receipt_input"];
  const receiptId = stringValue(receipt.receiptId);
  const sourceKind = stringValue(receipt.sourceKind);
  const contractLineCountStatus = stringValue(receipt.contractLineCountStatus);
  const receiptTotalObserved = numberValue(receipt.receiptTotalObserved);
  const paidTotalObserved = numberValue(receipt.paidTotalObserved);

  if (!receiptId.trim()) {
    blockers.push("missing_receipt_id");
  }
  if (!linesContractValid) {
    blockers.push("missing_lines_array");
  }
  if (!VALID_SOURCE_KINDS.has(sourceKind)) {
    blockers.push("invalid_source_kind");
  }
  if (
    !VALID_CONTRACT_LINE_COUNT_STATUSES.has(contractLineCountStatus) ||
    (lines.length === 0 && contractLineCountStatus !== "not_transcribed") ||
    (lines.length > 0 && contractLineCountStatus !== "below_required_minimum")
  ) {
    blockers.push("invalid_contract_line_count_status");
  }
  if (
    !Number.isFinite(receiptTotalObserved) ||
    receiptTotalObserved < 0 ||
    !Number.isFinite(paidTotalObserved) ||
    paidTotalObserved < 0
  ) {
    blockers.push("non_finite_or_negative_total");
  }
  if (
    receipt.mvpEvidenceEligible !== false ||
    receipt.matchingDemoEligible !== false ||
    receipt.ocrBenchmarkEligible !== false ||
    receipt.readyForEvaluator !== false ||
    receipt.readyForLiveProof !== false
  ) {
    blockers.push("evidence_or_readiness_flag_enabled");
  }
  if (
    receipt.officialInputKind !== "none" ||
    receipt.userProvidedManualDemo !== false ||
    receipt.acceptedReceiptEvidence !== false
  ) {
    blockers.push("official_or_manual_demo_input_present");
  }
  if (
    receipt.canonicalOverlapStatus !== "not_verified" ||
    receipt.nearMissPressureStatus !== "not_verified"
  ) {
    blockers.push("matching_readiness_claim_present");
  }
  if (lines.length === 0) {
    blockers.push("total_only_fixture_without_lines");
  } else if (!arithmeticMatchesPaidTotal) {
    blockers.push("line_total_mismatch");
  }
  if (lineEvaluations.some((line) => line.status === "invalid_receipt_line_contract")) {
    blockers.push("invalid_line_contract");
  }

  return blockers;
}

function roundMoney(value: number) {
  return Math.round(value * 100) / 100;
}

function stringValue(value: unknown) {
  return typeof value === "string" ? value : "";
}

function numberValue(value: unknown) {
  return typeof value === "number" ? value : Number.NaN;
}

function nullableNumberValue(value: unknown) {
  return value === null || value === undefined ? null : numberValue(value);
}
