import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import {
  buildGoldSetReviewTriagePacket,
  buildStaticSourceOfTruthIndex,
  evaluateGoldSetStaticCoverage,
  type GoldSetStaticCoverageReport,
} from "..";
import { loadGoldSetArtifact } from "../gold-set-artifact-node";
import { loadStaticSourceOfTruthArtifacts } from "../source-of-truth-artifact-node";

const goldSet = loadGoldSetArtifact();
const sourceTruthIndex = buildStaticSourceOfTruthIndex(
  loadStaticSourceOfTruthArtifacts(),
);
const moduleRoot = path.join(process.cwd(), "src/lib/product-identity");
const scriptPath = path.join(
  process.cwd(),
  "scripts/product-identity/gold-set-review-triage-report.ts",
);

function currentCoverageReport(): GoldSetStaticCoverageReport {
  return evaluateGoldSetStaticCoverage(goldSet, sourceTruthIndex);
}

function currentPacket() {
  return buildGoldSetReviewTriagePacket(currentCoverageReport());
}

function allQueuedCaseIds(packet = currentPacket()): string[] {
  return Object.values(packet.queues).flatMap((queue) =>
    queue.map((item) => item.caseId),
  );
}

function queueCase(packet: ReturnType<typeof currentPacket>, caseId: string) {
  const item = Object.values(packet.queues)
    .flat()
    .find((candidate) => candidate.caseId === caseId);

  if (!item) {
    throw new Error(`Missing queued case ${caseId}`);
  }

  return item;
}

function cloneCoverageReport(): GoldSetStaticCoverageReport {
  return JSON.parse(JSON.stringify(currentCoverageReport())) as GoldSetStaticCoverageReport;
}

