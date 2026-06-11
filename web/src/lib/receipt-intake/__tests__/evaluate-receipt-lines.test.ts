import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { evaluateReceiptIntakeFixtures } from "../evaluate-receipt-lines";
import type { ReceiptIntakeInput, ReceiptIntakeLine } from "../types";

interface FixtureLine {
  line_id: string;
  raw_name: string;
  normalized_hint: string;
  line_type: string;
  item_code: string;
  quantity: number | null;
  unit: string | null;
  unit_price: number | null;
  line_total: number;
  transcription_confidence: "low" | "medium" | "high";
  matching_hint_allowed: false;
  canonical_product_key: null;
  evidence_use_allowed: false;
  official_receipt_line_ref: null;
}

interface FixtureReceipt {
  fixture_receipt_id: string;
  source_kind: "manual_visual_transcription" | "not_transcribed";
  official_input_kind: "none";
  user_provided_manual_demo: false;
  accepted_receipt_evidence: false;
  mvp_evidence_eligible: false;
  matching_demo_eligible: false;
  ocr_benchmark_eligible: false;
  ready_for_evaluator: false;
  ready_for_live_proof: false;
  receipt_total_observed: number;
  paid_total_observed: number;
  contract_line_count_status: "below_required_minimum" | "not_transcribed";
  canonical_overlap_status: "not_verified";
  near_miss_pressure_status: "not_verified";
  lines: FixtureLine[];
}

interface ReceiptLineFixtureArtifact {
  fixture_receipts: FixtureReceipt[];
}

const repoRoot = path.join(process.cwd(), "..");
const fixture = JSON.parse(
  readFileSync(
    path.join(repoRoot, "docs/data/mvp-receipt-line-surrogate-fixtures.json"),
    "utf8",
  ),
) as ReceiptLineFixtureArtifact;
const moduleRoot = path.join(repoRoot, "web/src/lib/receipt-intake");

function toIntakeLine(line: FixtureLine): ReceiptIntakeLine {
  return {
    lineId: line.line_id,
    rawName: line.raw_name,
    normalizedHint: line.normalized_hint,
    lineType: line.line_type,
    itemCode: line.item_code,
    quantity: line.quantity,
    unit: line.unit,
    unitPrice: line.unit_price,
    lineTotal: line.line_total,
    transcriptionConfidence: line.transcription_confidence,
    matchingHintAllowed: line.matching_hint_allowed,
    canonicalProductKey: line.canonical_product_key,
    evidenceUseAllowed: line.evidence_use_allowed,
    officialReceiptLineRef: line.official_receipt_line_ref,
  };
}

function toIntakeReceipt(receipt: FixtureReceipt): ReceiptIntakeInput {
  return {
    receiptId: receipt.fixture_receipt_id,
    sourceKind: receipt.source_kind,
    officialInputKind: receipt.official_input_kind,
    userProvidedManualDemo: receipt.user_provided_manual_demo,
    acceptedReceiptEvidence: receipt.accepted_receipt_evidence,
    mvpEvidenceEligible: receipt.mvp_evidence_eligible,
    matchingDemoEligible: receipt.matching_demo_eligible,
    ocrBenchmarkEligible: receipt.ocr_benchmark_eligible,
    readyForEvaluator: receipt.ready_for_evaluator,
    readyForLiveProof: receipt.ready_for_live_proof,
    receiptTotalObserved: receipt.receipt_total_observed,
    paidTotalObserved: receipt.paid_total_observed,
    contractLineCountStatus: receipt.contract_line_count_status,
    canonicalOverlapStatus: receipt.canonical_overlap_status,
    nearMissPressureStatus: receipt.near_miss_pressure_status,
    lines: receipt.lines.map(toIntakeLine),
  };
}

const intakeReceipts = fixture.fixture_receipts.map(toIntakeReceipt);

