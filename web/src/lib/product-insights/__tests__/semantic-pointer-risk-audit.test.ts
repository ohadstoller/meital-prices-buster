import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { describe, expect, it } from "vitest";

import {
  buildSemanticPointerRiskAudit,
  semanticPointerRiskAuditHash,
  type SemanticPointerRiskCandidate,
} from "@/lib/product-insights/semantic-pointer-risk-audit";
import type { InsightPointerSpec } from "@/lib/product-insights/insight-pointer-proof";
import {
  buildSemanticPointerRiskCompactSourceSnapshot,
  buildSemanticPointerRiskUniverseManifest,
  parseSemanticPointerCollisionRiskAuditArgs,
  readSemanticPointerRiskCompactSourceSnapshot,
} from "../../../../scripts/product-insights/audit-semantic-pointer-collision-risk";

describe("semantic pointer collision-risk audit", () => {
  it("flags the fish-shaped source/canonical containment failure as high risk", () => {
    const result = buildSemanticPointerRiskAudit({
      candidates: [
        candidate({
          canonicalName: "פריכיות 3 דגנים",
          canonicalProductId: "25989",
          pointerId: "fish_like",
          sourceNames: ["פריכיות 3 דג"],
        }),
      ],
      pointerSpecs: [
        spec({
          displayTerm: "דג קפוא",
          pointerId: "fish_like",
          required: [["דג"]],
        }),
      ],
    });

    expect(result.pointers[0]).toMatchObject({
      pointerId: "fish_like",
      signalBand: "high_signal",
      evidence: {
        canonicalMismatchCount: 1,
        sourceDependencyCount: 1,
        strictContainmentCount: 1,
      },
      signals: { displayContextGapTokens: ["קפוא"] },
    });
    expect(result.reviewQueue[0]).toMatchObject({
      canonicalProductId: "25989",
      confirmedBug: false,
      reasonCodes: expect.arrayContaining([
        "observed_source_only_dependency",
        "observed_strict_containment",
      ]),
      reviewState: "heuristic_candidate",
    });
    expect(result.summary.signalCounts).toMatchObject({
      sourceDependency: 1,
      sourceOrSplitDependency: 1,
      strictContainmentCollision: 1,
    });
  });

  it("queues a pure canonical inside-word collision without source dependency", () => {
    const result = buildSemanticPointerRiskAudit({
      candidates: [
        candidate({
          canonicalName: "דגנים",
          canonicalProductId: "25989",
          pointerId: "fish_like",
          sourceNames: ["דגנים"],
        }),
      ],
      pointerSpecs: [
        spec({
          displayTerm: "דג",
          pointerId: "fish_like",
          required: [["דג"]],
        }),
      ],
    });

    expect(result.pointers[0]).toMatchObject({
      pointerId: "fish_like",
      signalBand: "high_signal",
      evidence: {
        canonicalMismatchCount: 1,
        sourceDependencyCount: 0,
        splitFieldCount: 0,
        strictContainmentCount: 1,
      },
    });
    expect(result.reviewQueue).toEqual([
      expect.objectContaining({
        canonicalProductId: "25989",
        pointerId: "fish_like",
        reasonCodes: ["observed_strict_containment"],
      }),
    ]);
    expect(result.summary.signalCounts.strictContainmentCollision).toBe(1);
  });

  it("keeps exact evidence lower-signal and missing evidence insufficient", () => {
    const result = buildSemanticPointerRiskAudit({
      candidates: [
        candidate({
          canonicalName: "קפה נמס",
          canonicalProductId: "1",
          pointerId: "coffee",
          sourceNames: ["קפה נמס 200 גרם"],
        }),
      ],
      pointerSpecs: [
        spec({ displayTerm: "קפה", pointerId: "coffee", required: [["קפה"]] }),
        spec({ displayTerm: "טונה", pointerId: "tuna", required: [["טונה"]] }),
      ],
    });

    expect(result.pointers.find(({ pointerId }) => pointerId === "coffee"))
      .toMatchObject({
        reasonCodes: expect.arrayContaining([
          "no_observed_direct_dependency_signal",
        ]),
        signalBand: "lower_signal",
      });
    expect(result.pointers.find(({ pointerId }) => pointerId === "tuna"))
      .toMatchObject({
        reasonCodes: expect.arrayContaining(["no_frozen_v1_candidates"]),
        signalBand: "insufficient_evidence",
      });
  });

  it("treats blank source aliases as incomplete evidence", () => {
    const result = buildSemanticPointerRiskAudit({
      candidates: [
        {
          canonicalName: "קפה נמס",
          canonicalProductId: "1",
          pointerId: "coffee",
          sourceEvidence: [
            {
              normalizedName: null,
              priceRowCount: 1,
              sourceItemName: "   ",
              sourceProductId: "source-1",
              storeCount: 1,
            },
          ],
        },
      ],
      pointerSpecs: [
        spec({ displayTerm: "קפה", pointerId: "coffee", required: [["קפה"]] }),
      ],
    });

    expect(result.pointers[0]).toMatchObject({
      evidence: { incompleteEvidenceCount: 1 },
      signalBand: "insufficient_evidence",
    });
    expect(result.reviewQueue[0]?.reasonCodes).toContain(
      "insufficient_lexical_evidence",
    );
  });

  it("detects split-field matches, alias disagreement, and pre-dedupe conflicts", () => {
    const result = buildSemanticPointerRiskAudit({
      candidates: [
        {
          canonicalName: "אדום יבש",
          canonicalProductId: "17",
          pointerId: "red_wine",
          sourceEvidence: [
            {
              normalizedName: "אדום",
              priceRowCount: 3,
              sourceItemName: "יין",
              sourceProductId: "source-17",
              storeCount: 2,
            },
          ],
        },
      ],
      conflictClaims: [
        { canonicalProductId: "17", pointerIds: ["red_wine", "wine"] },
      ],
      pointerSpecs: [
        spec({
          displayTerm: "יין אדום",
          pointerId: "red_wine",
          required: [["יין"], ["אדום"]],
        }),
      ],
    });

    expect(result.pointers[0]).toMatchObject({
      evidence: {
        preDedupeOverlapCanonicalCount: 1,
        sourceAliasDisagreementCount: 0,
        splitFieldCount: 1,
      },
      signalBand: "medium_signal",
    });
    expect(result.reviewQueue[0]?.overlappingPointerIds).toEqual(["wine"]);
    expect(result.summary.signalCounts).toMatchObject({
      sourceDependency: 0,
      sourceOrSplitDependency: 1,
      splitField: 1,
    });
  });

  it("compares outcomes between source aliases instead of raw and normalized forms", () => {
    const pointerSpec = spec({
      displayTerm: "דג",
      pointerId: "fish_like",
      required: [["דג"]],
    });
    const oneAlias = buildSemanticPointerRiskAudit({
      candidates: [
        {
          canonicalName: "פריכיות דגנים",
          canonicalProductId: "31",
          pointerId: "fish_like",
          sourceEvidence: [
            {
              normalizedName: "ד ג",
              priceRowCount: 1,
              sourceItemName: "דג",
              sourceProductId: "source-31-a",
              storeCount: 1,
            },
          ],
        },
      ],
      pointerSpecs: [pointerSpec],
    });
    const twoAliases = buildSemanticPointerRiskAudit({
      candidates: [
        {
          canonicalName: "פריכיות דגנים",
          canonicalProductId: "32",
          pointerId: "fish_like",
          sourceEvidence: [
            {
              normalizedName: "ד ג",
              priceRowCount: 1,
              sourceItemName: "דג",
              sourceProductId: "source-32-a",
              storeCount: 1,
            },
            {
              normalizedName: "פריכיות",
              priceRowCount: 1,
              sourceItemName: "פריכיות",
              sourceProductId: "source-32-b",
              storeCount: 1,
            },
          ],
        },
      ],
      pointerSpecs: [pointerSpec],
    });

    expect(oneAlias.pointers[0]?.evidence.sourceAliasDisagreementCount).toBe(0);
    expect(oneAlias.reviewQueue[0]?.reasonCodes).not.toContain(
      "observed_source_alias_disagreement",
    );
    expect(twoAliases.pointers[0]?.evidence.sourceAliasDisagreementCount).toBe(1);
    expect(twoAliases.reviewQueue[0]?.reasonCodes).toContain(
      "observed_source_alias_disagreement",
    );
  });

  it("keeps matching and non-matching aliases in the bounded review evidence", () => {
    const result = buildSemanticPointerRiskAudit({
      candidates: [
        {
          canonicalName: "פריכיות דגנים",
          canonicalProductId: "33",
          pointerId: "fish_like",
          sourceEvidence: [
            ...Array.from({ length: 6 }, (_, index) => ({
              normalizedName: "דג",
              priceRowCount: 1,
              sourceItemName: "דג",
              sourceProductId: `source-33-${index}`,
              storeCount: 1,
            })),
            {
              normalizedName: "פריכיות",
              priceRowCount: 1,
              sourceItemName: "פריכיות",
              sourceProductId: "source-33-z",
              storeCount: 1,
            },
          ],
        },
      ],
      pointerSpecs: [
        spec({
          displayTerm: "דג",
          pointerId: "fish_like",
          required: [["דג"]],
        }),
      ],
    });

    expect(result.reviewQueue[0]?.sourceExamples).toHaveLength(5);
    expect(
      result.reviewQueue[0]?.sourceExamples.map(({ requiredMatch }) =>
        requiredMatch,
      ),
    ).toEqual(expect.arrayContaining([true, false]));
    expect(result.reviewQueue[0]?.sourceExamples[1]).toMatchObject({
      requiredMatch: false,
      sourceProductId: "source-33-z",
    });
  });

  it("checks strict containment only for required groups the canonical name misses", () => {
    const result = buildSemanticPointerRiskAudit({
      candidates: [
        candidate({
          canonicalName: "מים סאן בנדטו",
          canonicalProductId: "37480",
          pointerId: "bottled_water",
          sourceNames: ["מים מינרליים סאן בנדטו"],
        }),
      ],
      pointerSpecs: [
        spec({
          displayTerm: "מים מינרליים",
          pointerId: "bottled_water",
          required: [["מים", "מי"], ["מינרליים"]],
        }),
      ],
    });

    expect(result.pointers[0]).toMatchObject({
      evidence: {
        sourceDependencyCount: 1,
        strictContainmentCount: 0,
      },
    });
    expect(result.reviewQueue[0]?.reasonCodes).not.toContain(
      "observed_strict_containment",
    );
  });

  it("is deterministic under input ordering and uses pointerId for stable ties", () => {
    const specs = [
      spec({ displayTerm: "קפה", pointerId: "coffee", required: [["קפה"]] }),
      spec({ displayTerm: "טונה", pointerId: "tuna", required: [["טונה"]] }),
    ];
    const candidates = [
      candidate({
        canonicalName: "קפה",
        canonicalProductId: "1",
        pointerId: "coffee",
        sourceNames: ["קפה"],
      }),
      candidate({
        canonicalName: "טונה",
        canonicalProductId: "2",
        pointerId: "tuna",
        sourceNames: ["טונה"],
      }),
    ];
    const first = buildSemanticPointerRiskAudit({ candidates, pointerSpecs: specs });
    const second = buildSemanticPointerRiskAudit({
      candidates: [...candidates].reverse(),
      pointerSpecs: [...specs].reverse(),
    });

    expect(semanticPointerRiskAuditHash("test", first)).toBe(
      semanticPointerRiskAuditHash("test", second),
    );
    expect(first.pointers.map(({ pointerId }) => pointerId)).toEqual([
      "coffee",
      "tuna",
    ]);
  });

  it("ranks globally by priority instead of forcing every medium band above lower-signal rows", () => {
    const result = buildSemanticPointerRiskAudit({
      candidates: [
        {
          canonicalName: "אדום יבש",
          canonicalProductId: "200",
          pointerId: "split_medium",
          sourceEvidence: [
            {
              normalizedName: "אדום",
              priceRowCount: 1,
              sourceItemName: "יין",
              sourceProductId: "source-200",
              storeCount: 1,
            },
          ],
        },
        ...Array.from({ length: 100 }, (_, index) =>
          candidate({
            canonicalName: "פסטרמה",
            canonicalProductId: String(300 + index),
            pointerId: "high_exposure",
            sourceNames: ["פסטרמה"],
          }),
        ),
      ],
      pointerSpecs: [
        spec({
          displayTerm: "פסטרמה",
          pointerId: "high_exposure",
          required: [["פסטרמה"]],
        }),
        spec({
          displayTerm: "יין אדום",
          pointerId: "split_medium",
          required: [["יין"], ["אדום"]],
        }),
      ],
    });

    expect(result.pointers.map(({ pointerId }) => pointerId)).toEqual([
      "high_exposure",
      "split_medium",
    ]);
    expect(result.pointers[0]).toMatchObject({ signalBand: "lower_signal" });
    expect(result.pointers[1]).toMatchObject({ signalBand: "medium_signal" });
    expect(result.pointers[0]!.reviewPriorityScore).toBeGreaterThan(
      result.pointers[1]!.reviewPriorityScore,
    );
  });

  it("keeps symmetric conflicts as pair evidence without attributing defect risk", () => {
    const result = buildSemanticPointerRiskAudit({
      candidates: [
        candidate({
          canonicalName: "קטשופ",
          canonicalProductId: "42",
          pointerId: "conflict_only",
          sourceNames: ["קטשופ"],
        }),
      ],
      conflictClaims: [
        {
          canonicalProductId: "42",
          pointerIds: ["conflict_only", "broad_pointer"],
        },
      ],
      pointerSpecs: [
        spec({
          displayTerm: "קטשופ",
          pointerId: "conflict_only",
          required: [["קטשופ"]],
        }),
      ],
    });

    expect(
      result.pointers.find(({ pointerId }) => pointerId === "conflict_only"),
    ).toMatchObject({
      evidence: { preDedupeOverlapCanonicalCount: 1 },
      reasonCodes: expect.arrayContaining(["pre_dedupe_cross_pointer_overlap"]),
      lexicalSignalScore: 0,
      signalBand: "lower_signal",
    });
  });

  it("keeps the lower band free of any observed source dependency", () => {
    const buildBoundaryCandidates = (
      pointerId: string,
      startId: number,
      mismatchCount: number,
    ) =>
      Array.from({ length: 101 }, (_, index) =>
        candidate({
          canonicalName: index < mismatchCount ? `מוצר ${index}` : "פסטרמה",
          canonicalProductId: String(startId + index),
          pointerId,
          sourceNames: ["פסטרמה"],
        }),
      );
    const result = buildSemanticPointerRiskAudit({
      candidates: [
        ...buildBoundaryCandidates("zero_dependencies", 1000, 0),
        ...buildBoundaryCandidates("one_dependency", 2000, 1),
      ],
      pointerSpecs: [
        spec({
          displayTerm: "פסטרמה",
          pointerId: "zero_dependencies",
          required: [["פסטרמה"]],
        }),
        spec({
          displayTerm: "פסטרמה",
          pointerId: "one_dependency",
          required: [["פסטרמה"]],
        }),
      ],
    });

    expect(
      result.pointers.find(({ pointerId }) => pointerId === "zero_dependencies"),
    ).toMatchObject({
      evidence: { sourceDependencyCount: 0 },
      signalBand: "lower_signal",
    });
    expect(
      result.pointers.find(({ pointerId }) => pointerId === "one_dependency"),
    ).toMatchObject({
      evidence: { sourceDependencyCount: 1 },
      signalBand: "medium_signal",
    });
  });

  it("does not call a heuristic queue entry a confirmed bug", () => {
    const pointerSpec = spec({
      displayTerm: "דג",
      pointerId: "fish",
      required: [["דג"]],
    });
    const riskCandidate = candidate({
      canonicalName: "דגנים",
      canonicalProductId: "9",
      pointerId: "fish",
      sourceNames: ["דג"],
    });
    const heuristic = buildSemanticPointerRiskAudit({
      candidates: [riskCandidate],
      pointerSpecs: [pointerSpec],
    });
    const incident = buildSemanticPointerRiskAudit({
      candidates: [riskCandidate],
      knownIncidents: [
        {
          canonicalProductId: "9",
          pointerId: "fish",
          reviewState: "active_target_confirmed",
        },
      ],
      pointerSpecs: [pointerSpec],
    });

    expect(heuristic.summary.confirmedBugCount).toBe(0);
    expect(heuristic.reviewQueue[0]?.reviewState).toBe("heuristic_candidate");
    expect(incident.pointers[0]?.signalBand).toBe("incident");
    expect(incident.summary.confirmedBugCount).toBe(1);
  });

  it("parses only explicit read/report paths and rejects unknown CLI options", () => {
    const options = parseSemanticPointerCollisionRiskAuditArgs([
      "--source-snapshot-manifest",
      "docs/source-snapshot.json",
      "--output-dir",
      "docs/audit",
    ]);

    expect(options).toMatchObject({
      outputDir: expect.stringMatching(/\/docs\/audit$/u),
      rebuildSourceSnapshot: false,
      sourceSnapshotManifestPath: expect.stringMatching(
        /\/docs\/source-snapshot\.json$/u,
      ),
    });
    expect(() =>
      parseSemanticPointerCollisionRiskAuditArgs([
        "--raw-candidates",
        "docs/candidates.jsonl",
      ]),
    ).toThrow("require --rebuild-source-snapshot");
    expect(
      parseSemanticPointerCollisionRiskAuditArgs([
        "--rebuild-source-snapshot",
        "--raw-candidates",
        "docs/candidates.jsonl",
        "--raw-anchors",
        "docs/anchors.jsonl",
      ]),
    ).toMatchObject({
      rawAnchorsPath: expect.stringMatching(/\/docs\/anchors\.jsonl$/u),
      rawCandidatesPath: expect.stringMatching(
        /\/docs\/candidates\.jsonl$/u,
      ),
      rebuildSourceSnapshot: true,
    });
    expect(() =>
      parseSemanticPointerCollisionRiskAuditArgs(["--database-url", "secret"]),
    ).toThrow("Unknown argument");
  });

  it("binds the compact audit universe to exact per-pointer ID sets", () => {
    const pointerSpecs = {
      authority:
        "current_code_registry:INSIGHT_POINTER_PROOF_SPECS" as const,
      sha256: `sha256:${"c".repeat(64)}`,
    };
    const snapshot = buildSemanticPointerRiskCompactSourceSnapshot({
      candidates: [],
      conflictClaims: [],
      manifestPath: "/tmp/risk-audit-source/manifest.json",
      pointerSpecs,
    });
    const inputs = {
      compactSourceSnapshot: {
        candidates: snapshot.manifest.compactInputs.candidates,
        conflictClaims: snapshot.manifest.compactInputs.conflictClaims,
        manifest: {
          path: "/tmp/risk-audit-source/manifest.json",
          sha256: `sha256:${"d".repeat(64)}`,
        },
        sourceSnapshotId: snapshot.manifest.sourceSnapshotId,
      },
      pointerSpecs,
      rawProvenance: snapshot.manifest.rawProvenance,
    };
    const manifest = buildSemanticPointerRiskUniverseManifest(
      [
        candidate({
          canonicalName: "קפה",
          canonicalProductId: "2",
          pointerId: "coffee",
          sourceNames: ["קפה"],
        }),
        candidate({
          canonicalName: "קפה נמס",
          canonicalProductId: "1",
          pointerId: "coffee",
          sourceNames: ["קפה נמס"],
        }),
        candidate({
          canonicalName: "דג קפוא",
          canonicalProductId: "3",
          pointerId: "frozen_fish",
          sourceNames: ["דג קפוא"],
        }),
      ],
      [{ canonicalProductId: "2", pointerIds: ["coffee", "tea"] }],
      inputs,
    );

    expect(manifest.pointerUniverses).toEqual([
      expect.objectContaining({
        candidateCanonicalCount: 2,
        pointerId: "coffee",
      }),
    ]);
    expect(manifest.conflictUniverse.claimCount).toBe(1);
    expect(manifest.sourceSnapshot).toEqual({
      compactInputs: inputs.compactSourceSnapshot,
      pointerSpecs,
      rawProvenance: snapshot.manifest.rawProvenance,
    });
    expect(manifest.sourceSnapshotId).toMatch(/^sha256:[a-f0-9]{64}$/u);
    expect(manifest.universeHash).toMatch(/^sha256:[a-f0-9]{64}$/u);
  });

  it("builds the same compact source bytes regardless of raw row order", () => {
    const candidates = [
      candidate({
        canonicalName: "תה",
        canonicalProductId: "2",
        pointerId: "tea",
        sourceNames: ["תה ירוק", "תה"],
      }),
      candidate({
        canonicalName: "קפה",
        canonicalProductId: "1",
        pointerId: "coffee",
        sourceNames: ["קפה"],
      }),
    ];
    const conflictClaims = [
      { canonicalProductId: "2", pointerIds: ["tea", "coffee"] },
    ];
    const pointerSpecs = compactPointerSpecs();
    const first = buildSemanticPointerRiskCompactSourceSnapshot({
      candidates,
      conflictClaims,
      manifestPath: "/tmp/risk-audit-source/manifest.json",
      pointerSpecs,
    });
    const second = buildSemanticPointerRiskCompactSourceSnapshot({
      candidates: [...candidates].reverse().map((entry) => ({
        ...entry,
        sourceEvidence: [...entry.sourceEvidence].reverse(),
      })),
      conflictClaims: conflictClaims.map((claim) => ({
        ...claim,
        pointerIds: [...claim.pointerIds].reverse(),
      })),
      manifestPath: "/tmp/risk-audit-source/manifest.json",
      pointerSpecs,
    });

    expect(second.candidatesText).toBe(first.candidatesText);
    expect(second.conflictClaimsText).toBe(first.conflictClaimsText);
    expect(second.manifest).toEqual(first.manifest);
  });

  it("fails closed for tampered or missing tracked compact inputs", async () => {
    const fixture = await writeCompactSourceFixture();
    try {
      await expect(
        readSemanticPointerRiskCompactSourceSnapshot(
          fixture.manifestPath,
          fixture.pointerSpecs,
        ),
      ).resolves.toMatchObject({ candidates: [{ canonicalProductId: "1" }] });

      await writeFile(fixture.candidatesPath, `${fixture.candidatesText} `);
      await expect(
        readSemanticPointerRiskCompactSourceSnapshot(
          fixture.manifestPath,
          fixture.pointerSpecs,
        ),
      ).rejects.toThrow("Compact candidates hash mismatch");

      await writeFile(fixture.candidatesPath, fixture.candidatesText);
      await rm(fixture.conflictClaimsPath);
      await expect(
        readSemanticPointerRiskCompactSourceSnapshot(
          fixture.manifestPath,
          fixture.pointerSpecs,
        ),
      ).rejects.toThrow("Unable to read compact conflict claims");
    } finally {
      await rm(fixture.root, { force: true, recursive: true });
    }
  });

  it("fails closed when canonical compact data hashes do not match", async () => {
    const fixture = await writeCompactSourceFixture();
    try {
      const manifestBase = Object.fromEntries(
        Object.entries(fixture.manifest).filter(
          ([key]) => key !== "sourceSnapshotId",
        ),
      ) as Omit<typeof fixture.manifest, "sourceSnapshotId">;
      manifestBase.compactInputs.candidates.dataHash =
        `sha256:${"0".repeat(64)}`;
      const tamperedManifest = {
        ...manifestBase,
        sourceSnapshotId: semanticPointerRiskAuditHash(
          "risk_audit_compact_source_snapshot",
          manifestBase,
        ),
      };
      await writeFile(
        fixture.manifestPath,
        `${JSON.stringify(tamperedManifest, null, 2)}\n`,
      );

      await expect(
        readSemanticPointerRiskCompactSourceSnapshot(
          fixture.manifestPath,
          fixture.pointerSpecs,
        ),
      ).rejects.toThrow("canonical-data hash mismatch");
    } finally {
      await rm(fixture.root, { force: true, recursive: true });
    }
  });
});

