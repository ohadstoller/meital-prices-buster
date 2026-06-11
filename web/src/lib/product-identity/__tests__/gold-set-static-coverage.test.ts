import { describe, expect, it } from "vitest";

import {
  buildStaticSourceOfTruthIndex,
  evaluateGoldSetStaticCoverage,
  type GoldSetArtifact,
  type GoldSetCase,
  type StaticSourceOfTruthArtifacts,
} from "..";
import { loadGoldSetArtifact } from "../gold-set-artifact-node";
import { loadStaticSourceOfTruthArtifacts } from "../source-of-truth-artifact-node";

const goldSet = loadGoldSetArtifact();
const sourceTruthArtifacts = loadStaticSourceOfTruthArtifacts();
const sourceTruthIndex = buildStaticSourceOfTruthIndex(sourceTruthArtifacts);

function cloneGoldSet(): GoldSetArtifact {
  return JSON.parse(JSON.stringify(goldSet)) as GoldSetArtifact;
}

function cloneSourceTruthArtifacts(): StaticSourceOfTruthArtifacts {
  return JSON.parse(
    JSON.stringify(sourceTruthArtifacts),
  ) as StaticSourceOfTruthArtifacts;
}

function replaceCase(
  artifact: GoldSetArtifact,
  caseId: string,
  updateCase: (goldCase: GoldSetCase) => GoldSetCase,
): GoldSetArtifact {
  return {
    ...artifact,
    cases: artifact.cases.map((goldCase) =>
      goldCase.case_id === caseId ? updateCase(goldCase) : goldCase,
    ),
  };
}

function caseById(artifact: GoldSetArtifact, caseId: string): GoldSetCase {
  const goldCase = artifact.cases.find((candidate) => candidate.case_id === caseId);

  if (!goldCase) {
    throw new Error(`Missing test case ${caseId}`);
  }

  return goldCase;
}

