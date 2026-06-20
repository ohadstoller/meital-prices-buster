import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import {
  createReportCliRunner,
  REPORT_CLI_TEST_TIMEOUT_MS,
} from "../../../../test-utils/report-cli";

const runCli = createReportCliRunner(
  "scripts/product-identity/runtime-candidate-evaluator-report.ts",
);
const tempRoots: string[] = [];

afterEach(() => {
  for (const tempRoot of tempRoots.splice(0)) {
    rmSync(tempRoot, { force: true, recursive: true });
  }
});

describe(
  "runtime candidate evaluator report CLI",
  { timeout: REPORT_CLI_TEST_TIMEOUT_MS },
  () => {
    it("emits read-only guardrail evidence from imported catalog rows", () => {
      const tempRoot = mkdtempSync(path.join(tmpdir(), "runtime-candidate-evaluator-"));
      tempRoots.push(tempRoot);
      const fixturePath = path.join(tempRoot, "catalog-verify.json");
      writeFileSync(
        fixturePath,
        JSON.stringify(
          {
            artifactKind: "selected_store_catalog_expansion_report",
            acceptedCandidatesSample: [
              {
                canonical_key: "cp_catalog_3387390525960",
                canonical_name: "קראנץ דגני בוקר 500 גרם",
                source_rows: [
                  {
                    barcode_kind: "global_ean13",
                    item_price: 27.9,
                    manufacturer_name: "סי. פי. צרפת",
                    normalized_source_item_name: "קראנץ דגני בוקר 500 גרם",
                    quantity_unit: "גרם",
                    quantity_value: 500,
                    source_item_code: "3387390525960",
                    source_item_name: "קראנץ דגני בוקר 500 גרם",
                    source_row_ref:
                      "PriceFull-shufersal#row=27&ItemCode=3387390525960",
                    unit_of_measure: "100 גרם",
                  },
                ],
              },
              {
                canonical_key: "cp_catalog_3451790562990",
                canonical_name: "חמאה מלוחה אלוויר 200 גר",
                source_rows: [
                  {
                    barcode_kind: "global_ean13",
                    item_price: 20.9,
                    manufacturer_name: "סבנסיה",
                    normalized_source_item_name: "חמאה מלוחה אלוויר 200 גר",
                    quantity_unit: "גרם",
                    quantity_value: 200,
                    source_item_code: "3451790562990",
                    source_item_name: "חמאה מלוחה אלוויר 200 גר",
                    source_row_ref:
                      "PriceFull-shufersal#row=30&ItemCode=3451790562990",
                    unit_of_measure: "100 גרם",
                  },
                ],
              },
            ],
          },
          null,
          2,
        ),
      );

      const result = runCli([
        "--catalog-verify",
        fixturePath,
        "--max-positive-cases",
        "1",
        "--format=json",
      ]);
      const report = JSON.parse(result.stdout);

      expect(result.status).toBe(0);
      expect(result.stderr).toBe("");
      expect(report).toMatchObject({
        artifact: "runtime_candidate_evaluator_report",
        status: "runtime_candidate_guardrail_passed",
        counts: {
          guardrailCases: 4,
          positiveMatchCases: 2,
          negativeNoMatchCases: 2,
        },
        capabilityFlags: {
          mayEnableRuntimeCandidateMatching: true,
          mayPersistAliases: false,
          mayWriteDb: false,
        },
      });
      expect(report.guardrail.caseResults.map((result: { caseId: string }) => result.caseId)).toEqual(
        expect.arrayContaining([
          expect.stringContaining("imported-positive-no-code"),
          expect.stringContaining("imported-positive-private-code"),
          expect.stringContaining("imported-negative-global-code"),
        ]),
      );
    });
  },
);