function spec(input: {
  displayTerm: string;
  pointerId: string;
  required: string[][];
}): InsightPointerSpec {
  return {
    ambiguousTokenGroups: [],
    displayTerm: input.displayTerm,
    notes: "test pointer",
    pointerId: input.pointerId,
    reasonCategory: "market_concentration",
    requiredTokenGroups: input.required.map(([token, ...variants]) => ({
      token: token!,
      ...(variants.length > 0 ? { variants } : {}),
    })),
    requiredTokens: input.required.map(([token]) => token!),
  };
}

function candidate(input: {
  canonicalName: string;
  canonicalProductId: string;
  pointerId: string;
  sourceNames: string[];
}): SemanticPointerRiskCandidate {
  return {
    canonicalName: input.canonicalName,
    canonicalProductId: input.canonicalProductId,
    pointerId: input.pointerId,
    sourceEvidence: input.sourceNames.map((sourceItemName, index) => ({
      normalizedName: sourceItemName,
      priceRowCount: 10 + index,
      sourceItemName,
      sourceProductId: `source-${input.canonicalProductId}-${index}`,
      storeCount: 5 + index,
    })),
  };
}

function compactPointerSpecs() {
  return {
    authority:
      "current_code_registry:INSIGHT_POINTER_PROOF_SPECS" as const,
    sha256: `sha256:${"c".repeat(64)}`,
  };
}

