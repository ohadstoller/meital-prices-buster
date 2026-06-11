import { readFileSync } from "node:fs";
import path from "node:path";

import type { ReceiptIntakeInput, ReceiptIntakeLine } from "../receipt-intake";
import type {
  ReceiptLineFixtureArtifactSummary,
  ReceiptLineFixtureArtifactValidation,
  ReceiptLineFixtureLoadResult,
} from "./types";

const REQUIRED_FORBIDDEN_USES = [
  "official_receipt_input",
  "source_resolution_evidence",
  "matching_demo_evidence",
  "ocr_benchmark_evidence",
  "evaluator_input",
  "live_proof",
  "alias_activation",
  "canonical_product_promotion",
  "api_or_frontend_runtime_matching",
] as const;

const TOP_LEVEL_FALSE_GATES = [
  "raw_image_committed",
  "raw_image_locator_persisted",
  "official_receipt_input_update_allowed",
  "source_resolution_evidence_update_allowed",
  "official_receipt_ref_present",
  "manual_demo_lines_present",
  "user_provided_manual_demo",
  "accepted_receipt_evidence",
] as const;

const SUMMARY_ZERO_GATES = [
  "mvp_evidence_eligible_count",
  "matching_demo_eligible_count",
  "ocr_benchmark_eligible_count",
  "ready_for_evaluator_count",
  "ready_for_live_proof_count",
  "official_receipt_ref_count",
  "manual_demo_line_count",
  "accepted_receipt_evidence_count",
] as const;

export function receiptLineFixturePath(cwd = process.cwd()): string {
  return path.join(cwd, "..", "docs/data/mvp-receipt-line-surrogate-fixtures.json");
}

export function loadReceiptLineFixtureArtifact(
  receiptLineFixturesPath = receiptLineFixturePath(),
): ReceiptLineFixtureLoadResult {
  const parsed = parseJson(receiptLineFixturesPath);

  if (!isRecord(parsed)) {
    throw new Error(
      `Invalid receipt-line fixture artifact at ${receiptLineFixturesPath}: expected object.`,
    );
  }

  const fixtureReceipts = requireArray(
    parsed.fixture_receipts,
    receiptLineFixturesPath,
    "fixture_receipts",
  );
  const validationSummary = requireRecord(
    parsed.validation_summary,
    receiptLineFixturesPath,
    "validation_summary",
  );
  const blockedNextSteps = requireArray(
    parsed.blocked_next_steps,
    receiptLineFixturesPath,
    "blocked_next_steps",
  ).map(String);

  const validationFailures = validateArtifact(parsed, fixtureReceipts, validationSummary);
  const artifact = toArtifactSummary(parsed, validationSummary);
  const artifactValidation = toArtifactValidation(
    fixtureReceipts,
    validationSummary,
    validationFailures,
  );

  if (validationFailures.length > 0) {
    return {
      status: "invalid",
      artifact,
      artifactValidation,
      blockedNextSteps,
      intakeReceipts: [],
      validationFailures,
    };
  }

  return {
    status: "loaded",
    artifact,
    artifactValidation,
    blockedNextSteps,
    intakeReceipts: fixtureReceipts.map(toReceiptIntakeInput),
    validationFailures: [],
  };
}