function receiptWithSingleLine(line: Partial<ReceiptIntakeLine>): ReceiptIntakeInput {
  const observedTotal = typeof line.lineTotal === "number" ? line.lineTotal : 0;
  return {
    ...intakeReceipts[0],
    receiptId: `single_${line.lineId}`,
    receiptTotalObserved: observedTotal,
    paidTotalObserved: observedTotal,
    lines: [line as ReceiptIntakeLine],
  };
}

describe("receipt-line fixture intake diagnostics", () => {
  it("evaluates the committed fixture as blocked fixture-only diagnostics", () => {
    const report = evaluateReceiptIntakeFixtures(intakeReceipts);

    expect(report).toMatchObject({
      status: "blocked_receipt_intake_fixture_only",
      mayUseForMatching: false,
      mayUseForOcrBenchmark: false,
      mayUseForEvaluator: false,
      mayUseForLiveProof: false,
      mayUpdateSourceResolution: false,
      totals: {
        receiptCount: 5,
        lineCount: 16,
        lineReceiptCount: 3,
        totalOnlyReceiptCount: 2,
        arithmeticPassCount: 3,
        arithmeticFailureCount: 0,
        evidenceReadinessViolationCount: 0,
        officialManualDemoViolationCount: 0,
        invalidLineCount: 0,
      },
    });
    expect(report.receipts.map((receipt) => receipt.status)).toEqual([
      "blocked_receipt_fixture_only",
      "blocked_total_only_fixture",
      "blocked_total_only_fixture",
      "blocked_receipt_fixture_only",
      "blocked_receipt_fixture_only",
    ]);
  });

  it("keeps every evaluated receipt and line blocked from matching and promotion", () => {
    const report = evaluateReceiptIntakeFixtures(intakeReceipts);

    for (const receipt of report.receipts) {
      expect(receipt).toMatchObject({
        mayUseForMatching: false,
        mayUseForOcrBenchmark: false,
        mayUseForEvaluator: false,
        mayUseForLiveProof: false,
        mayUpdateSourceResolution: false,
      });
      expect(receipt.blockers).toContain("fixture_only_not_official_receipt_input");

      for (const line of receipt.lines) {
        expect(line).toMatchObject({
          status: "blocked_fixture_line_only",
          mayUseForMatching: false,
          mayUseForOcrBenchmark: false,
          mayUseForEvaluator: false,
          mayUseForLiveProof: false,
          mayUpdateSourceResolution: false,
        });
        expect(line.blockers).toEqual(["fixture_line_only_not_matching_input"]);
      }
    }
  });

  it("invalidates any receipt-level evidence or readiness flag", () => {
    const invalidReceipt = {
      ...intakeReceipts[0],
      readyForEvaluator: true as false,
    };
    const report = evaluateReceiptIntakeFixtures([invalidReceipt]);

    expect(report.status).toBe("invalid_receipt_intake_contract");
    expect(report.totals.evidenceReadinessViolationCount).toBe(1);
    expect(report.receipts[0].status).toBe("invalid_receipt_intake_contract");
    expect(report.receipts[0].blockers).toContain("evidence_or_readiness_flag_enabled");
    expect(report.mayUseForMatching).toBe(false);
    expect(report.mayUseForEvaluator).toBe(false);
  });

  it("invalidates official or user-provided manual-demo inputs in this fixture-only evaluator", () => {
    const invalidReceipt = {
      ...intakeReceipts[0],
      userProvidedManualDemo: true as false,
    };
    const report = evaluateReceiptIntakeFixtures([invalidReceipt]);

    expect(report.status).toBe("invalid_receipt_intake_contract");
    expect(report.totals.officialManualDemoViolationCount).toBe(1);
    expect(report.receipts[0].blockers).toContain("official_or_manual_demo_input_present");
    expect(report.mayUseForMatching).toBe(false);
  });

  it("invalidates official input kinds even when manual-demo flags remain disabled", () => {
    const invalidReceipt = {
      ...intakeReceipts[0],
      officialInputKind: "receipt_photo" as unknown as ReceiptIntakeInput["officialInputKind"],
    };
    const report = evaluateReceiptIntakeFixtures([invalidReceipt]);

    expect(report.status).toBe("invalid_receipt_intake_contract");
    expect(report.totals.officialManualDemoViolationCount).toBe(1);
    expect(report.receipts[0].blockers).toContain("official_or_manual_demo_input_present");
    expect(report.mayUseForMatching).toBe(false);
  });

  it("invalidates malformed receipt source and line-count contracts", () => {
    const totalOnlyReceipt = intakeReceipts.find((receipt) => receipt.lines.length === 0);

    expect(totalOnlyReceipt).toBeDefined();
    const report = evaluateReceiptIntakeFixtures([
      {
        ...intakeReceipts[0],
        receiptId: "invalid_source_kind",
        sourceKind: "scraped_receipt" as unknown as ReceiptIntakeInput["sourceKind"],
      },
      {
        ...intakeReceipts[0],
        receiptId: "invalid_line_count_for_transcribed_fixture",
        contractLineCountStatus:
          "not_transcribed" as unknown as ReceiptIntakeInput["contractLineCountStatus"],
      },
      {
        ...(totalOnlyReceipt as ReceiptIntakeInput),
        receiptId: "invalid_line_count_for_total_only_fixture",
        contractLineCountStatus:
          "below_required_minimum" as unknown as ReceiptIntakeInput["contractLineCountStatus"],
      },
    ]);

    expect(report.status).toBe("invalid_receipt_intake_contract");
    expect(report.receipts[0].blockers).toContain("invalid_source_kind");
    expect(report.receipts[1].blockers).toContain("invalid_contract_line_count_status");
    expect(report.receipts[2].blockers).toContain("invalid_contract_line_count_status");
    expect(report.mayUseForMatching).toBe(false);
  });

  it("invalidates canonical overlap or near-miss readiness claims", () => {
    const report = evaluateReceiptIntakeFixtures([
      {
        ...intakeReceipts[0],
        receiptId: "canonical_overlap_claim",
        canonicalOverlapStatus:
          "verified" as unknown as ReceiptIntakeInput["canonicalOverlapStatus"],
      },
      {
        ...intakeReceipts[0],
        receiptId: "near_miss_pressure_claim",
        nearMissPressureStatus:
          "verified" as unknown as ReceiptIntakeInput["nearMissPressureStatus"],
      },
    ]);

    expect(report.status).toBe("invalid_receipt_intake_contract");
    expect(report.receipts[0].blockers).toContain("matching_readiness_claim_present");
    expect(report.receipts[1].blockers).toContain("matching_readiness_claim_present");
    expect(report.mayUseForMatching).toBe(false);
    expect(report.mayUseForEvaluator).toBe(false);
  });

  it("invalidates line-level matching, evidence, canonical, or official-line refs", () => {
    const gateCases: Array<{ patch: Partial<ReceiptIntakeLine>; label: string }> = [
      {
        label: "matching hint",
        patch: { matchingHintAllowed: true as unknown as false },
      },
      {
        label: "evidence use",
        patch: { evidenceUseAllowed: true as unknown as false },
      },
      {
        label: "canonical key",
        patch: { canonicalProductKey: "cp_fake" as unknown as null },
      },
      {
        label: "official line reference",
        patch: { officialReceiptLineRef: "official_line_1" as unknown as null },
      },
    ];

    for (const { label, patch } of gateCases) {
      const invalidLine = {
        ...intakeReceipts[0].lines[0],
        lineId: `invalid_${label.replaceAll(" ", "_")}`,
        ...patch,
      };
      const report = evaluateReceiptIntakeFixtures([receiptWithSingleLine(invalidLine)]);

      expect(report.status).toBe("invalid_receipt_intake_contract");
      expect(report.totals.invalidLineCount).toBe(1);
      expect(report.receipts[0].status).toBe("invalid_receipt_intake_contract");
      expect(report.receipts[0].blockers).toContain("invalid_line_contract");
      expect(report.receipts[0].lines[0]).toMatchObject({
        status: "invalid_receipt_line_contract",
        blockers: expect.arrayContaining(["line_matching_or_evidence_gate_enabled"]),
        mayUseForMatching: false,
      });
    }
  });

  it("invalidates malformed fixture-line required fields and enums", () => {
    const lineShapeCases: Array<{
      expectedBlocker: string;
      label: string;
      patch: Partial<ReceiptIntakeLine>;
    }> = [
      {
        label: "blank item code",
        patch: { itemCode: "" },
        expectedBlocker: "missing_item_code",
      },
      {
        label: "blank line type",
        patch: { lineType: "" },
        expectedBlocker: "invalid_line_type",
      },
      {
        label: "unknown line type",
        patch: { lineType: "service_fee" },
        expectedBlocker: "invalid_line_type",
      },
      {
        label: "unknown transcription confidence",
        patch: {
          transcriptionConfidence:
            "certain" as unknown as ReceiptIntakeLine["transcriptionConfidence"],
        },
        expectedBlocker: "invalid_transcription_confidence",
      },
    ];

    for (const { expectedBlocker, label, patch } of lineShapeCases) {
      const invalidLine = {
        ...intakeReceipts[0].lines[0],
        lineId: `malformed_${label.replaceAll(" ", "_")}`,
        ...patch,
      };
      const report = evaluateReceiptIntakeFixtures([receiptWithSingleLine(invalidLine)]);

      expect(report.status).toBe("invalid_receipt_intake_contract");
      expect(report.totals.invalidLineCount).toBe(1);
      expect(report.receipts[0].blockers).toContain("invalid_line_contract");
      expect(report.receipts[0].lines[0]).toMatchObject({
        status: "invalid_receipt_line_contract",
        blockers: expect.arrayContaining([expectedBlocker]),
        mayUseForMatching: false,
      });
    }
  });

  it("returns invalid diagnostics instead of throwing for omitted required fields", () => {
    const receiptMissingId = { ...intakeReceipts[0] };
    const receiptMissingLines = { ...intakeReceipts[0] };
    delete (receiptMissingId as Partial<ReceiptIntakeInput>).receiptId;
    delete (receiptMissingLines as Partial<ReceiptIntakeInput>).lines;

    const lineOmissionCases: Array<{
      expectedBlocker: string;
      omittedField: keyof ReceiptIntakeLine;
    }> = [
      { omittedField: "lineId", expectedBlocker: "missing_line_id" },
      { omittedField: "rawName", expectedBlocker: "missing_line_name" },
      { omittedField: "normalizedHint", expectedBlocker: "missing_line_name" },
      { omittedField: "lineType", expectedBlocker: "invalid_line_type" },
      { omittedField: "itemCode", expectedBlocker: "missing_item_code" },
    ];

    expect(() =>
      evaluateReceiptIntakeFixtures([
        receiptMissingId as unknown as ReceiptIntakeInput,
        receiptMissingLines as unknown as ReceiptIntakeInput,
      ]),
    ).not.toThrow();

    const receiptReport = evaluateReceiptIntakeFixtures([
      receiptMissingId as unknown as ReceiptIntakeInput,
      receiptMissingLines as unknown as ReceiptIntakeInput,
    ]);

    expect(receiptReport.status).toBe("invalid_receipt_intake_contract");
    expect(receiptReport.receipts[0].blockers).toContain("missing_receipt_id");
    expect(receiptReport.receipts[1].blockers).toContain("missing_lines_array");

    for (const { expectedBlocker, omittedField } of lineOmissionCases) {
      const malformedLine = { ...intakeReceipts[0].lines[0] };
      delete (malformedLine as Partial<ReceiptIntakeLine>)[omittedField];

      expect(() =>
        evaluateReceiptIntakeFixtures([receiptWithSingleLine(malformedLine)]),
      ).not.toThrow();

      const lineReport = evaluateReceiptIntakeFixtures([receiptWithSingleLine(malformedLine)]);

      expect(lineReport.status).toBe("invalid_receipt_intake_contract");
      expect(lineReport.totals.invalidLineCount).toBe(1);
      expect(lineReport.receipts[0].blockers).toContain("invalid_line_contract");
      expect(lineReport.receipts[0].lines[0]).toMatchObject({
        status: "invalid_receipt_line_contract",
        blockers: expect.arrayContaining([expectedBlocker]),
        mayUseForMatching: false,
      });
    }
  });

  it("returns invalid diagnostics instead of throwing for null line entries", () => {
    const receiptWithNullLine = {
      ...intakeReceipts[0],
      receiptId: "null_line_entry",
      receiptTotalObserved: 0,
      paidTotalObserved: 0,
      lines: [null as unknown as ReceiptIntakeLine],
    };

    expect(() => evaluateReceiptIntakeFixtures([receiptWithNullLine])).not.toThrow();

    const report = evaluateReceiptIntakeFixtures([receiptWithNullLine]);

    expect(report.status).toBe("invalid_receipt_intake_contract");
    expect(report.totals.invalidLineCount).toBe(1);
    expect(report.receipts[0].blockers).toContain("invalid_line_contract");
    expect(report.receipts[0].lines[0]).toMatchObject({
      status: "invalid_receipt_line_contract",
      blockers: expect.arrayContaining([
        "missing_line_id",
        "missing_line_name",
        "invalid_line_type",
        "missing_item_code",
        "invalid_transcription_confidence",
        "non_finite_or_negative_line_total",
        "line_matching_or_evidence_gate_enabled",
      ]),
      mayUseForMatching: false,
    });
  });

  it("invalidates mismatched line totals deterministically without enabling matching", () => {
    const report = evaluateReceiptIntakeFixtures([
      {
        ...intakeReceipts[0],
        paidTotalObserved: intakeReceipts[0].paidTotalObserved + 1,
      },
    ]);

    expect(report.status).toBe("invalid_receipt_intake_contract");
    expect(report.totals.arithmeticFailureCount).toBe(1);
    expect(report.receipts[0]).toMatchObject({
      status: "invalid_receipt_intake_contract",
      arithmeticMatchesPaidTotal: false,
      blockers: expect.arrayContaining(["line_total_mismatch"]),
      mayUseForMatching: false,
      mayUseForEvaluator: false,
    });
  });

  it("keeps total-only receipts valid but blocked fixture diagnostics", () => {
    const totalOnlyReceipt = intakeReceipts.find((receipt) => receipt.lines.length === 0);

    expect(totalOnlyReceipt).toBeDefined();
    const report = evaluateReceiptIntakeFixtures([totalOnlyReceipt as ReceiptIntakeInput]);

    expect(report.status).toBe("blocked_receipt_intake_fixture_only");
    expect(report.receipts[0]).toMatchObject({
      status: "blocked_total_only_fixture",
      arithmeticMatchesPaidTotal: false,
      blockers: expect.arrayContaining(["total_only_fixture_without_lines"]),
      mayUseForMatching: false,
    });
  });

  it("does not import DB, OCR, API, frontend, product matching, or provider surfaces", () => {
    const sourceText = [
      "types.ts",
      "evaluate-receipt-lines.ts",
      "index.ts",
    ]
      .map((fileName) => readFileSync(path.join(moduleRoot, fileName), "utf8").toLowerCase())
      .join("\n");
    const forbiddenFragments = [
      "from \"pg\"",
      "require(\"pg\")",
      "database_url",
      "fetch(",
      "axios",
      "tesseract",
      "google",
      "azure",
      "textract",
      "openai",
      "next/server",
      "@/app",
      "@/components",
      "@/store",
      "../product-identity",
      "/product-identity",
      "source-of-truth",
      "store_prices",
    ];

    for (const forbidden of forbiddenFragments) {
      expect(sourceText).not.toContain(forbidden);
    }
  });
});