async function writeCompactSourceFixture() {
  const root = await mkdtemp(path.join(tmpdir(), "risk-audit-source-"));
  const manifestPath = path.join(root, "manifest.json");
  const pointerSpecs = compactPointerSpecs();
  const snapshot = buildSemanticPointerRiskCompactSourceSnapshot({
    candidates: [
      candidate({
        canonicalName: "קפה",
        canonicalProductId: "1",
        pointerId: "coffee",
        sourceNames: ["קפה"],
      }),
    ],
    conflictClaims: [
      { canonicalProductId: "1", pointerIds: ["coffee", "tea"] },
    ],
    manifestPath,
    pointerSpecs,
  });
  const candidatesPath = snapshot.manifest.compactInputs.candidates.path;
  const conflictClaimsPath =
    snapshot.manifest.compactInputs.conflictClaims.path;
  await mkdir(root, { recursive: true });
  await Promise.all([
    writeFile(candidatesPath, snapshot.candidatesText),
    writeFile(conflictClaimsPath, snapshot.conflictClaimsText),
    writeFile(manifestPath, `${JSON.stringify(snapshot.manifest, null, 2)}\n`),
  ]);
  return {
    candidatesPath,
    candidatesText: snapshot.candidatesText,
    conflictClaimsPath,
    manifest: snapshot.manifest,
    manifestPath,
    pointerSpecs,
    root,
  };
}
