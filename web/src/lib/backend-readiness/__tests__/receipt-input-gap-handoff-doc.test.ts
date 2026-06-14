import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { buildReceiptInputGapHandoffReport } from "../receipt-input-gap-handoff";

const repoRoot = path.join(process.cwd(), "..");
const docPath = path.join(repoRoot, "docs/data/mvp-receipt-input-gap-handoff.md");

describe("receipt input gap handoff documentation", () => {
  it("is explicitly derived from the JSON report and matches current report totals", () => {
    const doc = readFileSync(docPath, "utf8");
    const report = buildReceiptInputGapHandoffReport();

    expect(doc).toContain("This Markdown is derived documentation only.");
    expect(doc).toContain("The machine source of truth is the JSON report");
    expect(doc).toContain(
      "pnpm --dir web exec tsx scripts/backend-readiness/receipt-input-gap-handoff-report.ts",
    );
    expect(doc).toContain(`status = ${report.status}`);
    expect(doc).toContain(
      `totals.officialReceiptPlaceholders = ${report.totals.officialReceiptPlaceholders}`,
    );
    expect(doc).toContain(
      `totals.missingOfficialReceiptInputs = ${report.totals.missingOfficialReceiptInputs}`,
    );
    expect(doc).toContain(
      `totals.acceptedOfficialReceiptInputs = ${report.totals.acceptedOfficialReceiptInputs}`,
    );
    expect(doc).toContain(
      `totals.localSurrogatesAcceptedAsEvidence = ${report.totals.localSurrogatesAcceptedAsEvidence}`,
    );
    expect(doc).toContain(
      `totals.ocrBenchmarkEligibleInputs = ${report.totals.ocrBenchmarkEligibleInputs}`,
    );
    expect(doc).toContain(
      `totals.evaluatorReadyInputs = ${report.totals.evaluatorReadyInputs}`,
    );
    expect(doc).toContain(
      `totals.liveProofReadyInputs = ${report.totals.liveProofReadyInputs}`,
    );

    for (const row of report.receiptGaps) {
      expect(doc).toContain(`receipt_ref = ${row.receiptRef}`);
      expect(doc).toContain(
        `requiredNearMissPressure = ${row.requiredNearMissPressure}`,
      );
    }
  });

  it("does not introduce readiness or evidence claims beyond the JSON report", () => {
    const doc = readFileSync(docPath, "utf8").toLowerCase();
    const forbiddenPositiveClaims = [
      "accepted receipt evidence exists",
      "manual-demo lines are available",
      "ocr benchmark ready",
      "source-resolution update ready",
      "db/import ready",
      "api/frontend ready",
      "railway ready",
      "runtime matching ready",
      "local surrogates accepted as evidence",
    ];

    for (const claim of forbiddenPositiveClaims) {
      expect(doc).not.toContain(claim);
    }

    expect(doc).toContain("does not accept receipt evidence");
    expect(doc).toContain("does not satisfy official receipt input");
    expect(doc).toContain("does not accept receipt evidence, generate manual-demo lines");
  });
});
