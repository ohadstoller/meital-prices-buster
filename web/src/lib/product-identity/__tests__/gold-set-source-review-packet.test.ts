import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import {
  buildGoldSetReviewTriagePacket,
  buildGoldSetSourceReviewPacket,
  buildStaticSourceOfTruthIndex,
  evaluateGoldSetStaticCoverage,
  type GoldSetReviewTriagePacket,
  type GoldSetSourceReviewPacket,
  type StaticSourceOfTruthIndex,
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
  "scripts/product-identity/gold-set-source-review-packet-report.ts",
);

function currentTriagePacket(): GoldSetReviewTriagePacket {
  return buildGoldSetReviewTriagePacket(
    evaluateGoldSetStaticCoverage(goldSet, sourceTruthIndex),
  );
}

function currentPacket(): GoldSetSourceReviewPacket {
  return buildGoldSetSourceReviewPacket(
    currentTriagePacket(),
    sourceTruthIndex,
  );
}

function queueCase(
  packet: GoldSetSourceReviewPacket,
  caseId: string,
) {
  const item = Object.values(packet.queues)
    .flat()
    .find((candidate) => candidate.caseId === caseId);

  if (!item) {
    throw new Error(`Missing queued case ${caseId}`);
  }

  return item;
}

function cloneTriagePacket(): GoldSetReviewTriagePacket {
  return JSON.parse(JSON.stringify(currentTriagePacket())) as GoldSetReviewTriagePacket;
}

