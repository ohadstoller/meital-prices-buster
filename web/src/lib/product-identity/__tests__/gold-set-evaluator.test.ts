import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

import {
  classifyGoldSetExpectation,
  evaluateGoldSetReadiness,
  type GoldSetArtifact,
  type GoldSetCase,
  type GoldSetCaseType,
} from "..";
import {
  goldSetArtifactPath,
  loadGoldSetArtifact,
} from "../gold-set-artifact-node";

const artifact = loadGoldSetArtifact();

function cloneArtifact(): GoldSetArtifact {
  return JSON.parse(JSON.stringify(artifact)) as GoldSetArtifact;
}

function replaceCase(
  source: GoldSetArtifact,
  caseId: string,
  updateCase: (goldCase: GoldSetCase) => GoldSetCase,
): GoldSetArtifact {
  return {
    ...source,
    cases: source.cases.map((goldCase) =>
      goldCase.case_id === caseId ? updateCase(goldCase) : goldCase,
    ),
  };
}

function casesOfType(caseType: GoldSetCaseType): GoldSetCase[] {
  return artifact.cases.filter((goldCase) => goldCase.case_type === caseType);
}

describe("gold-set artifact loader", () => {
  it("loads the draft artifact from the web cwd", () => {
    expect(goldSetArtifactPath()).toBe(
      path.join(process.cwd(), "..", "docs/data/mvp-gold-set.json"),
    );
    expect(artifact.artifact_version).toBe("1.0");
    expect(artifact.status).toBe("draft_review_required");
    expect(artifact.cases).toHaveLength(52);
    expect(new Set(artifact.cases.map((goldCase) => goldCase.case_id)).size).toBe(
      52,
    );
  });

  it("rejects explicit fixtures with duplicate case ids", () => {
    const tempDir = mkdtempSync(path.join(tmpdir(), "mvp-gold-set-"));
    const tempPath = path.join(tempDir, "duplicate-gold-set.json");
    const duplicateFixture: GoldSetArtifact = {
      ...artifact,
      cases: [
        artifact.cases[0],
        { ...artifact.cases[1], case_id: artifact.cases[0].case_id },
      ],
    };

    try {
      writeFileSync(tempPath, JSON.stringify(duplicateFixture), "utf8");

      expect(() => loadGoldSetArtifact(tempPath)).toThrow(/duplicate case_id/u);
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });
});

describe("evaluateGoldSetReadiness", () => {
  it("reports the current MVP gold set as blocked draft fixture data", () => {
    const report = evaluateGoldSetReadiness(artifact);

    expect(report).toMatchObject({
      artifactVersion: "1.0",
      status: "blocked_draft_gold_set",
      totals: {
        cases: 52,
        intendedPositives: 30,
        barcodePositives: 8,
        nearMissNegatives: 12,
        ambiguousReviewOnly: 2,
        evaluatorReady: 0,
        liveProofReady: 0,
        autoAcceptAllowed: 0,
      },
      failures: [],
    });
    expect(report.cases).toHaveLength(52);
    expect(report.cases.every((goldCase) => !goldCase.mayAutoAccept)).toBe(true);
    expect(report.cases.every((goldCase) => !goldCase.mayEvaluateRuntime)).toBe(true);
    expect(report.cases.every((goldCase) => !goldCase.mayPromoteLiveProof)).toBe(true);
  });

  it("classifies all case types without granting runtime acceptance", () => {
    expect(
      casesOfType("positive_alias").every(
        (goldCase) =>
          classifyGoldSetExpectation(goldCase).expectationKind ===
          "intended_positive",
      ),
    ).toBe(true);
    expect(
      casesOfType("barcode_positive").every(
        (goldCase) =>
          classifyGoldSetExpectation(goldCase).expectationKind ===
          "blocked_barcode_positive",
      ),
    ).toBe(true);
    expect(
      casesOfType("negative_near_miss").every(
        (goldCase) =>
          classifyGoldSetExpectation(goldCase).expectationKind ===
          "blocked_near_miss_negative",
      ),
    ).toBe(true);
    expect(
      casesOfType("ambiguous_no_auto_match").every(
        (goldCase) =>
          classifyGoldSetExpectation(goldCase).expectationKind ===
          "blocked_ambiguous_review",
      ),
    ).toBe(true);
  });

  it("fails closed when a positive alias loses canonical identity or readiness blocker", () => {
    const fixture = replaceCase(cloneArtifact(), "GC-P01", (goldCase) => ({
      ...goldCase,
      expected_canonical_key: null,
      ready_for_evaluator: true,
      review_required: false,
      blockers: goldCase.blockers.filter(
        (blocker) =>
          blocker !== "not_ready_for_evaluator" &&
          blocker !== "not_ready_for_live_proof",
      ),
    }));
    const report = evaluateGoldSetReadiness(fixture);

    expect(report.failures).toContain(
      "GC-P01: positive_alias requires expected_canonical_key.",
    );
    expect(report.failures).toContain(
      "GC-P01: ready_for_evaluator must stay false for the draft scaffold.",
    );
    expect(report.failures).toContain(
      "GC-P01: review_required must stay true for the draft scaffold.",
    );
    expect(report.failures).toContain(
      "GC-P01: blocker not_ready_for_evaluator is required.",
    );
    expect(report.failures).toContain(
      "GC-P01: blocker not_ready_for_live_proof is required.",
    );
  });

  it("keeps barcode positives blocked from live proof and auto acceptance", () => {
    for (const goldCase of casesOfType("barcode_positive")) {
      expect(goldCase.barcode_evidence).not.toBeNull();
      expect(goldCase.barcode_evidence?.placeholder_source_item_code).toBe(
        goldCase.source_item_code,
      );
      expect(goldCase.barcode_evidence?.resolved_source_item_code).not.toBe(
        goldCase.source_item_code,
      );
      expect(goldCase.barcode_evidence?.live_proof_allowed).toBe(false);
      expect(goldCase.blockers).toContain("barcode_live_proof_blocked");
      expect(classifyGoldSetExpectation(goldCase)).toMatchObject({
        expectationKind: "blocked_barcode_positive",
        mayAutoAccept: false,
        mayEvaluateRuntime: false,
        mayPromoteLiveProof: false,
      });
    }
  });

  it("fails closed when barcode evidence is promoted before live proof", () => {
    const fixture = replaceCase(cloneArtifact(), "GC-B01", (goldCase) => ({
      ...goldCase,
      barcode_evidence: goldCase.barcode_evidence
        ? {
            ...goldCase.barcode_evidence,
            live_proof_allowed: true,
          }
        : null,
      auto_accept_allowed: true,
      ready_for_live_proof: true,
    }));
    const report = evaluateGoldSetReadiness(fixture);

    expect(report.failures).toContain(
      "GC-B01: barcode live proof must remain blocked for draft evidence.",
    );
    expect(report.failures).toContain(
      "GC-B01: auto_accept_allowed must stay false for the draft scaffold.",
    );
    expect(report.failures).toContain(
      "GC-B01: ready_for_live_proof must stay false for the draft scaffold.",
    );
  });

  it("keeps near-miss negatives unmatched and rejects false positives", () => {
    for (const goldCase of casesOfType("negative_near_miss")) {
      expect(goldCase.expected_canonical_key).toBeNull();
      expect(goldCase.expected_match_type).toBe("unmatched");
      expect(goldCase.expected_runtime_match_method).toBe("unmatched");
      expect(goldCase.expected_unmatched_reason).not.toBeNull();
      expect(classifyGoldSetExpectation(goldCase).expectationKind).toBe(
        "blocked_near_miss_negative",
      );
    }

    const fixture = replaceCase(cloneArtifact(), "GC-N01", (goldCase) => ({
      ...goldCase,
      expected_canonical_key: "cp_tnuva_milk_3pct_1l",
      expected_decision: "accept",
    }));
    const report = evaluateGoldSetReadiness(fixture);

    expect(report.failures).toContain(
      "GC-N01: negative_near_miss must not expect a canonical key.",
    );
    expect(report.failures).toContain(
      "GC-N01: negative_near_miss must reject, stay unmatched, or need review.",
    );
  });

  it("keeps ambiguous cases manual-review only", () => {
    for (const goldCase of casesOfType("ambiguous_no_auto_match")) {
      expect(goldCase.expected_decision).toBe("needs_review");
      expect(goldCase.expected_canonical_key).toBeNull();
      expect(goldCase.expected_unmatched_reason).toBe("ambiguous_candidates");
      expect(goldCase.blockers).toContain("manual_review_required");
      expect(classifyGoldSetExpectation(goldCase).expectationKind).toBe(
        "blocked_ambiguous_review",
      );
    }

    const fixture = replaceCase(cloneArtifact(), "GC-A01", (goldCase) => ({
      ...goldCase,
      blockers: goldCase.blockers.filter(
        (blocker) => blocker !== "manual_review_required",
      ),
    }));
    const report = evaluateGoldSetReadiness(fixture);

    expect(report.failures).toContain(
      "GC-A01: ambiguous_no_auto_match requires manual_review_required.",
    );
  });
});
