import { describe, expect, it } from "vitest";

import {
  buildRuntimeCandidateEvaluatorReport,
  type ImportedCatalogVerifyReport,
} from "..";

describe("runtime candidate evaluator report", () => {
  it("builds guardrail cases from real imported catalog rows without permitting writes", () => {
    const report = buildRuntimeCandidateEvaluatorReport({
      catalogVerifyReport: importedCatalogFixture(),
      maxPositiveCases: 1,
    });

    expect(report).toMatchObject({
      artifact: "runtime_candidate_evaluator_report",
      status: "runtime_candidate_guardrail_passed",
      counts: {
        guardrailCases: 2,
        importedCatalogCandidates: 2,
        positiveMatchCases: 1,
        negativeNoMatchCases: 1,
      },
      guardrail: {
        status: "guardrail_passed",
        counts: {
          falsePositives: 0,
          wrongCanonicalMatches: 0,
          truePositiveMatches: 1,
          trueNegativeBlocks: 1,
        },
      },
      capabilityFlags: {
        mayEnableRuntimeCandidateMatching: true,
        mayPersistAliases: false,
        mayPromoteBroadLiveProof: false,
        mayWriteDb: false,
      },
    });
    expect(report.blockers).toEqual(
      expect.arrayContaining([
        "runtime_candidate_matches_not_persisted_as_aliases",
        "broad_arbitrary_receipt_support_not_claimed",
      ]),
    );
  });

  it("blocks runtime candidate enablement when no imported catalog cases exist", () => {
    const report = buildRuntimeCandidateEvaluatorReport({
      catalogVerifyReport: { acceptedCandidatesSample: [] },
    });

    expect(report.status).toBe("blocked_no_imported_catalog_cases");
    expect(report.counts.guardrailCases).toBe(0);
    expect(report.capabilityFlags.mayEnableRuntimeCandidateMatching).toBe(false);
    expect(report.blockers).toContain("runtime_candidate_evaluator_cases_missing");
  });
});

function importedCatalogFixture(): ImportedCatalogVerifyReport {
  return {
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
            source_row_ref: "PriceFull-shufersal#row=27&ItemCode=3387390525960",
            unit_of_measure: "100 גרם",
          },
          {
            barcode_kind: "global_ean13",
            item_price: 19.9,
            manufacturer_name: "נסטלה",
            normalized_source_item_name: "קראנץ דגני בוקר בטע",
            quantity_unit: "גרמים",
            quantity_value: 500,
            source_item_code: "3387390525960",
            source_item_name: "קראנץ' דגני בוקר בטע",
            source_row_ref: "PriceFull-rami#row=4773&ItemCode=3387390525960",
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
            source_row_ref: "PriceFull-shufersal#row=30&ItemCode=3451790562990",
            unit_of_measure: "100 גרם",
          },
        ],
      },
    ],
  };
}
