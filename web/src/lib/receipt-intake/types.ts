export type ReceiptLineTranscriptionConfidence = "low" | "medium" | "high";

export type ReceiptIntakeSourceKind = "manual_visual_transcription" | "not_transcribed";

export type ReceiptIntakeOfficialInputKind = "none";

export type ReceiptIntakeContractLineCountStatus =
  | "below_required_minimum"
  | "not_transcribed";

export type ReceiptIntakeVerificationStatus = "not_verified";

export type ReceiptIntakeLineTotalSumStatus =
  | "fixture_sum_matches_observed_paid_total"
  | "not_applicable_total_only";

export type ReceiptIntakeLineStatus =
  | "blocked_fixture_line_only"
  | "invalid_receipt_line_contract";

export type ReceiptIntakeReceiptStatus =
  | "blocked_receipt_fixture_only"
  | "blocked_total_only_fixture"
  | "invalid_receipt_intake_contract";

export type ReceiptIntakeReportStatus =
  | "blocked_receipt_intake_fixture_only"
  | "invalid_receipt_intake_contract";

export interface ReceiptIntakeLine {
  lineId: string;
  rawName: string;
  normalizedHint: string;
  lineType: string;
  itemCode: string;
  quantity: number | null;
  unit: string | null;
  unitPrice: number | null;
  lineTotal: number;
  transcriptionConfidence: ReceiptLineTranscriptionConfidence;
  matchingHintAllowed: false;
  canonicalProductKey: null;
  evidenceUseAllowed: false;
  /**
   * Nullable fail-closed sentinel only. Any non-null value invalidates fixture diagnostics.
   */
  officialReceiptLineRef: null;
}

export interface ReceiptIntakeInput {
  receiptId: string;
  sourceKind: ReceiptIntakeSourceKind;
  officialInputKind: ReceiptIntakeOfficialInputKind;
  userProvidedManualDemo: false;
  acceptedReceiptEvidence: false;
  mvpEvidenceEligible: false;
  matchingDemoEligible: false;
  ocrBenchmarkEligible: false;
  readyForEvaluator: false;
  readyForLiveProof: false;
  receiptTotalObserved: number;
  paidTotalObserved: number;
  contractLineCountStatus: ReceiptIntakeContractLineCountStatus;
  canonicalOverlapStatus: ReceiptIntakeVerificationStatus;
  nearMissPressureStatus: ReceiptIntakeVerificationStatus;
  lines: ReceiptIntakeLine[];
}

export interface ReceiptIntakeLineEvaluation {
  lineId: string;
  status: ReceiptIntakeLineStatus;
  blockers: string[];
  mayUseForMatching: false;
  mayUseForOcrBenchmark: false;
  mayUseForEvaluator: false;
  mayUseForLiveProof: false;
  mayUpdateSourceResolution: false;
}

export interface ReceiptIntakeReceiptEvaluation {
  receiptId: string;
  status: ReceiptIntakeReceiptStatus;
  lineCount: number;
  lineTotalSum: number;
  lineTotalDelta: number;
  arithmeticMatchesPaidTotal: boolean;
  blockers: string[];
  lines: ReceiptIntakeLineEvaluation[];
  mayUseForMatching: false;
  mayUseForOcrBenchmark: false;
  mayUseForEvaluator: false;
  mayUseForLiveProof: false;
  mayUpdateSourceResolution: false;
}

export interface ReceiptIntakeEvaluationTotals {
  receiptCount: number;
  lineCount: number;
  lineReceiptCount: number;
  totalOnlyReceiptCount: number;
  arithmeticPassCount: number;
  arithmeticFailureCount: number;
  evidenceReadinessViolationCount: number;
  officialManualDemoViolationCount: number;
  invalidLineCount: number;
}

export interface ReceiptIntakeEvaluationReport {
  status: ReceiptIntakeReportStatus;
  totals: ReceiptIntakeEvaluationTotals;
  receipts: ReceiptIntakeReceiptEvaluation[];
  mayUseForMatching: false;
  mayUseForOcrBenchmark: false;
  mayUseForEvaluator: false;
  mayUseForLiveProof: false;
  mayUpdateSourceResolution: false;
}