function parseJson(filePath: string): unknown {
  const text = readFileSync(filePath, "utf8");

  try {
    return JSON.parse(text) as unknown;
  } catch (error) {
    throw new Error(
      `Invalid receipt-line fixture JSON at ${filePath}: ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
  }
}

function validateArtifact(
  artifact: Record<string, unknown>,
  fixtureReceipts: unknown[],
  validationSummary: Record<string, unknown>,
): string[] {
  const failures: string[] = [];

  expectValue(artifact.artifact_version, "1.0", "artifact_version", failures);
  expectValue(artifact.status, "test_only_not_evidence", "status", failures);
  expectValue(
    artifact.fixture_kind,
    "derived_test_fixture_only",
    "fixture_kind",
    failures,
  );

  for (const gate of TOP_LEVEL_FALSE_GATES) {
    if (artifact[gate] !== false) {
      failures.push(`top_level_gate_must_be_false:${gate}`);
    }
  }

  const forbiddenUses = Array.isArray(artifact.forbidden_uses)
    ? artifact.forbidden_uses.map(String)
    : [];

  for (const forbiddenUse of REQUIRED_FORBIDDEN_USES) {
    if (!forbiddenUses.includes(forbiddenUse)) {
      failures.push(`missing_forbidden_use:${forbiddenUse}`);
    }
  }

  if (validationSummary.source_resolution_receipt_inputs_remain_missing !== true) {
    failures.push("source_resolution_receipt_inputs_must_remain_missing");
  }

  for (const gate of SUMMARY_ZERO_GATES) {
    if (validationSummary[gate] !== 0) {
      failures.push(`validation_summary_count_must_be_zero:${gate}`);
    }
  }

  const receiptRows = fixtureReceipts.filter(isRecord);
  const lineReceiptCount = receiptRows.filter((receipt) => receiptLines(receipt).length > 0)
    .length;
  const totalOnlyReceiptCount = receiptRows.filter(
    (receipt) => receiptLines(receipt).length === 0,
  ).length;
  const totalLineCount = receiptRows.reduce(
    (total, receipt) => total + receiptLines(receipt).length,
    0,
  );
  const derivedRows = receiptRows.filter(
    (receipt) => receipt.derived_from_total_only_surrogate === true,
  );
  const derivedLineCount = derivedRows.reduce(
    (total, receipt) => total + receiptLines(receipt).length,
    0,
  );

  expectValue(
    validationSummary.fixture_receipt_count,
    fixtureReceipts.length,
    "validation_summary.fixture_receipt_count",
    failures,
  );
  expectValue(
    validationSummary.line_fixture_receipt_count,
    lineReceiptCount,
    "validation_summary.line_fixture_receipt_count",
    failures,
  );
  expectValue(
    validationSummary.total_only_fixture_receipt_count,
    totalOnlyReceiptCount,
    "validation_summary.total_only_fixture_receipt_count",
    failures,
  );
  expectValue(
    validationSummary.total_line_count,
    totalLineCount,
    "validation_summary.total_line_count",
    failures,
  );
  expectValue(
    validationSummary.derived_from_total_only_surrogate_receipt_count,
    derivedRows.length,
    "validation_summary.derived_from_total_only_surrogate_receipt_count",
    failures,
  );
  expectValue(
    validationSummary.derived_from_total_only_surrogate_line_count,
    derivedLineCount,
    "validation_summary.derived_from_total_only_surrogate_line_count",
    failures,
  );
  expectValue(
    validationSummary.surrogate_line_level_count_still,
    1,
    "validation_summary.surrogate_line_level_count_still",
    failures,
  );
  expectValue(
    validationSummary.surrogate_total_only_count_still,
    4,
    "validation_summary.surrogate_total_only_count_still",
    failures,
  );

  for (const receipt of fixtureReceipts) {
    if (!isRecord(receipt)) {
      failures.push("receipt_row_must_be_object");
      continue;
    }

    if (!Array.isArray(receipt.lines)) {
      failures.push(
        `receipt_lines_must_be_array:${String(receipt.fixture_receipt_id ?? "<unknown>")}`,
      );
      continue;
    }

    const lines = receiptLines(receipt);

    if (receipt.line_count !== lines.length) {
      failures.push(
        `receipt_line_count_mismatch:${String(receipt.fixture_receipt_id ?? "<unknown>")}`,
      );
    }
  }

  return uniqueStrings(failures);
}

function toArtifactSummary(
  artifact: Record<string, unknown>,
  validationSummary: Record<string, unknown>,
): ReceiptLineFixtureArtifactSummary {
  return {
    artifactVersion: stringValue(artifact.artifact_version),
    status: stringValue(artifact.status),
    fixtureKind: stringValue(artifact.fixture_kind),
    sourceResolutionReceiptInputsRemainMissing:
      validationSummary.source_resolution_receipt_inputs_remain_missing === true,
  };
}

function toArtifactValidation(
  fixtureReceipts: unknown[],
  validationSummary: Record<string, unknown>,
  validationFailures: string[],
): ReceiptLineFixtureArtifactValidation {
  const receiptRows = fixtureReceipts.filter(isRecord);
  const fixtureReceiptCount = fixtureReceipts.length;
  const lineFixtureReceiptCount = receiptRows.filter(
    (receipt) => receiptLines(receipt).length > 0,
  ).length;
  const totalOnlyFixtureReceiptCount = receiptRows.filter(
    (receipt) => receiptLines(receipt).length === 0,
  ).length;
  const totalLineCount = receiptRows.reduce(
    (total, receipt) => total + receiptLines(receipt).length,
    0,
  );
  const summaryMatchesRows =
    validationSummary.fixture_receipt_count === fixtureReceiptCount &&
    validationSummary.line_fixture_receipt_count === lineFixtureReceiptCount &&
    validationSummary.total_only_fixture_receipt_count === totalOnlyFixtureReceiptCount &&
    validationSummary.total_line_count === totalLineCount;
  const receiptLineCountsMatchRows = receiptRows.every(
    (receipt) => receipt.line_count === receiptLines(receipt).length,
  );
  const nonEvidenceGatesValid = validationFailures.every(
    (failure) =>
      !failure.startsWith("top_level_gate_must_be_false:") &&
      !failure.startsWith("missing_forbidden_use:") &&
      !failure.startsWith("validation_summary_count_must_be_zero:") &&
      failure !== "source_resolution_receipt_inputs_must_remain_missing",
  );

  return {
    fixtureReceiptCount,
    lineFixtureReceiptCount,
    totalOnlyFixtureReceiptCount,
    totalLineCount,
    summaryMatchesRows,
    receiptLineCountsMatchRows,
    nonEvidenceGatesValid,
  };
}

function toReceiptIntakeInput(receipt: unknown): ReceiptIntakeInput {
  const row = requireRecord(receipt, "receipt-line fixture artifact", "fixture_receipt");

  return {
    receiptId: stringValue(row.fixture_receipt_id),
    sourceKind: stringValue(row.source_kind) as ReceiptIntakeInput["sourceKind"],
    officialInputKind: stringValue(row.official_input_kind) as ReceiptIntakeInput["officialInputKind"],
    userProvidedManualDemo: row.user_provided_manual_demo as false,
    acceptedReceiptEvidence: row.accepted_receipt_evidence as false,
    mvpEvidenceEligible: row.mvp_evidence_eligible as false,
    matchingDemoEligible: row.matching_demo_eligible as false,
    ocrBenchmarkEligible: row.ocr_benchmark_eligible as false,
    readyForEvaluator: row.ready_for_evaluator as false,
    readyForLiveProof: row.ready_for_live_proof as false,
    receiptTotalObserved: numberValue(row.receipt_total_observed),
    paidTotalObserved: numberValue(row.paid_total_observed),
    contractLineCountStatus: stringValue(
      row.contract_line_count_status,
    ) as ReceiptIntakeInput["contractLineCountStatus"],
    canonicalOverlapStatus: stringValue(
      row.canonical_overlap_status,
    ) as ReceiptIntakeInput["canonicalOverlapStatus"],
    nearMissPressureStatus: stringValue(
      row.near_miss_pressure_status,
    ) as ReceiptIntakeInput["nearMissPressureStatus"],
    lines: receiptLines(row).map(toReceiptIntakeLine),
  };
}

function toReceiptIntakeLine(line: unknown): ReceiptIntakeLine {
  const row = requireRecord(line, "receipt-line fixture artifact", "fixture line");

  return {
    lineId: stringValue(row.line_id),
    rawName: stringValue(row.raw_name),
    normalizedHint: stringValue(row.normalized_hint),
    lineType: stringValue(row.line_type),
    itemCode: stringValue(row.item_code),
    quantity: nullableNumberValue(row.quantity),
    unit: row.unit === null || row.unit === undefined ? null : stringValue(row.unit),
    unitPrice: nullableNumberValue(row.unit_price),
    lineTotal: numberValue(row.line_total),
    transcriptionConfidence: stringValue(
      row.transcription_confidence,
    ) as ReceiptIntakeLine["transcriptionConfidence"],
    matchingHintAllowed: row.matching_hint_allowed as false,
    canonicalProductKey: row.canonical_product_key as null,
    evidenceUseAllowed: row.evidence_use_allowed as false,
    officialReceiptLineRef: row.official_receipt_line_ref as null,
  };
}

function receiptLines(receipt: Record<string, unknown>): unknown[] {
  return Array.isArray(receipt.lines) ? receipt.lines : [];
}

function expectValue(
  actual: unknown,
  expected: unknown,
  label: string,
  failures: string[],
) {
  if (actual !== expected) {
    failures.push(`${label}_mismatch`);
  }
}

function requireArray(value: unknown, filePath: string, key: string): unknown[] {
  if (!Array.isArray(value)) {
    throw new Error(`Invalid receipt-line fixture artifact at ${filePath}: missing ${key} array.`);
  }

  return value;
}

function requireRecord(
  value: unknown,
  filePath: string,
  key: string,
): Record<string, unknown> {
  if (!isRecord(value)) {
    throw new Error(`Invalid receipt-line fixture artifact at ${filePath}: missing ${key}.`);
  }

  return value;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function stringValue(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function numberValue(value: unknown): number {
  return typeof value === "number" ? value : Number.NaN;
}

function nullableNumberValue(value: unknown): number | null {
  return value === null || value === undefined ? null : numberValue(value);
}

function uniqueStrings(values: string[]): string[] {
  return values.filter((value, index) => values.indexOf(value) === index);
}
