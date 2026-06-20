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
      maxSourceRowsPerCandidate: 2,
    });

    expect(report).toMatchObject({
      artifact: "runtime_candidate_evaluator_report",
      status: "runtime_candidate_guardrail_passed",
      counts: {
        guardrailCases: 8,
        importedCatalogCandidates: 2,
        positiveMatchCases: 4,
        negativeNoMatchCases: 4,
      },
      guardrail: {
        status: "guardrail_passed",
        counts: {
          falsePositives: 0,
          wrongCanonicalMatches: 0,
          truePositiveMatches: 4,
          trueNegativeBlocks: 4,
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
    expect(report.guardrail.caseResults.map((result) => result.caseId)).toEqual(
      expect.arrayContaining([
        expect.stringContaining("imported-positive-no-code"),
        expect.stringContaining("imported-positive-private-code"),
        expect.stringContaining("imported-negative-global-code"),
      ]),
    );
    expect(
      report.guardrail.caseResults.find((result) =>
        result.caseId.includes("imported-negative-global-code"),
      ),
    ).toMatchObject({
      status: "true_negative",
      blockers: expect.arrayContaining(["receipt_source_code_requires_exact_match"]),
    });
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

  it("does not count indistinguishable token-bag labels as hard negatives", () => {
    const report = buildRuntimeCandidateEvaluatorReport({
      catalogVerifyReport: {
        acceptedCandidatesSample: [
          {
            canonical_key: "cp_orbit_mint",
            canonical_name: "מסטיק אורביט מנטה 64 גרם",
            source_rows: [
              {
                barcode_kind: "global_ean13",
                normalized_source_item_name: "מסטיק אורביט בקבוקון",
                source_item_code: "4009900403023",
                source_item_name: "מסטיק אורביט בקבוקון",
              },
            ],
          },
          {
            canonical_key: "cp_orbit_peppermint",
            canonical_name: "אורביט פפרמינט בקבוק 64 גרם",
            source_rows: [
              {
                barcode_kind: "global_ean13",
                normalized_source_item_name: "אורביט מסטיק בקבוקון",
                source_item_code: "4009900412087",
                source_item_name: "אורביט מסטיק בקבוקון",
              },
            ],
          },
        ],
      },
      maxPositiveCases: 1,
      maxSourceRowsPerCandidate: 1,
    });

    expect(report.counts).toMatchObject({
      guardrailCases: 3,
      positiveMatchCases: 2,
      negativeNoMatchCases: 1,
    });
    expect(report.guardrail.counts).toMatchObject({
      falseNegatives: 2,
      falsePositives: 0,
      truePositiveMatches: 0,
      trueNegativeBlocks: 1,
    });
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