describe("buildGoldSetSourceReviewPacket", () => {
  it("projects current triage queues into a blocked-valid manual source-review packet", () => {
    const packet = currentPacket();

    expect(packet).toMatchObject({
      status: "blocked_gold_set_source_review_packet",
      artifactVersion: "1.0",
      sourceReports: {
        goldSetReviewTriageStatus: "blocked_gold_set_review_triage",
        goldSetStaticCoverageStatus: "blocked_static_gold_set_coverage",
        staticSourceOfTruthIntegrityFailures: [],
      },
      dataOwnership: {
        queueTruth: "gold_set_review_triage_packet",
        sourceEvidenceTruth: "static_source_of_truth_index",
        evaluatorReadinessTruth: "gold_set_evaluator_readiness_report",
      },
      totals: {
        cases: 52,
        staticEvidenceReviewable: 13,
        sourceEvidenceMissing: 22,
        barcodeLiveProofBlocked: 3,
        negativeSafety: 12,
        ambiguousManualReview: 2,
        invalidContracts: 0,
        evaluatorReady: 0,
        liveProofReady: 0,
        autoAcceptAllowed: 0,
        staticSourceEvidencePresent: 16,
        staticSourceEvidenceMissing: 22,
        staticSourceEvidenceNotRequired: 14,
        invalidSourceEvidence: 0,
      },
      invariants: {
        mayEvaluateRuntime: false,
        mayActivateAliases: false,
        mayPromoteLiveProof: false,
        mayAutoAccept: false,
        mutatesArtifacts: false,
        usesDatabase: false,
        approvesGoldLabels: false,
        mutatesSourceTruth: false,
      },
      exitPolicy: {
        expectedCurrentState: "blocked_valid_gold_set_source_review_packet",
        exitCode: 0,
        failureReasons: [],
      },
    });
    expect(packet.queues.static_evidence_reviewable).toHaveLength(13);
    expect(packet.queues.source_evidence_missing).toHaveLength(22);
    expect(packet.queues.barcode_live_proof_blocked).toHaveLength(3);
    expect(packet.queues.negative_safety).toHaveLength(12);
    expect(packet.queues.ambiguous_manual_review).toHaveLength(2);
    expect(packet.queues.invalid_contracts).toHaveLength(0);
  });

  it("enriches reviewable positive and barcode cases with exact static source evidence", () => {
    const packet = currentPacket();
    const positive = queueCase(packet, "GC-P01");
    const barcode = queueCase(packet, "GC-B01");

    expect(positive).toMatchObject({
      queueId: "static_evidence_reviewable",
      expectedCanonicalKey: "cp_tnuva_milk_3pct_1l",
      sourceEvidence: {
        status: "static_source_evidence_present",
        canonicalKey: "cp_tnuva_milk_3pct_1l",
        canonicalName: "חלב תנובה 3% 1 ליטר",
        sourceRowRefs: [
          "PriceFull7290027600007-007-179-20260610-030000.gz#row=1007&ItemCode=7290004131074",
          "PriceFull7290058140886-055-202606100010.gz#row=4080&ItemCode=7290004131074",
        ],
        sourceRows: [
          {
            chainKey: "shufersal",
            storeRef: "store_shufersal_express_ramat_gan_haraa_152",
            sourceItemCode: "7290004131074",
            barcodeKind: "global_ean13",
            identityFieldStatus: "accepted",
            rowReadiness: "fixture_only_not_import_ready",
          },
          {
            chainKey: "rami_levy",
            storeRef: "store_rami_levy_ramat_hahayal_dvora_127",
            sourceItemCode: "7290004131074",
            barcodeKind: "global_ean13",
            identityFieldStatus: "accepted",
            rowReadiness: "fixture_only_not_import_ready",
          },
        ],
      },
      barcodeAliasEvidence: {
        resolvedBarcode: null,
        status: "inactive_barcode_alias_not_required",
        mayActivate: false,
        mayAutoAccept: false,
        mayMatchRuntime: false,
        mayPromoteLiveProof: false,
      },
    });

    expect(barcode).toMatchObject({
      queueId: "barcode_live_proof_blocked",
      evidenceSummary: {
        inactiveBarcodeAliasCovered: true,
        resolvedBarcode: "7290004131074",
      },
      sourceEvidence: {
        status: "static_source_evidence_present",
        canonicalKey: "cp_tnuva_milk_3pct_1l",
        sourceRowRefs: positive.sourceEvidence.sourceRowRefs,
      },
      barcodeAliasEvidence: {
        resolvedBarcode: "7290004131074",
        status: "inactive_barcode_alias_present",
        canonicalKey: "cp_tnuva_milk_3pct_1l",
        supportingStoreRefs: [
          "store_shufersal_express_ramat_gan_haraa_152",
          "store_rami_levy_ramat_hahayal_dvora_127",
        ],
        mayActivate: false,
        mayAutoAccept: false,
        mayMatchRuntime: false,
        mayPromoteLiveProof: false,
      },
    });
  });

  it("reports missing and safety-only evidence without inventing source refs", () => {
    const packet = currentPacket();
    const missing = queueCase(packet, "GC-P03");
    const negative = queueCase(packet, "GC-N01");
    const ambiguous = queueCase(packet, "GC-A01");

    expect(missing).toMatchObject({
      queueId: "source_evidence_missing",
      expectedCanonicalKey: "cp_tara_milk_3pct_1l",
      sourceEvidence: {
        status: "static_source_evidence_missing",
        canonicalKey: "cp_tara_milk_3pct_1l",
        sourceRowRefs: [],
        sourceRows: [],
        missingReason: "canonical_key_not_in_fixture",
      },
    });
    expect(negative.sourceEvidence).toMatchObject({
      status: "static_source_evidence_not_required",
      canonicalKey: null,
      sourceRowRefs: [],
      sourceRows: [],
      missingReason: "expected_canonical_key_missing",
    });
    expect(ambiguous.sourceEvidence).toMatchObject({
      status: "static_source_evidence_not_required",
      canonicalKey: null,
      sourceRowRefs: [],
      sourceRows: [],
      missingReason: "expected_canonical_key_missing",
    });
  });

  it("keeps every review prompt manual-only with no approving or runtime outcomes", () => {
    const packet = currentPacket();
    const allItems = Object.values(packet.queues).flat();

    expect(allItems).toHaveLength(52);

    for (const item of allItems) {
      expect(item.reviewPrompt.reviewMode).toBe("manual_only");
      expect(item.reviewPrompt.allowedOutcomes).not.toEqual([]);
      expect(item.reviewPrompt.disallowedOutcomes).toEqual([
        "approve_gold_label",
        "auto_accept_match",
        "activate_alias",
        "run_runtime_match",
        "seed_database",
        "promote_live_proof",
      ]);
      expect(item.safetyFlags).toEqual({
        mayEvaluateRuntime: false,
        mayActivateAliases: false,
        mayPromoteLiveProof: false,
        mayAutoAccept: false,
      });
    }
  });

  it("fails closed for invalid triage, source evidence drift, and promoted flags", () => {
    const invalidTriage = cloneTriagePacket();
    invalidTriage.status = "invalid_gold_set_review_triage";
    invalidTriage.exitPolicy.failureReasons = ["synthetic_triage_failure"];

    expect(
      buildGoldSetSourceReviewPacket(invalidTriage, sourceTruthIndex),
    ).toMatchObject({
      status: "invalid_gold_set_source_review_packet",
      exitPolicy: {
        exitCode: 1,
        failureReasons: expect.arrayContaining([
          "synthetic_triage_failure",
          "invalid_gold_set_review_triage",
        ]),
      },
    });

    const countDriftTriage = cloneTriagePacket();
    countDriftTriage.queues.static_evidence_reviewable[0].evidenceSummary.staticSourceRowsCovered = 99;
    expect(
      buildGoldSetSourceReviewPacket(countDriftTriage, sourceTruthIndex).exitPolicy
        .failureReasons,
    ).toContain("source_row_count_mismatch:GC-P01");

    const promotedTriage = cloneTriagePacket();
    promotedTriage.queues.static_evidence_reviewable[0].safetyFlags.mayEvaluateRuntime =
      true as false;
    expect(
      buildGoldSetSourceReviewPacket(promotedTriage, sourceTruthIndex).exitPolicy
        .failureReasons,
    ).toContain(
      "promoted_flag:static_evidence_reviewable.GC-P01.mayEvaluateRuntime",
    );

    const promotedInvariantTriage = cloneTriagePacket();
    promotedInvariantTriage.invariants.mayEvaluateRuntime = true as false;
    promotedInvariantTriage.invariants.usesDatabase = true as false;
    const promotedInvariantPacket = buildGoldSetSourceReviewPacket(
      promotedInvariantTriage,
      sourceTruthIndex,
    );

    expect(promotedInvariantPacket).toMatchObject({
      status: "invalid_gold_set_source_review_packet",
      invariants: {
        mayEvaluateRuntime: false,
        usesDatabase: false,
      },
      exitPolicy: {
        exitCode: 1,
        failureReasons: expect.arrayContaining([
          "promoted_flag:triagePacket.invariants.mayEvaluateRuntime",
          "promoted_flag:triagePacket.invariants.usesDatabase",
        ]),
      },
    });

    const invalidIndex = {
      ...sourceTruthIndex,
      integrityFailures: ["synthetic integrity failure"],
    } as StaticSourceOfTruthIndex;
    expect(
      buildGoldSetSourceReviewPacket(currentTriagePacket(), invalidIndex),
    ).toMatchObject({
      status: "invalid_gold_set_source_review_packet",
      sourceReports: {
        staticSourceOfTruthIntegrityFailures: ["synthetic integrity failure"],
      },
      exitPolicy: {
        failureReasons: expect.arrayContaining([
          "static_source_truth_integrity_failed",
          "invalid_static_source_evidence_present",
        ]),
      },
    });
  });

  it("does not import DB, OCR provider, API, frontend, mock, network, or matcher surfaces", () => {
    const sourceText = [
      "gold-set-source-review-packet.ts",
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
    expect(sourceText).toContain("goldsetreviewtriagepacket");
    expect(sourceText).toContain("staticsourceoftruthindex");
  });
});