describe("buildGoldSetReviewTriagePacket", () => {
  it("projects current static coverage into six blocked-valid review queues", () => {
    const packet = currentPacket();

    expect(packet).toMatchObject({
      status: "blocked_gold_set_review_triage",
      artifactVersion: "1.0",
      sourceReport: {
        goldSetStaticCoverageStatus: "blocked_static_gold_set_coverage",
      },
      totals: {
        cases: 52,
        staticEvidenceReviewable: 11,
        sourceEvidenceMissing: 24,
        barcodeLiveProofBlocked: 3,
        negativeSafety: 12,
        ambiguousManualReview: 2,
        invalidContracts: 0,
        evaluatorReady: 0,
        liveProofReady: 0,
        autoAcceptAllowed: 0,
      },
      partition: {
        assignedCaseCount: 52,
        duplicateCaseIds: [],
        unassignedCaseIds: [],
      },
      invariants: {
        mayEvaluateRuntime: false,
        mayActivateAliases: false,
        mayPromoteLiveProof: false,
        mayAutoAccept: false,
        mutatesArtifacts: false,
        usesDatabase: false,
      },
      exitPolicy: {
        expectedCurrentState: "blocked_valid_gold_set_review_triage",
        exitCode: 0,
        failureReasons: [],
      },
    });
    expect(packet.queues.static_evidence_reviewable).toHaveLength(11);
    expect(packet.queues.source_evidence_missing).toHaveLength(24);
    expect(packet.queues.barcode_live_proof_blocked).toHaveLength(3);
    expect(packet.queues.negative_safety).toHaveLength(12);
    expect(packet.queues.ambiguous_manual_review).toHaveLength(2);
    expect(packet.queues.invalid_contracts).toHaveLength(0);
  });

  it("assigns every static coverage case exactly once", () => {
    const packet = currentPacket();
    const queuedCaseIds = allQueuedCaseIds(packet);
    const uniqueQueuedCaseIds = new Set(queuedCaseIds);
    const sourceOrder = currentCoverageReport().caseCoverage.map((item) => item.caseId);
    const sourceOrderIndex = new Map(
      sourceOrder.map((caseId, index) => [caseId, index]),
    );

    expect(queuedCaseIds).toHaveLength(52);
    expect(uniqueQueuedCaseIds.size).toBe(52);
    expect(packet.partition.duplicateCaseIds).toEqual([]);
    expect(packet.partition.unassignedCaseIds).toEqual([]);
    expect([...uniqueQueuedCaseIds].sort()).toEqual([...sourceOrder].sort());

    for (const queue of Object.values(packet.queues)) {
      const queuePositions = queue.map((item) => sourceOrderIndex.get(item.caseId));

      expect(queuePositions).toEqual([...queuePositions].sort((a, b) => a! - b!));
    }
  });

  it("preserves original coverage status, blockers, evidence fields, and safety flags", () => {
    const packet = currentPacket();

    expect(queueCase(packet, "GC-P01")).toMatchObject({
      coverageStatus: "covered_static_positive",
      reviewAction: "review_static_source_evidence",
      evidenceSummary: {
        staticCanonicalCovered: true,
        staticSourceRowsCovered: 2,
        inactiveBarcodeAliasCovered: false,
        resolvedBarcode: null,
      },
      blockers: ["static_coverage_only_not_runtime_ready"],
      safetyFlags: {
        mayEvaluateRuntime: false,
        mayActivateAliases: false,
        mayPromoteLiveProof: false,
        mayAutoAccept: false,
      },
    });
    expect(queueCase(packet, "GC-P03")).toMatchObject({
      coverageStatus: "blocked_missing_static_canonical",
      reviewAction: "collect_or_scope_source_evidence",
      blockers: ["static_canonical_missing:cp_tara_milk_3pct_1l"],
    });
    expect(queueCase(packet, "GC-B01")).toMatchObject({
      coverageStatus: "blocked_barcode_not_live_proof_allowed",
      reviewAction: "resolve_barcode_or_live_proof_blocker",
      evidenceSummary: {
        staticCanonicalCovered: true,
        staticSourceRowsCovered: 2,
        inactiveBarcodeAliasCovered: true,
        resolvedBarcode: "7290004131074",
      },
      blockers: [
        "inactive_barcode_alias_static_coverage_only",
        "barcode_live_proof_blocked",
      ],
    });
    expect(queueCase(packet, "GC-N01")).toMatchObject({
      coverageStatus: "safe_unmatched_negative",
      reviewAction: "preserve_negative_unmatched",
      blockers: ["negative_case_must_remain_unmatched"],
    });
    expect(queueCase(packet, "GC-A01")).toMatchObject({
      coverageStatus: "safe_review_only_ambiguous",
      reviewAction: "manual_ambiguity_review",
      blockers: ["ambiguous_case_requires_manual_review"],
    });
  });

  it("fails closed when invalid contracts or promoted readiness reach the triage projection", () => {
    const coverage = cloneCoverageReport();
    coverage.status = "invalid_static_gold_set_coverage";
    coverage.totals.invalidGoldCaseContracts = 1;
    coverage.totals.runtimeEvaluatorReady = 1 as 0;
    coverage.caseCoverage[0] = {
      ...coverage.caseCoverage[0],
      status: "invalid_gold_case_contract",
      mayEvaluateRuntime: true as false,
      blockers: ["synthetic invalid contract"],
    };

    const packet = buildGoldSetReviewTriagePacket(coverage);

    expect(packet.status).toBe("invalid_gold_set_review_triage");
    expect(packet.exitPolicy).toMatchObject({
      exitCode: 1,
      failureReasons: expect.arrayContaining([
        "invalid_static_gold_set_coverage",
        "invalid_gold_case_contracts_present",
        "readiness_counts_promoted",
        "promoted_flag:invalid_contracts.GC-P01.mayEvaluateRuntime",
      ]),
    });
    expect(packet.queues.invalid_contracts).toHaveLength(1);
  });

  it("fails closed for duplicate or unassigned queue partitions", () => {
    const duplicateCoverage = cloneCoverageReport();
    duplicateCoverage.caseCoverage[1] = {
      ...duplicateCoverage.caseCoverage[1],
      caseId: duplicateCoverage.caseCoverage[0].caseId,
    };
    const duplicatePacket = buildGoldSetReviewTriagePacket(duplicateCoverage);

    expect(duplicatePacket.status).toBe("invalid_gold_set_review_triage");
    expect(duplicatePacket.partition.duplicateCaseIds).toEqual(["GC-P01"]);
    expect(duplicatePacket.exitPolicy.failureReasons).toContain(
      "partition_duplicate_case_ids",
    );

    const unassignedCoverage = cloneCoverageReport();
    unassignedCoverage.caseCoverage[0] = {
      ...unassignedCoverage.caseCoverage[0],
      status: "synthetic_unknown_status" as never,
    };
    const unassignedPacket = buildGoldSetReviewTriagePacket(unassignedCoverage);

    expect(unassignedPacket.status).toBe("invalid_gold_set_review_triage");
    expect(unassignedPacket.partition.unassignedCaseIds).toEqual(["GC-P01"]);
    expect(unassignedPacket.exitPolicy.failureReasons).toContain(
      "partition_unassigned_case_ids",
    );

    const countDriftCoverage = cloneCoverageReport();
    countDriftCoverage.totals.cases = 99;
    const countDriftPacket = buildGoldSetReviewTriagePacket(countDriftCoverage);

    expect(countDriftPacket.status).toBe("invalid_gold_set_review_triage");
    expect(countDriftPacket.exitPolicy.failureReasons).toContain(
      "partition_case_count_mismatch",
    );
  });

  it("does not import DB, OCR provider, API, frontend, mock, network, or matcher surfaces", () => {
    const sourceText = [
      "gold-set-review-triage.ts",
      "index.ts",
    ]
      .map((fileName) => readFileSync(path.join(moduleRoot, fileName), "utf8").toLowerCase())
      .concat(readFileSync(scriptPath, "utf8").toLowerCase())
      .join("\n");
    const forbiddenFragments = [
      "from \"pg\"",
      "require(\"pg\")",
      "database_url",
      "scripts/db",
      "web/db",
      "db:migrate",
      "db:verify",
      "tesseract",
      "azure",
      "textract",
      "sharp",
      "exif",
      "next/server",
      "@/app",
      "@/components",
      "@/store",
      "mockserviceworker",
      "msw",
      "fetch(",
      "axios",
      "hungarian",
      "munkres",
      "linear-sum-assignment",
    ];

    for (const forbidden of forbiddenFragments) {
      expect(sourceText).not.toContain(forbidden);
    }
    expect(sourceText).toContain("goldsetstaticcoveragereport");
    expect(sourceText).toContain("static_evidence_reviewable");
  });
});