describe("evaluateGoldSetStaticCoverage", () => {
  it("reports current draft gold-set coverage against the static fixture as blocked-valid", () => {
    const report = evaluateGoldSetStaticCoverage(goldSet, sourceTruthIndex);

    expect(report).toMatchObject({
      status: "blocked_static_gold_set_coverage",
      totals: {
        cases: 52,
        positiveAndBarcodeCases: 38,
        negativeAndAmbiguousCases: 14,
        coveredStaticPositives: 11,
        missingStaticCanonical: 24,
        missingResolvedBarcode: 0,
        missingInactiveBarcodeAlias: 0,
        barcodeLiveProofBlocked: 3,
        safeUnmatchedNegative: 12,
        safeReviewOnlyAmbiguous: 2,
        invalidGoldCaseContracts: 0,
        runtimeEvaluatorReady: 0,
        liveProofReady: 0,
        autoAcceptAllowed: 0,
      },
      mayEvaluateRuntime: false,
      mayActivateAliases: false,
      mayPromoteLiveProof: false,
      mayAutoAccept: false,
    });
    expect(report.caseCoverage).toHaveLength(52);
    expect(report.coverageBlockers).toContain(
      "GC-P03:static_canonical_missing:cp_tara_milk_3pct_1l",
    );
    expect(report.coverageBlockers).toContain(
      "GC-B01:inactive_barcode_alias_static_coverage_only",
    );
    expect(report.coverageBlockers).toContain(
      "GC-N01:negative_case_must_remain_unmatched",
    );
  });

  it("keeps covered positives and barcode positives blocked from runtime use", () => {
    const report = evaluateGoldSetStaticCoverage(goldSet, sourceTruthIndex);
    const positive = report.caseCoverage.find((goldCase) => goldCase.caseId === "GC-P01");
    const barcode = report.caseCoverage.find((goldCase) => goldCase.caseId === "GC-B01");

    expect(positive).toMatchObject({
      status: "covered_static_positive",
      expectedCanonicalKey: "cp_tnuva_milk_3pct_1l",
      staticCanonicalCovered: true,
      staticSourceRowsCovered: 2,
      inactiveBarcodeAliasCovered: false,
      mayEvaluateRuntime: false,
      mayActivateAliases: false,
      mayPromoteLiveProof: false,
      mayAutoAccept: false,
    });
    expect(barcode).toMatchObject({
      status: "blocked_barcode_not_live_proof_allowed",
      expectedCanonicalKey: "cp_tnuva_milk_3pct_1l",
      staticCanonicalCovered: true,
      staticSourceRowsCovered: 2,
      inactiveBarcodeAliasCovered: true,
      resolvedBarcode: "7290004131074",
      mayEvaluateRuntime: false,
      mayActivateAliases: false,
      mayPromoteLiveProof: false,
      mayAutoAccept: false,
    });
  });

  it("uses resolved barcode evidence only and never proof placeholders for alias lookup", () => {
    const fixture = replaceCase(cloneGoldSet(), "GC-B01", (goldCase) => ({
      ...goldCase,
      source_item_code: "7290004131074",
      barcode_evidence: goldCase.barcode_evidence
        ? {
            ...goldCase.barcode_evidence,
            placeholder_source_item_code: "7290004131074",
            resolved_source_item_code: null,
          }
        : null,
    }));
    const report = evaluateGoldSetStaticCoverage(fixture, sourceTruthIndex);
    const barcode = report.caseCoverage.find((goldCase) => goldCase.caseId === "GC-B01");

    expect(barcode).toMatchObject({
      status: "blocked_missing_resolved_barcode",
      staticCanonicalCovered: true,
      inactiveBarcodeAliasCovered: false,
      resolvedBarcode: null,
      blockers: ["resolved_barcode_missing_do_not_use_placeholder"],
    });
    expect(report.totals.missingResolvedBarcode).toBe(1);
  });

  it("treats a resolved barcode alias pointing to a different canonical as invalid", () => {
    const fixture = replaceCase(cloneGoldSet(), "GC-B01", (goldCase) => ({
      ...goldCase,
      barcode_evidence: goldCase.barcode_evidence
        ? {
            ...goldCase.barcode_evidence,
            resolved_source_item_code: "7290002868996",
          }
        : null,
    }));
    const report = evaluateGoldSetStaticCoverage(fixture, sourceTruthIndex);
    const barcode = report.caseCoverage.find((goldCase) => goldCase.caseId === "GC-B01");

    expect(report.status).toBe("invalid_static_gold_set_coverage");
    expect(report.totals.invalidGoldCaseContracts).toBe(1);
    expect(barcode).toMatchObject({
      status: "invalid_gold_case_contract",
      inactiveBarcodeAliasCovered: true,
      resolvedBarcode: "7290002868996",
      blockers: ["inactive_barcode_alias_points_to:cp_tara_cottage_5pct_250g"],
    });
  });

  it("keeps full static canonical and barcode coverage blocked-valid, not runtime-ready", () => {
    const expandedSourceTruth = cloneSourceTruthArtifacts();
    const coveredCanonicalKeys = new Set(
      expandedSourceTruth.fixture.canonical_products.map(
        (product) => product.canonical_key,
      ),
    );
    let nextBarcode = 7_290_000_000_000;

    for (const goldCase of goldSet.cases) {
      const canonicalKey = goldCase.expected_canonical_key;

      if (
        canonicalKey &&
        !coveredCanonicalKeys.has(canonicalKey) &&
        (goldCase.case_type === "positive_alias" ||
          goldCase.case_type === "barcode_positive")
      ) {
        const sourceRowRef = `synthetic-full-coverage#${canonicalKey}`;
        expandedSourceTruth.fixture.canonical_products.push({
          ...expandedSourceTruth.fixture.canonical_products[0],
          canonical_key: canonicalKey,
          canonical_name: canonicalKey,
          normalized_name: canonicalKey,
          shared_global_barcode: String(nextBarcode),
          source_row_refs: [sourceRowRef],
        });
        expandedSourceTruth.fixture.source_product_rows.push({
          ...expandedSourceTruth.fixture.source_product_rows[0],
          canonical_key: canonicalKey,
          source_row_ref: sourceRowRef,
          source_item_code: String(nextBarcode),
        });
        coveredCanonicalKeys.add(canonicalKey);
        nextBarcode += 1;
      }
    }

    const expandedGoldSet = {
      ...cloneGoldSet(),
      cases: cloneGoldSet().cases.map((goldCase) => {
        if (goldCase.case_type !== "barcode_positive" || goldCase.barcode_evidence === null) {
          return goldCase;
        }

        const resolvedBarcode =
          goldCase.barcode_evidence.resolved_source_item_code ??
          String(nextBarcode++);

        if (
          !expandedSourceTruth.fixture.barcode_alias_candidates.some(
            (alias) => alias.normalized_alias === resolvedBarcode,
          )
        ) {
          expandedSourceTruth.fixture.barcode_alias_candidates.push({
            ...expandedSourceTruth.fixture.barcode_alias_candidates[0],
            canonical_key: goldCase.expected_canonical_key ?? "",
            normalized_alias: resolvedBarcode,
          });
        }

        return {
          ...goldCase,
          barcode_evidence: {
            ...goldCase.barcode_evidence,
            resolved_source_item_code: resolvedBarcode,
          },
        };
      }),
    };
    expandedSourceTruth.fixture.validation_summary = {
      ...expandedSourceTruth.fixture.validation_summary,
      canonical_product_count: expandedSourceTruth.fixture.canonical_products.length,
      source_product_row_count: expandedSourceTruth.fixture.source_product_rows.length,
      barcode_alias_candidate_count:
        expandedSourceTruth.fixture.barcode_alias_candidates.length,
    };
    expandedSourceTruth.mappingContract.validation_summary = {
      ...expandedSourceTruth.mappingContract.validation_summary,
      canonical_product_rows_expected:
        expandedSourceTruth.fixture.canonical_products.length,
      source_product_rows_expected: expandedSourceTruth.fixture.source_product_rows.length,
      inactive_alias_rows_expected:
        expandedSourceTruth.fixture.barcode_alias_candidates.length,
    };
    const report = evaluateGoldSetStaticCoverage(
      expandedGoldSet,
      buildStaticSourceOfTruthIndex(expandedSourceTruth),
    );

    expect(report).toMatchObject({
      status: "blocked_complete_static_gold_set_coverage",
      totals: {
        cases: 52,
        positiveAndBarcodeCases: 38,
        missingStaticCanonical: 0,
        missingResolvedBarcode: 0,
        missingInactiveBarcodeAlias: 0,
        invalidGoldCaseContracts: 0,
        runtimeEvaluatorReady: 0,
        liveProofReady: 0,
        autoAcceptAllowed: 0,
      },
      mayEvaluateRuntime: false,
      mayActivateAliases: false,
      mayPromoteLiveProof: false,
      mayAutoAccept: false,
    });
    expect(
      report.caseCoverage
        .filter((goldCase) => goldCase.caseType === "negative_near_miss")
        .every((goldCase) => goldCase.status === "safe_unmatched_negative"),
    ).toBe(true);
  });

  it("surfaces source-truth integrity failures as invalid artifacts", () => {
    const invalidSourceTruth = cloneSourceTruthArtifacts();
    const missingSourceRowRef = caseById(goldSet, "GC-P01").expected_canonical_key;

    invalidSourceTruth.fixture.canonical_products =
      invalidSourceTruth.fixture.canonical_products.map((product) =>
        product.canonical_key === missingSourceRowRef
          ? {
              ...product,
              source_row_refs: ["missing-source-row-ref"],
            }
          : product,
      );

    const report = evaluateGoldSetStaticCoverage(
      goldSet,
      buildStaticSourceOfTruthIndex(invalidSourceTruth),
    );

    expect(report.status).toBe("invalid_static_gold_set_coverage");
    expect(report.coverageBlockers.some((blocker) => blocker.startsWith("source_truth:"))).toBe(
      true,
    );
  });
});
