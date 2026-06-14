import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { buildSelectedProductEvidenceGapReport } from "../selected-product-evidence-gap-report";

const repoRoot = path.join(process.cwd(), "..");
const docPath = path.join(
  repoRoot,
  "docs/data/mvp-selected-product-evidence-gap-report.md",
);

describe("selected-product evidence gap report documentation", () => {
  it("is explicitly derived from the JSON report and matches current report totals", () => {
    const doc = readFileSync(docPath, "utf8");
    const report = buildSelectedProductEvidenceGapReport();

    expect(doc).toContain("This Markdown is derived documentation only.");
    expect(doc).toContain("The machine source of truth is the JSON report");
    expect(doc).toContain(
      "pnpm --dir web exec tsx scripts/backend-readiness/selected-product-evidence-gap-report.ts --format=json",
    );
    expect(doc).toContain(`status = ${report.status}`);

    for (const [key, value] of Object.entries(report.totals)) {
      expect(doc).toContain(`${key} = ${value}`);
    }

    for (const product of report.products) {
      expect(doc).toContain(`\`${product.canonicalKey}\``);
      expect(doc).toContain(product.coverageStatus);
      expect(doc).toContain(product.blockingCategory);
    }

    for (const barcodeCase of report.barcodeCases) {
      expect(doc).toContain(`\`${barcodeCase.caseId}\``);
      expect(doc).toContain(`\`${barcodeCase.canonicalKey}\``);
      expect(doc).toContain(barcodeCase.replacementStatus);
      expect(doc).toContain(barcodeCase.bucket);
      expect(doc).toContain(String(barcodeCase.gateClearAllowed));
    }
  });

  it("does not introduce readiness or evidence claims beyond the JSON report", () => {
    const doc = readFileSync(docPath, "utf8").toLowerCase();
    const forbiddenPositiveClaims = [
      "evaluator ready",
      "aliases activated",
      "runtime matching ready",
      "db/import ready",
      "ocr ready",
      "api/frontend ready",
      "railway ready",
      "live proof ready",
      "barcode gate cleared",
      "receipt evidence accepted",
      "matching-demo input accepted",
    ];

    for (const claim of forbiddenPositiveClaims) {
      expect(doc).not.toContain(claim);
    }

    expect(doc).toContain("does not promote evaluator readiness");
    expect(doc).toContain("activate aliases");
    expect(doc).toContain("run runtime matching");
    expect(doc).toContain("seed/import a database");
    expect(doc).toContain("run ocr");
    expect(doc).toContain("call api/frontend code");
    expect(doc).toContain("change railway");
    expect(doc).toContain("clear live proof");
  });
});
