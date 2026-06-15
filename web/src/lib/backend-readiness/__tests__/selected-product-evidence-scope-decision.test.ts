import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { buildSelectedProductEvidenceGapReportFromArtifact } from "../selected-product-evidence-gap-report";
import {
  buildSelectedProductEvidenceScopeDecisionReport,
  buildSelectedProductEvidenceScopeDecisionReportFromGapReport,
} from "../selected-product-evidence-scope-decision";

const repoRoot = path.join(process.cwd(), "..");
const evidencePath = path.join(
  repoRoot,
  "docs/data/mvp-source-resolution-evidence.json",
);
const artifact = JSON.parse(readFileSync(evidencePath, "utf8")) as Record<
  string,
  unknown
>;

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

describe("selected-product evidence scope decision", () => {
  it("records MVP selected-product scope without enabling downstream readiness", () => {
    const report = buildSelectedProductEvidenceScopeDecisionReport();

    expect(report).toMatchObject({
      artifactKind: "db_independent_selected_product_evidence_scope_decision",
      artifactVersion: "1.0",
      status: "blocked_selected_product_evidence_scope_decision",
      sourceReports: {
        selectedProductEvidenceGapStatus:
          "blocked_selected_product_evidence_gap_report",
        selectedProductEvidenceGapExpectedState:
          "blocked_valid_selected_product_evidence_gap_report",
        selectedProductEvidenceGapExitCode: 0,
        selectedProductEvidenceGapFailureReasonCount: 0,
      },
      aggregateReadiness: {
        selectedProductScopeRecorded: true,
        mayPromoteEvaluatorReady: false,
        mayUseForRuntimeMatching: false,
        mayActivateAliases: false,
        maySeedDb: false,
        mayRunImport: false,
        mayRunOcr: false,
        mayUseApiOrFrontend: false,
        mayUseRailway: false,
        mayPromoteLiveProof: false,
      },
      totals: {
        canonicalProducts: 24,
        staticCandidateOnlyProducts: 9,
        oneChainGapBlockedProducts: 5,
        conflictBlockedProducts: 5,
        missingOrInsufficientBlockedProducts: 5,
        unresolvedOrBlockedProducts: 15,
        acceptedSourceRowsRetained: 23,
        evaluatorReadyProducts: 0,
        importReadyProducts: 0,
        runtimeReadyProducts: 0,
        liveProofReadyProducts: 0,
      },
      exitPolicy: {
        expectedCurrentState:
          "blocked_valid_selected_product_evidence_scope_decision",
        exitCode: 0,
        failureReasons: [],
      },
    });
    expect(report.invalidReasons).toEqual([]);
    expect(report.staticCandidateOnlyProductKeys).toEqual([
      "cp_tnuva_milk_3pct_1l",
      "cp_tara_cottage_5pct_250g",
      "cp_tnuva_white_cheese_5pct_250g",
      "cp_tnuva_sour_cream_15pct_200ml",
      "cp_tnuva_butter_200g",
      "cp_large_eggs_12",
      "cp_osem_spaghetti_500g",
      "cp_hashachar_spread_500g",
      "cp_osem_bamba_80g",
    ]);
  });

  it("classifies representative products into explicit blocked scope dispositions", () => {
    const report = buildSelectedProductEvidenceScopeDecisionReport();

    expect(
      report.products.find(
        (product) => product.canonicalKey === "cp_tnuva_milk_3pct_1l",
      ),
    ).toMatchObject({
      coverageStatus: "resolved",
      acceptedChainCount: 2,
      scopeDisposition:
        "keep_static_candidate_blocked_until_receipt_import_false_positive_gates",
      mvpProofUse: "static_candidate_only_not_evaluator_ready",
      requiredNextAction:
        "await_receipt_import_policy_false_positive_and_evaluator_preflight",
      downstreamCapabilityFlags: {
        evaluatorReady: false,
        importReady: false,
        runtimeMatchReady: false,
        aliasActivationReady: false,
        liveProofReady: false,
      },
    });
    expect(
      report.products.find(
        (product) => product.canonicalKey === "cp_tnuva_cottage_5pct_250g",
      ),
    ).toMatchObject({
      coverageStatus: "partial",
      acceptedChainCount: 1,
      scopeDisposition: "keep_one_chain_gap_blocked",
      requiredNextAction:
        "collect_second_chain_source_row_or_explicit_scope_decision",
    });
    expect(
      report.products.find(
        (product) => product.canonicalKey === "cp_starkist_tuna_oil_160g",
      ),
    ).toMatchObject({
      coverageStatus: "conflict",
      acceptedChainCount: 0,
      scopeDisposition: "keep_conflict_blocked_for_source_review",
      requiredNextAction: "resolve_source_identity_conflict_or_explicit_scope_out",
    });
    expect(
      report.products.find((product) => product.canonicalKey === "cp_flour_1kg"),
    ).toMatchObject({
      coverageStatus: "missing",
      acceptedChainCount: 0,
      scopeDisposition: "keep_missing_or_insufficient_blocked",
      requiredNextAction: "collect_source_rows_or_explicit_scope_out",
    });
  });

  it("fails closed when the upstream gap report drifts or becomes invalid", () => {
    const drifted = clone(artifact);
    const selectedProductCoverage = drifted.selected_product_coverage as Array<
      Record<string, unknown>
    >;

    selectedProductCoverage.pop();
    selectedProductCoverage[0].coverage_status = "partial";

    const gapReport = buildSelectedProductEvidenceGapReportFromArtifact(drifted);
    const report =
      buildSelectedProductEvidenceScopeDecisionReportFromGapReport(gapReport);

    expect(report.status).toBe("invalid_selected_product_evidence_scope_decision");
    expect(report.aggregateReadiness.selectedProductScopeRecorded).toBe(false);
    expect(report.exitPolicy.exitCode).toBe(1);
    expect(report.invalidReasons).toEqual(
      expect.arrayContaining([
        "selected_product_gap_status:invalid_selected_product_evidence_gap_report",
        "selected_product_gap_exit_code:1",
        "selected_product_scope_total_drift:canonicalProducts:23",
        "selected_product_scope_total_drift:staticCandidateOnlyProducts:8",
      ]),
    );
  });
});
