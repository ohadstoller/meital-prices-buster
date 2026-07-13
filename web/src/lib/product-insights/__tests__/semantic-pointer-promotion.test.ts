import { describe, expect, it, vi } from "vitest";

import {
  assertPromotionCandidatesMatchCorpus,
  assertPromotionLiveStateMatchesPacket,
  buildSemanticPointerDatabaseIdentityHash,
  buildSemanticPointerPromotionProposal,
  buildSemanticPointerPromotionPacketHash,
  buildSemanticPointerPromotionPayloadHash,
  finalizeSemanticPointerPromotionPacket,
  readSemanticPointerCorpusEvidence,
  validateSemanticPointerPromotionPacket,
  type SemanticPointerPromotionPacket,
} from "../semantic-pointer-promotion";
import type { SemanticPointerCorpusCase } from "../semantic-pointer-corpus";
import {
  buildSemanticPointerQuarantineEntryHash,
  buildSemanticPointerQuarantineIndex,
  buildSemanticPointerQuarantineManifestHash,
  type SemanticPointerQuarantineManifest,
} from "../semantic-pointer-quarantine";
import { semanticPointerHash } from "../semantic-pointer-classifier";
import { matchInsightForProduct } from "../insight-matcher";
import {
  assertCandidateQuarantineState,
  assertNoCrossPointerCandidateOverlap,
  assertNoPointerRowAmbiguity,
  assertNoUnexpiredAffectedSessions,
  assertPointerDisabled,
  assertPromotionCatalogSnapshotMatchesCandidates,
  assertPromotionCatalogSnapshotMatchesCorpus,
  assertPromotionDatabaseIdentityMatchesPacket,
  capturePointerStateUnchecked,
  hashInsightRows,
  parsePromotionArgs,
  pointerDisableStatusForSessions,
  readAndVerifyPromotionBackup,
  readCurrentSemanticPointerCatalogSnapshot,
  requiresPrePromotionSessionGate,
  rowClaimsPointer,
  runSemanticPointerPromotionMutationSequence,
  scanSessionCarriesAffectedInsight,
  type PromotionInsightRow,
  type PromotionPgClient,
  type SemanticPointerPromotionCatalogSnapshot,
  withGeneratedInsightPromotionLock,
} from "../../../../scripts/product-insights/promote-semantic-pointer-v2";
import {
  assertPromotionProposalMatchesCurrentGates,
  parseBuilderArgs,
} from "../../../../scripts/product-insights/build-semantic-pointer-v2-promotion-packet";
import { parseInsightPointerProofArgs } from "../../../../scripts/product-insights/generate-insight-pointer-proof";

const H = (character: string) => `sha256:${character.repeat(64)}`;

describe("semantic pointer v2 promotion packet", () => {
  it("validates a complete, human-approved, hash-bound packet", () => {
    expect(validateSemanticPointerPromotionPacket(validPacket())).toMatchObject({
      errors: [],
      valid: true,
    });
  });

  it("rejects an automated packet reviewer and payload drift", () => {
    const automated = validPacket();
    automated.humanApproval.reviewedBy = "human:automation-bot";
    expect(validateSemanticPointerPromotionPacket(automated).errors).toContain(
      "packet.humanApproval.reviewedBy must be human:<reviewer-id>",
    );

    const drifted = validPacket();
    drifted.candidateRows[0]!.product_name = "drifted";
    expect(validateSemanticPointerPromotionPacket(drifted).errors.some((error) =>
      error.startsWith("payloadHash mismatch:"),
    )).toBe(true);
  });

  it("requires a complete stale-v2 inventory", () => {
    const packet = validPacket();
    packet.expectedActiveV2SourceKeys = [
      ...packet.expectedActiveV2SourceKeys,
      "generated:v2:exact_product:cp_frozen_fish_999:import_tax:pointer_approved_copy_v1",
    ].sort();
    resign(packet);
    expect(validateSemanticPointerPromotionPacket(packet).errors).toContain(
      "packet.expectedStaleV2SourceKeys must equal active v2 keys absent from candidateRows",
    );
  });

  it("fails closed on live v1, v2, or inventory drift", () => {
    const packet = validPacket();
    expect(() =>
      assertPromotionLiveStateMatchesPacket(packet, {
        activeV1SourceKeys: [],
        activeV2SourceKeys: [],
        catalogSnapshotHash: packet.evidence.catalogSnapshotHash,
        pointerInventoryHash: H("5"),
        unexpiredAffectedSessionCount: 0,
        unexpiredAffectedSessionInventoryHash:
          packet.sessionPolicy.expectedUnexpiredAffectedSessionInventoryHash,
        unexpiredAffectedSessionMaxExpiryAt: null,
        unrelatedInventoryHash: H("6"),
      }),
    ).toThrow(/active v1 inventory drift/u);

    expect(() =>
      assertPromotionLiveStateMatchesPacket(packet, {
        activeV1SourceKeys: packet.expectedActiveV1SourceKeys,
        activeV2SourceKeys: packet.expectedActiveV2SourceKeys,
        catalogSnapshotHash: packet.evidence.catalogSnapshotHash,
        pointerInventoryHash: packet.evidence.inventoryHash,
        unexpiredAffectedSessionCount: 0,
        unexpiredAffectedSessionInventoryHash:
          packet.sessionPolicy.expectedUnexpiredAffectedSessionInventoryHash,
        unexpiredAffectedSessionMaxExpiryAt: null,
        unrelatedInventoryHash: H("9"),
      }),
    ).toThrow(/unrelated inventory hash drift/u);

    expect(() =>
      assertPromotionLiveStateMatchesPacket(packet, {
        activeV1SourceKeys: packet.expectedActiveV1SourceKeys,
        activeV2SourceKeys: packet.expectedActiveV2SourceKeys,
        catalogSnapshotHash: H("0"),
        pointerInventoryHash: packet.evidence.inventoryHash,
        unexpiredAffectedSessionCount: 0,
        unexpiredAffectedSessionInventoryHash:
          packet.sessionPolicy.expectedUnexpiredAffectedSessionInventoryHash,
        unexpiredAffectedSessionMaxExpiryAt: null,
        unrelatedInventoryHash: packet.evidence.unrelatedInventoryHash,
      }),
    ).toThrow(/catalog snapshot hash drift/u);
  });

  it("blocks current canonical-name and source-alias catalog drift", () => {
    const packet = validPacket();
    const canonicalDrift = catalogSnapshot(packet);
    canonicalDrift.entries[0]!.canonicalNameHash = H("9");
    expect(() =>
      assertPromotionCatalogSnapshotMatchesCandidates(packet, canonicalDrift),
    ).toThrow(/canonical-name evidence drifted/u);

    const sourceDrift = catalogSnapshot(packet);
    sourceDrift.entries[0]!.sourceSetHash = H("9");
    expect(() =>
      assertPromotionCatalogSnapshotMatchesCandidates(packet, sourceDrift),
    ).toThrow(/source-alias set drifted/u);
  });

  it("blocks drift in rejected and ambiguous reviewed corpus decisions", () => {
    const rejected = reviewedNonAcceptCase("reject", "13090");
    const ambiguous = reviewedNonAcceptCase("ambiguous", "13091");
    const rejectedDrift = corpusSnapshot([rejected, ambiguous]);
    rejectedDrift.entries[0]!.decisionHash = H("9");
    expect(() =>
      assertPromotionCatalogSnapshotMatchesCorpus(rejectedDrift, [
        rejected,
        ambiguous,
      ]),
    ).toThrow(/reviewed corpus case/u);

    const ambiguousDrift = corpusSnapshot([rejected, ambiguous]);
    ambiguousDrift.entries[1]!.sourceSetHash = H("8");
    expect(() =>
      assertPromotionCatalogSnapshotMatchesCorpus(ambiguousDrift, [
        rejected,
        ambiguous,
      ]),
    ).toThrow(/reviewed corpus case/u);
  });

  it("blocks a newly discovered fish canonical outside the reviewed corpus", async () => {
    const reviewed = acceptCorpusCase();
    const catalogSnapshotCache = new Map<
      string,
      SemanticPointerPromotionCatalogSnapshot
    >();
    const query = vi.fn(async () => ({
      rowCount: 1,
      rows: [
        {
          barcode_kind: "ean13",
          brand: "בדיקה",
          canonical_assignment_count: "1",
          canonical_name: "דג בקלה קפוא חדש",
          canonical_product_id: "99999",
          category: "דגים קפואים",
          chain_count: "1",
          latest_snapshot_date: "2026-07-12",
          manufacturer_name: "בדיקה",
          max_price: "20",
          min_price: "10",
          normalized_name: "דג בקלה קפוא חדש",
          price_row_count: "1",
          source_chain_id: "1",
          source_item_code: "99999",
          source_item_name: "דג בקלה קפוא חדש",
          source_product_id: "99999",
          store_count: "1",
        },
      ],
    }));
    const snapshot = await readCurrentSemanticPointerCatalogSnapshot(
      { query } as unknown as PromotionPgClient,
      "frozen_fish",
      {
        activeInsightRows: [],
        catalogSnapshotCache,
        hostileCorpusHash: H("8"),
        quarantineIndex: buildSemanticPointerQuarantineIndex(
          manifest(
            [
              {
                canonicalName: "דגני בוקר",
                canonicalNameHash: semanticPointerHash(
                  "canonical_raw",
                  "דגני בוקר",
                ),
                canonicalProductId: "13089",
                evidenceRefs: ["client_report"],
                pointerId: "frozen_fish",
                quarantinedAt: "2026-07-12T10:00:00.000Z",
                quarantinedBy: "client_report",
                rationale: "Exact known false-positive pair.",
                reasonCode: "false_positive",
                reviewDueAt: null,
              },
            ],
            [],
          ),
        ),
      },
    );
    expect(snapshot.entries.map((entry) => entry.canonicalProductId)).toContain(
      "99999",
    );
    const ownV2Claim = insightRow({ canonicalProductId: "99999", id: "77" });
    ownV2Claim.source_key =
      "generated:v2:exact_product:cp_frozen_fish_99999:import_tax:pointer_approved_copy_v1";
    ownV2Claim.metadata = {
      anchorFamilyKey: "cp_frozen_fish_99999",
      pointerId: "frozen_fish",
    };
    const afterOwnV2Activation = await readCurrentSemanticPointerCatalogSnapshot(
      { query } as unknown as PromotionPgClient,
      "frozen_fish",
      {
        activeInsightRows: [ownV2Claim],
        catalogSnapshotCache,
        hostileCorpusHash: H("8"),
        quarantineIndex: buildSemanticPointerQuarantineIndex(
          manifest(
            [
              {
                canonicalName: "דגני בוקר",
                canonicalNameHash: semanticPointerHash(
                  "canonical_raw",
                  "דגני בוקר",
                ),
                canonicalProductId: "13089",
                evidenceRefs: ["client_report"],
                pointerId: "frozen_fish",
                quarantinedAt: "2026-07-12T10:00:00.000Z",
                quarantinedBy: "client_report",
                rationale: "Exact known false-positive pair.",
                reasonCode: "false_positive",
                reviewDueAt: null,
              },
            ],
            [],
          ),
        ),
      },
    );
    expect(afterOwnV2Activation.hash).toBe(snapshot.hash);
    expect(afterOwnV2Activation).not.toBe(snapshot);
    expect(afterOwnV2Activation).toEqual(snapshot);
    expect(catalogSnapshotCache.size).toBe(1);
    expect(afterOwnV2Activation.conflictIndexHash).toBe(
      snapshot.conflictIndexHash,
    );
    afterOwnV2Activation.entries[0]!.canonicalName = "mutated cache result";
    const afterCachedResultMutation =
      await readCurrentSemanticPointerCatalogSnapshot(
        { query } as unknown as PromotionPgClient,
        "frozen_fish",
        {
          activeInsightRows: [ownV2Claim],
          catalogSnapshotCache,
          hostileCorpusHash: H("8"),
          quarantineIndex: buildSemanticPointerQuarantineIndex(
            manifest([quarantineEntry("13089", "דגני בוקר")], []),
          ),
        },
      );
    expect(afterCachedResultMutation).toEqual(snapshot);
    expect(() =>
      assertPromotionCatalogSnapshotMatchesCorpus(snapshot, [reviewed]),
    ).toThrow(/discovery universe/u);
  });

  it("matches the full-spec reference proof across every snapshot safety input", async () => {
    const rows = [
      catalogQueryRow({
        canonicalName: "דג אמנון קפוא",
        canonicalProductId: "99998",
        category: "דגים קפואים",
        sourceChainId: "1",
        sourceItemCode: "9999801",
        sourceItemName: "דג אמנון קפוא",
        sourceProductId: "9999801",
      }),
      catalogQueryRow({
        canonicalName: "דג אמנון קפוא",
        canonicalProductId: "99998",
        category: "קפה",
        sourceChainId: "2",
        sourceItemCode: "9999802",
        sourceItemName: "קפה קלוי",
        sourceProductId: "9999802",
      }),
      catalogQueryRow({
        canonicalName: "דג אמנון קפוא",
        canonicalProductId: "99998",
        category: "גבינות",
        sourceChainId: "3",
        sourceItemCode: "9999803",
        sourceItemName: "גבינה לבנה",
        sourceProductId: "9999803",
      }),
      catalogQueryRow({
        canonicalName: "מוצר בהסגר",
        canonicalProductId: "99996",
        category: "אחר",
        sourceChainId: "1",
        sourceItemCode: "9999601",
        sourceItemName: "מוצר בהסגר",
        sourceProductId: "9999601",
      }),
      catalogQueryRow({
        canonicalName: "מוצר ששוחרר",
        canonicalProductId: "99997",
        category: "אחר",
        sourceChainId: "1",
        sourceItemCode: "9999701",
        sourceItemName: "מוצר ששוחרר",
        sourceProductId: "9999701",
      }),
      catalogQueryRow({
        canonicalName: null,
        canonicalProductId: null,
        category: "דגים קפואים",
        sourceChainId: "4",
        sourceItemCode: "9999501",
        sourceItemName: "דג בקלה קפוא ללא קנוני",
        sourceProductId: "9999501",
      }),
    ];
    const query = vi.fn(async () => ({
      rowCount: rows.length,
      rows,
    }));
    const quarantineEntries = [
      quarantineEntry("99996", "מוצר בהסגר"),
      quarantineEntry("99997", "מוצר ששוחרר"),
    ];
    const quarantinedSnapshot = await readCurrentSemanticPointerCatalogSnapshot(
      { query } as unknown as PromotionPgClient,
      "frozen_fish",
      {
        activeInsightRows: [],
        hostileCorpusHash: H("8"),
        quarantineIndex: buildSemanticPointerQuarantineIndex(
          manifest(quarantineEntries, []),
        ),
      },
    );
    const releasedEvidence = quarantinedSnapshot.entries.find(
      (entry) => entry.canonicalProductId === "99997",
    );
    expect(releasedEvidence).toBeDefined();
    const releasedEntry = quarantineEntries[1]!;
    const releaseRecord = {
      canonicalProductId: "99997",
      classifierVersion: "semantic_v2" as const,
      decision: "release_after_review" as const,
      evidenceHashPreconditions: {
        canonicalNameHash: releasedEvidence!.canonicalNameHash,
        hostileCorpusHash: H("8"),
        sourceSetHash: releasedEvidence!.sourceSetHash,
        specHash: releasedEvidence!.specHash,
      },
      expectedQuarantineEntryHash:
        buildSemanticPointerQuarantineEntryHash(releasedEntry),
      pointerId: "frozen_fish",
      rationale: "Human review released the exact evidence-bound pair.",
      releaseId: "release_99997",
      reviewedAt: "2026-07-12T11:00:00.000Z",
      reviewedBy: "human:reviewer.one",
    } satisfies SemanticPointerQuarantineManifest["releaseRecords"][number];
    const quarantineIndex = buildSemanticPointerQuarantineIndex(
      manifest(quarantineEntries, [releaseRecord]),
    );
    const malformedActiveClaim = insightRow({
      canonicalProductId: "99998",
      id: "77",
    });
    malformedActiveClaim.source_key =
      "generated:v1:exact_product:cp_coffee_99998:import_tax:pointer_approved_copy_v1";
    malformedActiveClaim.metadata = { pointerId: "cheese" };
    const optimized = await readCurrentSemanticPointerCatalogSnapshot(
      { query } as unknown as PromotionPgClient,
      "frozen_fish",
      {
        activeInsightRows: [malformedActiveClaim],
        catalogProofMode: "target-scoped",
        hostileCorpusHash: H("8"),
        quarantineIndex,
      },
    );
    const reference = await readCurrentSemanticPointerCatalogSnapshot(
      { query } as unknown as PromotionPgClient,
      "frozen_fish",
      {
        activeInsightRows: [malformedActiveClaim],
        catalogProofMode: "full-spec-reference",
        hostileCorpusHash: H("8"),
        quarantineIndex,
      },
    );

    expect(optimized).toEqual(reference);
    expect(JSON.stringify(optimized)).toBe(JSON.stringify(reference));
    expect(optimized.hash).toBe(reference.hash);
    expect(optimized.conflictIndexHash).toBe(reference.conflictIndexHash);
    expect(optimized.sourceOnlyDiscoveryKeys).toContain("source:9999501");
    expect(
      optimized.entries.find((entry) => entry.canonicalProductId === "99996")
        ?.quarantined,
    ).toBe(true);
    expect(
      optimized.entries.find((entry) => entry.canonicalProductId === "99997")
        ?.quarantined,
    ).toBe(false);
    const conflicted = optimized.conflictIndex.find(
      (entry) => entry.canonicalProductId === "99998",
    );
    expect(conflicted?.activeClaimPointerIds).toEqual([
      "__invalid_generated_pointer_claim__",
    ]);
    expect(
      conflicted?.generatedCandidateClaims.map((claim) => claim.pointerId),
    ).toEqual(["cheese", "coffee", "frozen_fish"]);
  });

  it("keeps corpus and hostile-corpus hashes separately scoped", () => {
    expect(() =>
      readSemanticPointerCorpusEvidence(
        { hashes: { corpusHash: H("a"), hostileCorpusHash: H("a") } },
        H("b"),
      ),
    ).toThrow(/separately scoped/u);
  });

  it("binds every candidate exactly to the complete human-reviewed accept set", () => {
    const packet = validPacket();
    expect(() =>
      assertPromotionCandidatesMatchCorpus(packet, [acceptCorpusCase()]),
    ).not.toThrow();

    const drifted = acceptCorpusCase();
    drifted.evidence.sourceSetHash = H("9");
    expect(() =>
      assertPromotionCandidatesMatchCorpus(packet, [drifted]),
    ).toThrow(/not exactly bound/u);
  });

  it("rejects source-key canonical drift and rollback-policy drift", () => {
    const canonicalDrift = validPacket();
    canonicalDrift.candidateRows[0]!.canonical_product_id = "13090";
    resign(canonicalDrift);
    expect(
      validateSemanticPointerPromotionPacket(canonicalDrift).errors.some((error) =>
        error.includes("source_key must embed the exact pointer"),
      ),
    ).toBe(true);

    const rollbackDrift = validPacket();
    rollbackDrift.rollbackPolicy.preserveUnrelatedInventoryHash = H("9");
    resign(rollbackDrift);
    expect(
      validateSemanticPointerPromotionPacket(rollbackDrift).errors,
    ).toContain(
      "packet.rollbackPolicy.preserveUnrelatedInventoryHash must equal packet unrelated inventory evidence",
    );
  });

  it("finalizes only a separate human approval for the exact proposal payload", () => {
    const packet = validPacket();
    const proposal = buildSemanticPointerPromotionProposal({
      artifactKind: packet.artifactKind,
      artifactVersion: packet.artifactVersion,
      candidateRows: packet.candidateRows,
      evidence: packet.evidence,
      expectedActiveV1SourceKeys: packet.expectedActiveV1SourceKeys,
      expectedActiveV2SourceKeys: packet.expectedActiveV2SourceKeys,
      expectedStaleV2SourceKeys: packet.expectedStaleV2SourceKeys,
      generatedAt: packet.generatedAt,
      pointerId: packet.pointerId,
      rollbackPolicy: packet.rollbackPolicy,
      sessionPolicy: packet.sessionPolicy,
      targetDatabase: packet.targetDatabase,
    });
    expect(() =>
      finalizeSemanticPointerPromotionPacket(proposal, {
        artifactKind: "semantic_pointer_v2_promotion_approval",
        artifactVersion: "1.0",
        decision: "approve",
        expectedPayloadHash: H("9"),
        expectedTargetDatabaseIdentityHash:
          proposal.targetDatabase.identityHash,
        pointerId: proposal.pointerId,
        rationale: "Reviewed exact rollback and promotion payload.",
        reviewedAt: "2026-07-12T13:00:00.000Z",
        reviewedBy: "human:reviewer.two",
      }),
    ).toThrow(/Invalid or stale/u);
  });

  it("refuses to finalize a proposal against stale corpus or candidate gates", () => {
    const packet = validPacket();
    const corpus = {
      attestationFileHash: packet.evidence.corpusAttestationFileHash,
      cases: [acceptCorpusCase()],
      casesFileHash: packet.evidence.corpusCasesFileHash,
      corpusHash: packet.evidence.corpusHash,
      corpusManifestFileHash: packet.evidence.corpusManifestFileHash,
      evaluatedAt: packet.generatedAt,
      evaluationFileHash: packet.evidence.metricsHash,
      hostileCorpusHash: packet.evidence.hostileCorpusHash,
    };
    const quarantine = {
      manifestHash: packet.evidence.quarantineManifestHash,
      revision: packet.evidence.quarantineRevision,
    };
    expect(() =>
      assertPromotionProposalMatchesCurrentGates(packet, corpus, quarantine),
    ).not.toThrow();

    const staleMetrics = structuredClone(packet);
    staleMetrics.evidence.metricsHash = H("f");
    expect(() =>
      assertPromotionProposalMatchesCurrentGates(
        staleMetrics,
        corpus,
        quarantine,
      ),
    ).toThrow(/metricsHash/u);

    expect(() =>
      assertPromotionProposalMatchesCurrentGates(
        packet,
        { ...corpus, cases: [reviewedNonAcceptCase("reject", "13090")] },
        quarantine,
      ),
    ).toThrow(/complete human-reviewed corpus accept set/u);
  });
});

describe("semantic pointer v2 promotion state machine", () => {
  it("retires v1 before activating v2 and stops before activation on failure", async () => {
    const order: string[] = [];
    await runSemanticPointerPromotionMutationSequence({
      activateV2: async () => void order.push("activate-v2"),
      prepareV2Inactive: async () => void order.push("prepare-v2-inactive"),
      retireStaleV2: async () => void order.push("retire-stale-v2"),
      retireV1: async () => void order.push("retire-v1"),
    });
    expect(order).toEqual([
      "prepare-v2-inactive",
      "retire-v1",
      "retire-stale-v2",
      "activate-v2",
    ]);

    const activate = vi.fn(async () => undefined);
    await expect(
      runSemanticPointerPromotionMutationSequence({
        activateV2: activate,
        prepareV2Inactive: async () => undefined,
        retireStaleV2: async () => undefined,
        retireV1: async () => {
          throw new Error("drift");
        },
      }),
    ).rejects.toThrow("drift");
    expect(activate).not.toHaveBeenCalled();
  });

  it("takes the blocking session lock before serializable work and always releases it", async () => {
    const statements: Array<{ sql: string; values?: unknown[] }> = [];
    const query = vi.fn(async (sql: string, values?: unknown[]) => {
      statements.push({ sql, values });
      if (sql.includes("pg_advisory_unlock")) {
        return { rowCount: 1, rows: [{ unlocked: true }] };
      }
      return { rowCount: 1, rows: [{}] };
    });
    const client = { query } as unknown as PromotionPgClient;
    await expect(
      withGeneratedInsightPromotionLock(client, async () => {
        await client.query("BEGIN ISOLATION LEVEL SERIALIZABLE");
        await client.query("ROLLBACK");
      }),
    ).resolves.toBeUndefined();

    expect(statements.map((statement) => statement.sql)).toEqual([
      expect.stringContaining("pg_advisory_lock("),
      "BEGIN ISOLATION LEVEL SERIALIZABLE",
      "ROLLBACK",
      expect.stringContaining("pg_advisory_unlock("),
    ]);
    expect(statements[0]?.sql).not.toContain("pg_advisory_xact_lock");
  });

  it("releases the promotion session lock when migration work fails", async () => {
    const statements: string[] = [];
    const query = vi.fn(async (sql: string) => {
      statements.push(sql);
      return sql.includes("pg_advisory_unlock")
        ? { rowCount: 1, rows: [{ unlocked: true }] }
        : { rowCount: 1, rows: [{}] };
    });
    const client = { query } as unknown as PromotionPgClient;

    await expect(
      withGeneratedInsightPromotionLock(client, async () => {
        throw new Error("migration failed");
      }),
    ).rejects.toThrow("migration failed");
    expect(statements.at(-1)).toContain("pg_advisory_unlock(");
  });

  it("post-commit rollback succeeds only when every pointer row is disabled and unrelated rows are unchanged", () => {
    expect(() =>
      assertPointerDisabled(
        { pointerRows: [], unrelatedInventoryHash: H("6") },
        H("6"),
      ),
    ).not.toThrow();
    expect(() =>
      assertPointerDisabled(
        {
          pointerRows: [insightRow({ canonicalProductId: "13089", id: "1" })],
          unrelatedInventoryHash: H("6"),
        },
        H("6"),
      ),
    ).toThrow(/left active pointer rows/u);
  });

  it("blocks an active unrelated insight on a candidate canonical ID", () => {
    const packet = validPacket();
    expect(() =>
      assertNoCrossPointerCandidateOverlap(
        [insightRow({ canonicalProductId: "13089", id: "9" })],
        packet,
      ),
    ).toThrow(/canonical-scoped insight overlap/u);

    const manual = insightRow({ canonicalProductId: "13089", id: "10" });
    manual.source_key = "manual:exact_product:13089";
    expect(() =>
      assertNoCrossPointerCandidateOverlap([manual], packet),
    ).toThrow(/canonical-scoped insight overlap/u);

    const exactExpected = insightRow({
      canonicalProductId: "13089",
      id: "expected-v2",
    });
    exactExpected.source_key = packet.candidateRows[0]!.source_key;
    exactExpected.metadata = packet.candidateRows[0]!.metadata;
    expect(() =>
      assertNoCrossPointerCandidateOverlap([exactExpected], packet),
    ).not.toThrow();

    const product = {
      barcode: null,
      canonicalProductId: "13089",
      productName: "דג קפוא",
    };
    const runtimeRows = [
      {
        canonicalProductId: "13089",
        category: "import_tax",
        id: "expected-v2",
        insightText: "v2",
        productBarcode: null,
        productName: "דג קפוא",
      },
      {
        canonicalProductId: "13089",
        category: "manual",
        id: "manual-existing",
        insightText: "manual",
        productBarcode: null,
        productName: "דג קפוא",
      },
    ];
    expect(matchInsightForProduct(product, runtimeRows)).toBeNull();
  });

  it("rejects disagreement between source, anchor, and explicit pointer provenance", () => {
    const legacy = insightRow({ canonicalProductId: "13089", id: "11" });
    legacy.source_key =
      "generated:v1:exact_product:cp_frozen_fish_13089:import_tax:pointer_approved_copy_v1";
    expect(() =>
      assertNoPointerRowAmbiguity([legacy], "frozen_fish"),
    ).not.toThrow();

    legacy.metadata = { pointerId: "chocolate" };
    expect(() =>
      assertNoPointerRowAmbiguity([legacy], "frozen_fish"),
    ).toThrow(/ambiguous provenance/u);

    legacy.metadata = { anchorFamilyKey: "cp_chocolate_13089" };
    expect(() =>
      assertNoPointerRowAmbiguity([legacy], "frozen_fish"),
    ).toThrow(/ambiguous provenance/u);
  });

  it("does not claim adjacent pointer ids by prefix", () => {
    const adjacentSource = insightRow({ canonicalProductId: "13089", id: "12" });
    adjacentSource.source_key =
      "generated:v1:exact_product:cp_frozen_fish_extra_13089:import_tax:pointer_approved_copy_v1";
    adjacentSource.metadata = {};
    expect(rowClaimsPointer(adjacentSource, "frozen_fish")).toBe(false);
    expect(rowClaimsPointer(adjacentSource, "frozen_fish_extra")).toBe(true);

    const adjacentMetadata = insightRow({
      canonicalProductId: "13089",
      id: "13",
    });
    adjacentMetadata.source_key = null;
    adjacentMetadata.metadata = {
      anchorFamilyKey: "cp_frozen_fish_extra_13089",
    };
    expect(rowClaimsPointer(adjacentMetadata, "frozen_fish")).toBe(false);
    expect(rowClaimsPointer(adjacentMetadata, "frozen_fish_extra")).toBe(true);
  });

  it("conservatively owns malformed target claims before strict validation", () => {
    const malformedSource = insightRow({
      canonicalProductId: "25989",
      id: "malformed-source",
    });
    malformedSource.source_key =
      "generated:v1:exact_product:cp_frozen_fish_25989:import_tax:pointer_approved_copy_v1:extra";
    malformedSource.metadata = {};
    expect(rowClaimsPointer(malformedSource, "frozen_fish")).toBe(true);
    expect(() =>
      assertNoPointerRowAmbiguity([malformedSource], "frozen_fish"),
    ).toThrow(/malformed or ambiguous provenance/u);

    const invalidCanonicalSuffix = insightRow({
      canonicalProductId: "25989",
      id: "invalid-canonical-suffix",
    });
    invalidCanonicalSuffix.source_key =
      "generated:v1:exact_product:cp_frozen_fish_0:import_tax:pointer_approved_copy_v1";
    invalidCanonicalSuffix.metadata = {
      anchorFamilyKey: "cp_frozen_fish_0",
    };
    expect(rowClaimsPointer(invalidCanonicalSuffix, "frozen_fish")).toBe(true);
    expect(() =>
      assertNoPointerRowAmbiguity([invalidCanonicalSuffix], "frozen_fish"),
    ).toThrow(/malformed or ambiguous provenance/u);

    const truncatedAnchor = insightRow({
      canonicalProductId: "25989",
      id: "truncated-anchor",
    });
    truncatedAnchor.source_key =
      "generated:v1:exact_product:cp_frozen_fish:import_tax:pointer_approved_copy_v1";
    truncatedAnchor.metadata = { anchorFamilyKey: "cp_frozen_fish" };
    expect(rowClaimsPointer(truncatedAnchor, "frozen_fish")).toBe(true);
    expect(() =>
      assertNoPointerRowAmbiguity([truncatedAnchor], "frozen_fish"),
    ).toThrow(/malformed or ambiguous provenance/u);

    const malformedEvidence = insightRow({
      canonicalProductId: "25989",
      id: "malformed-evidence",
    });
    malformedEvidence.source_key = null;
    malformedEvidence.metadata = {
      evidenceRefs: [
        "pointer:frozen_fish:extra",
        "canonical_product:25989",
      ],
    };
    expect(rowClaimsPointer(malformedEvidence, "frozen_fish")).toBe(true);
    expect(() =>
      assertNoPointerRowAmbiguity([malformedEvidence], "frozen_fish"),
    ).toThrow(/malformed or ambiguous provenance/u);
  });

  it("owns evidence-only exact pairs for rollback and fails closed on ambiguous evidence", async () => {
    const evidenceOnly = insightRow({ canonicalProductId: "13089", id: "14" });
    evidenceOnly.source_key = null;
    evidenceOnly.metadata = {
      evidenceRefs: ["pointer:frozen_fish", "canonical_product:13089"],
    };
    const adjacent = insightRow({ canonicalProductId: "13089", id: "15" });
    adjacent.source_key = null;
    adjacent.metadata = {
      evidenceRefs: [
        "pointer:frozen_fish_extra",
        "canonical_product:130890",
      ],
    };
    expect(rowClaimsPointer(evidenceOnly, "frozen_fish")).toBe(true);
    expect(rowClaimsPointer(adjacent, "frozen_fish")).toBe(false);
    expect(rowClaimsPointer(adjacent, "frozen_fish_extra")).toBe(true);

    const ambiguous = insightRow({ canonicalProductId: "13089", id: "16" });
    ambiguous.source_key =
      "generated:v2:exact_product:cp_frozen_fish_13089:import_tax:pointer_approved_copy_v1";
    ambiguous.metadata = {
      anchorFamilyKey: "cp_frozen_fish_13089",
      evidenceRefs: [
        "pointer:frozen_fish",
        "pointer:chocolate",
        "canonical_product:13089",
      ],
    };
    expect(() =>
      assertNoPointerRowAmbiguity([ambiguous], "frozen_fish"),
    ).toThrow(/ambiguous provenance/u);

    const staleSession = {
      expires_at: "2026-07-12T13:30:00.000Z",
      id: "33333333-3333-4333-8333-333333333333",
      matched_products: [
        {
          hasInsight: true,
          id: "mvp_1_13089",
          insight: { text: "stale fish" },
        },
      ],
    };
    const query = vi.fn(async (sql: string) =>
      sql.includes("FROM insights")
        ? { rowCount: 2, rows: [evidenceOnly, adjacent] }
        : { rowCount: 1, rows: [staleSession] },
    );
    const state = await capturePointerStateUnchecked(
      { query } as unknown as PromotionPgClient,
      "frozen_fish",
      ["13089"],
    );
    expect(state.pointerRows.map((row) => row.id)).toEqual(["14"]);
    expect(state.unexpiredAffectedSessionCount).toBe(1);
    expect(state.unexpiredAffectedSessionMaxExpiryAt).toBe(
      "2026-07-12T13:30:00.000Z",
    );
    expect(pointerDisableStatusForSessions(state)).toBe(
      "data_disabled_stale_sessions_pending",
    );
    expect(
      pointerDisableStatusForSessions({
        unexpiredAffectedSessionCount: 0,
      }),
    ).toBe("pointer_disabled");
  });

  it("reads and re-hashes the persisted backup referenced by every active v2 row", async () => {
    const packet = validPacket();
    const backupRow = insightRow({ canonicalProductId: "13089", id: "21" });
    const backupHash = hashInsightRows([backupRow]);
    packet.evidence.inventoryHash = backupHash;
    (
      packet.candidateRows[0]!.metadata.semanticPointer as {
        promotionGate: { inventoryHash: string };
      }
    ).promotionGate.inventoryHash = backupHash;
    resign(packet);
    const tableName =
      "insights_semantic_v2_backup_20260712t120000000z_deadbeef";
    const activeV2 = insightRow({ canonicalProductId: "13089", id: "22" });
    activeV2.source_key = packet.candidateRows[0]!.source_key;
    activeV2.metadata = {
      semanticPromotion: {
        backupHash,
        backupRowCount: 1,
        backupTable: tableName,
        operationId: "operation-one",
        packetHash: packet.packetHash,
        payloadHash: packet.payloadHash,
        pointerId: packet.pointerId,
        state: "active",
      },
    };
    const query = vi
      .fn()
      .mockResolvedValueOnce({ rowCount: 1, rows: [{ exists: true }] })
      .mockResolvedValueOnce({ rowCount: 1, rows: [backupRow] });
    await expect(
      readAndVerifyPromotionBackup(
        { query } as unknown as PromotionPgClient,
        { activeV2Rows: [activeV2] },
        packet,
      ),
    ).resolves.toMatchObject({
      hash: backupHash,
      persisted: true,
      rowCount: 1,
      tableName,
    });

    const tampered = { ...backupRow, row_snapshot: { tampered: true } };
    const tamperedQuery = vi
      .fn()
      .mockResolvedValueOnce({ rowCount: 1, rows: [{ exists: true }] })
      .mockResolvedValueOnce({ rowCount: 1, rows: [tampered] });
    await expect(
      readAndVerifyPromotionBackup(
        { query: tamperedQuery } as unknown as PromotionPgClient,
        { activeV2Rows: [activeV2] },
        packet,
      ),
    ).rejects.toThrow(/count\/hash failed readback/u);

    const substitutedHash = hashInsightRows([tampered]);
    const substitutedV2 = {
      ...activeV2,
      metadata: {
        semanticPromotion: {
          ...(activeV2.metadata!.semanticPromotion as Record<string, unknown>),
          backupHash: substitutedHash,
        },
      },
    };
    await expect(
      readAndVerifyPromotionBackup(
        { query: vi.fn() } as unknown as PromotionPgClient,
        { activeV2Rows: [substitutedV2] },
        packet,
      ),
    ).rejects.toThrow(/approved pre-migration inventory hash/u);
  });

  it("identifies stale insight sessions and requires the 30-minute TTL to reach zero", () => {
    const session = {
      expires_at: "2026-07-12T12:30:00.000Z",
      id: "11111111-1111-4111-8111-111111111111",
      matched_products: [
        {
          hasInsight: true,
          id: "mvp_1_13089",
          insight: { text: "legacy fish" },
        },
      ],
    };
    expect(
      scanSessionCarriesAffectedInsight(session, new Set(["13089"])),
    ).toBe(true);
    expect(
      scanSessionCarriesAffectedInsight(
        {
          expires_at: session.expires_at,
          id: "33333333-3333-4333-8333-333333333333",
          matched_products: [
            {
              canonicalProductId: "10097",
              hasInsight: false,
              id: "mvp_1_10097",
              insight: null,
            },
          ],
        },
        new Set(["10097"]),
      ),
    ).toBe(true);
    expect(() =>
      assertNoUnexpiredAffectedSessions({
        unexpiredAffectedSessionIds: [session.id],
      }),
    ).toThrow(/stale pointer output/u);

    const invalid = validPacket();
    invalid.sessionPolicy.expectedUnexpiredAffectedSessionCount = 1 as 0;
    invalid.sessionPolicy.expectedUnexpiredAffectedSessionMaxExpiryAt =
      session.expires_at as unknown as null;
    resign(invalid);
    expect(validateSemanticPointerPromotionPacket(invalid).errors).toContain(
      "packet.sessionPolicy.expectedUnexpiredAffectedSessionCount must be zero",
    );
    expect(validateSemanticPointerPromotionPacket(invalid).errors).toContain(
      "packet.sessionPolicy.expectedUnexpiredAffectedSessionMaxExpiryAt must be null",
    );
  });

  it("allows new affected sessions once the exact final v2 inventory is active", () => {
    const packet = validPacket();
    const newV2Session = {
      expires_at: "2026-07-12T13:30:00.000Z",
      id: "22222222-2222-4222-8222-222222222222",
      matched_products: [
        {
          hasInsight: true,
          id: "mvp_1_13089",
          insight: { text: "semantic v2 fish" },
        },
      ],
    };
    expect(
      scanSessionCarriesAffectedInsight(newV2Session, new Set(["13089"])),
    ).toBe(true);
    expect(
      requiresPrePromotionSessionGate(
        packet,
        [],
        packet.candidateRows.map((row) => row.source_key),
      ),
    ).toBe(false);
    expect(
      requiresPrePromotionSessionGate(
        packet,
        packet.expectedActiveV1SourceKeys,
        [],
      ),
    ).toBe(true);
  });

  it("accepts only a current hash-bound human quarantine release", () => {
    const packet = validPacket();
    const row = packet.candidateRows[0]!;
    const hashes = {
      canonicalNameHash: H("a"),
      hostileCorpusHash: packet.evidence.hostileCorpusHash,
      sourceSetHash: H("b"),
      specHash: H("c"),
    };
    const entry = {
      canonicalName: row.product_name,
      canonicalNameHash: semanticPointerHash("canonical_raw", row.product_name),
      canonicalProductId: "13089",
      evidenceRefs: ["client_report"],
      pointerId: "frozen_fish",
      quarantinedAt: "2026-07-12T10:00:00.000Z",
      quarantinedBy: "client_report",
      rationale: "Exact hostile pair",
      reasonCode: "false_positive",
      reviewDueAt: null,
    };
    const withoutRelease = manifest([entry], []);
    expect(() =>
      assertCandidateQuarantineState(
        packet,
        buildSemanticPointerQuarantineIndex(withoutRelease),
      ),
    ).toThrow(/remains quarantined/u);

    const release = {
      canonicalProductId: "13089",
      classifierVersion: "semantic_v2" as const,
      decision: "release_after_review" as const,
      evidenceHashPreconditions: hashes,
      expectedQuarantineEntryHash: buildSemanticPointerQuarantineEntryHash(entry),
      pointerId: "frozen_fish",
      rationale: "Reviewed complete current semantic evidence.",
      releaseId: "release_fish_13089",
      reviewedAt: "2026-07-12T11:00:00.000Z",
      reviewedBy: "human:reviewer.one",
    };
    expect(() =>
      assertCandidateQuarantineState(
        packet,
        buildSemanticPointerQuarantineIndex(manifest([entry], [release])),
      ),
    ).not.toThrow();

    (row.metadata.semanticPointer as { decision: { sourceSetHash: string } })
      .decision.sourceSetHash = H("d");
    expect(() =>
      assertCandidateQuarantineState(
        packet,
        buildSemanticPointerQuarantineIndex(manifest([entry], [release])),
      ),
    ).toThrow(/remains quarantined/u);
  });
});

describe("promotion database target selection", () => {
  const productionEnv = {
    DATABASE_PUBLIC_URL: "postgresql://user:secret@production.example/db",
  };

  it("requires an allowlisted explicit environment variable and non-local gate", () => {
    expect(() =>
      parsePromotionArgs(
        ["--database-env", "DATABASE_PUBLIC_URL"],
        productionEnv,
      ),
    ).toThrow(/--allow-non-local-db/u);
    expect(
      parsePromotionArgs(
        [
          "--database-env",
          "DATABASE_PUBLIC_URL",
          "--allow-non-local-db",
        ],
        productionEnv,
      ).databaseUrlSource,
    ).toBe("env:DATABASE_PUBLIC_URL");
    expect(() =>
      parsePromotionArgs(
        ["--database-env", "SECRET_DATABASE_URL", "--allow-non-local-db"],
        { SECRET_DATABASE_URL: productionEnv.DATABASE_PUBLIC_URL },
      ),
    ).toThrow(/DATABASE_URL or DATABASE_PUBLIC_URL/u);
  });

  it("applies the same fail-closed target selection to proof generation", () => {
    expect(() =>
      parseInsightPointerProofArgs(
        ["--database-env", "DATABASE_PUBLIC_URL"],
        productionEnv,
      ),
    ).toThrow(/--allow-non-local-db/u);
    expect(
      parseInsightPointerProofArgs(
        [
          "--database-env",
          "DATABASE_PUBLIC_URL",
          "--allow-non-local-db",
        ],
        productionEnv,
      ).databaseUrlSource,
    ).toBe("env:DATABASE_PUBLIC_URL");
  });

  it("applies safe target selection to packet preparation and parses explicit rollback-disable mode", () => {
    expect(() =>
      parseBuilderArgs(
        ["--prepare-proposal", "--database-env", "DATABASE_PUBLIC_URL"],
        productionEnv,
      ),
    ).toThrow(/--allow-non-local-db/u);
    expect(
      parsePromotionArgs([
        "--database-url",
        "postgresql:///semantic_pointer_local",
        "--rollback-disable",
      ]).mode,
    ).toBe("rollback-disable");
  });

  it("rejects a connected database outside the human-approved packet target", () => {
    const packet = validPacket();
    expect(() =>
      assertPromotionDatabaseIdentityMatchesPacket(packet, {
        databaseName: "other_production_database",
        identityHash: buildSemanticPointerDatabaseIdentityHash({
          databaseName: "other_production_database",
          systemIdentifier: "7558853834462606999",
        }),
        systemIdentifier: "7558853834462606999",
      }),
    ).toThrow(/human-approved promotion target identity/u);
  });
});

function validPacket(): SemanticPointerPromotionPacket {
  const sourceKey =
    "generated:v2:exact_product:cp_frozen_fish_13089:import_tax:pointer_approved_copy_v1";
  const packet = {
    artifactKind: "semantic_pointer_v2_promotion_packet",
    artifactVersion: "1.0",
    candidateRows: [
      {
        active: true as const,
        canonical_product_id: "13089",
        category: "למה זה יקר",
        insight_text: "fish insight",
        match_scope: "exact_only" as const,
        metadata: {
          anchorFamilyKey: "cp_frozen_fish_13089",
          semanticPointer: {
            approvalStatus: "approved_by_rule",
            decision: {
              aggregateStatus: "eligible",
              canonicalNameHash: H("a"),
              canonicalNormalizedNameHash: H("e"),
              canonicalProductId: "13089",
              canonical: {
                normalizedName: "דג אמנון שלם קפוא",
              },
              classifierVersion: "semantic_v2",
              importable: true,
              pointerId: "frozen_fish",
              quarantined: false,
              sourceSetHash: H("b"),
              specHash: H("c"),
              unresolvedPointerConflict: false,
            },
            pointerId: "frozen_fish",
            promotionGate: {
              catalogSnapshotHash: H("9"),
              conflictChecked: true,
              conflictIndexHash: H("2"),
              corpusCaseEvidenceHash: H("f"),
              corpusCaseId: "frozen_fish:13089",
              corpusDecisionHash: H("d"),
              hostileCorpusHash: H("8"),
              inventoryHash: H("5"),
              quarantineChecked: true,
              quarantineRevision: `1:${H("4")}`,
            },
          },
          sourceKeyVersion: "v2",
        },
        normalized_product_name: "דג אמנון שלם קפוא",
        product_barcode: null,
        product_name: "דג אמנון שלם קפוא",
        reason_category: "import_tax",
        source_key: sourceKey,
      },
    ],
    evidence: {
      catalogSnapshotHash: H("9"),
      conflictIndexHash: H("2"),
      corpusAttestationFileHash: H("1"),
      corpusCasesFileHash: H("0"),
      corpusHash: H("7"),
      corpusManifestFileHash: H("9"),
      hostileCorpusHash: H("8"),
      inventoryHash: H("5"),
      metricsHash: H("3"),
      quarantineManifestHash: H("4"),
      quarantineRevision: 1,
      specHash: H("c"),
      unrelatedInventoryHash: H("6"),
    },
    expectedActiveV1SourceKeys: [
      "generated:v1:exact_product:cp_frozen_fish_13089:import_tax:pointer_approved_copy_v1",
    ],
    expectedActiveV2SourceKeys: [],
    expectedStaleV2SourceKeys: [],
    generatedAt: "2026-07-12T12:00:00.000Z",
    humanApproval: {
      decision: "promote_v2",
      expectedPayloadHash: H("0"),
      expectedTargetDatabaseIdentityHash:
        buildSemanticPointerDatabaseIdentityHash({
          databaseName: "meital_combined_top10_local_20260629",
          systemIdentifier: "7558853834462606165",
        }),
      rationale: "Reviewed the complete exact migration payload.",
      reviewedAt: "2026-07-12T13:00:00.000Z",
      reviewedBy: "human:reviewer.two",
    },
    packetHash: H("0"),
    payloadHash: H("0"),
    pointerId: "frozen_fish",
    rollbackPolicy: {
      action: "disable_pointer",
      expectedPostPromotionV2SourceKeys: [sourceKey],
      preserveUnrelatedInventoryHash: H("6"),
    },
    sessionPolicy: {
      action: "require_zero",
      expectedUnexpiredAffectedSessionCount: 0,
      expectedUnexpiredAffectedSessionInventoryHash: H("b"),
      expectedUnexpiredAffectedSessionMaxExpiryAt: null,
      naturalExpiryTtlMinutes: 30,
    },
    targetDatabase: {
      databaseName: "meital_combined_top10_local_20260629",
      identityHash: buildSemanticPointerDatabaseIdentityHash({
        databaseName: "meital_combined_top10_local_20260629",
        systemIdentifier: "7558853834462606165",
      }),
      systemIdentifier: "7558853834462606165",
    },
  } satisfies SemanticPointerPromotionPacket;
  resign(packet);
  return packet;
}

function resign(packet: SemanticPointerPromotionPacket): void {
  packet.payloadHash = buildSemanticPointerPromotionPayloadHash(packet);
  packet.humanApproval.expectedPayloadHash = packet.payloadHash;
  packet.humanApproval.expectedTargetDatabaseIdentityHash =
    packet.targetDatabase.identityHash;
  packet.packetHash = buildSemanticPointerPromotionPacketHash(packet);
}

function manifest(
  entries: SemanticPointerQuarantineManifest["entries"],
  releaseRecords: SemanticPointerQuarantineManifest["releaseRecords"],
): SemanticPointerQuarantineManifest {
  const value = {
    artifactKind: "semantic_pointer_exact_pair_quarantine" as const,
    artifactVersion: "1.0" as const,
    effectiveAt: "2026-07-12T12:00:00.000Z",
    entries,
    hashAlgorithm: "sha256" as const,
    manifestHash: H("0"),
    releaseRecords,
    revision: 1,
  };
  value.manifestHash = buildSemanticPointerQuarantineManifestHash(value);
  return value;
}

function quarantineEntry(
  canonicalProductId: string,
  canonicalName: string,
): SemanticPointerQuarantineManifest["entries"][number] {
  return {
    canonicalName,
    canonicalNameHash: semanticPointerHash("canonical_raw", canonicalName),
    canonicalProductId,
    evidenceRefs: ["client_report"],
    pointerId: "frozen_fish",
    quarantinedAt: "2026-07-12T10:00:00.000Z",
    quarantinedBy: "client_report",
    rationale: "Exact known false-positive pair.",
    reasonCode: "false_positive",
    reviewDueAt: null,
  };
}

function catalogQueryRow(input: {
  canonicalName: string | null;
  canonicalProductId: string | null;
  category: string;
  sourceChainId: string;
  sourceItemCode: string;
  sourceItemName: string;
  sourceProductId: string;
}): Record<string, string | null> {
  return {
    barcode_kind: "ean13",
    brand: "בדיקה",
    canonical_assignment_count: input.canonicalProductId ? "1" : "0",
    canonical_name: input.canonicalName,
    canonical_product_id: input.canonicalProductId,
    category: input.category,
    chain_count: "1",
    latest_snapshot_date: "2026-07-12",
    manufacturer_name: "בדיקה",
    max_price: "20",
    min_price: "10",
    normalized_name: input.sourceItemName,
    price_row_count: "1",
    source_chain_id: input.sourceChainId,
    source_item_code: input.sourceItemCode,
    source_item_name: input.sourceItemName,
    source_product_id: input.sourceProductId,
    store_count: "1",
  };
}

function acceptCorpusCase(): SemanticPointerCorpusCase {
  return {
    canonicalName: "דג אמנון שלם קפוא",
    canonicalProductId: "13089",
    canonicalResult: "pass",
    caseId: "frozen_fish:13089",
    coverageBuckets: ["must_keep"],
    evidence: {
      canonicalNameHash: H("a"),
      canonicalNormalizedNameHash: H("e"),
      classifierVersion: "semantic_v2",
      decisionHash: H("d"),
      legacyV1SourceKeys: [
        "generated:v1:exact_product:cp_frozen_fish_13089:import_tax:pointer_approved_copy_v1",
      ],
      sourceEvidenceHashes: [H("1")],
      sourceSetHash: H("b"),
      specHash: H("c"),
    },
    evidenceHash: H("f"),
    expectedImportable: true,
    expectedStatus: "eligible",
    label: "accept",
    pointerId: "frozen_fish",
    reasonCodes: ["canonical_semantic_proof_complete"],
    reviewReason: "Human-reviewed exact accept evidence.",
    reviewer: {
      reviewedAt: "2026-07-12T12:00:00.000Z",
      reviewerId: "human:reviewer.one",
      reviewerKind: "human",
      reviewMethod: "complete corpus review",
      reviewStatus: "reviewed",
    },
    sourceAggregate: "support",
    sourceFamilyKeys: ["pf_one"],
  } as SemanticPointerCorpusCase;
}

function catalogSnapshot(
  packet: SemanticPointerPromotionPacket,
): SemanticPointerPromotionCatalogSnapshot {
  const row = packet.candidateRows[0]!;
  const semanticPointer = row.metadata.semanticPointer as {
    decision: {
      canonicalNameHash: string;
      canonicalNormalizedNameHash: string;
      sourceSetHash: string;
      specHash: string;
    };
  };
  return {
    entries: [
      {
        aggregateStatus: "eligible",
        canonicalResult: "pass",
        canonicalName: row.product_name,
        canonicalNameConflict: false,
        canonicalNameHash: semanticPointer.decision.canonicalNameHash,
        canonicalNormalizedName: row.normalized_product_name,
        canonicalNormalizedNameHash:
          semanticPointer.decision.canonicalNormalizedNameHash,
        canonicalProductId: row.canonical_product_id!,
        decisionHash: H("d"),
        importable: true,
        quarantined: false,
        sourceAggregate: "support",
        sourceEvidenceHashes: [H("1")],
        sourceSetHash: semanticPointer.decision.sourceSetHash,
        specHash: semanticPointer.decision.specHash,
        unresolvedPointerConflict: false,
      },
    ],
    conflictIndex: [
      {
        activeClaimPointerIds: [packet.pointerId],
        canonicalProductId: row.canonical_product_id!,
        generatedCandidateClaims: [
          {
            candidateHash: H("1"),
            canonicalEvidenceHash: H("2"),
            pointerId: packet.pointerId,
            sourceEvidenceHash: H("3"),
            specHash: H("4"),
          },
        ],
      },
    ],
    conflictIndexHash: packet.evidence.conflictIndexHash,
    hash: packet.evidence.catalogSnapshotHash,
    pointerId: packet.pointerId,
    sourceOnlyDiscoveryKeys: [],
  };
}

function reviewedNonAcceptCase(
  label: "ambiguous" | "reject",
  canonicalProductId: string,
): SemanticPointerCorpusCase {
  const corpusCase = acceptCorpusCase();
  corpusCase.canonicalName =
    label === "reject" ? "דגני בוקר קפואים" : "פילה קפוא";
  corpusCase.canonicalProductId = canonicalProductId;
  corpusCase.caseId = `frozen_fish:${canonicalProductId}`;
  corpusCase.label = label;
  corpusCase.expectedImportable = false;
  corpusCase.expectedStatus = label === "reject" ? "blocked" : "review_required";
  corpusCase.canonicalResult =
    label === "reject" ? "contradiction" : "missing_fact";
  corpusCase.sourceAggregate = label === "reject" ? "conflict" : "neutral";
  corpusCase.evidence = {
    ...corpusCase.evidence,
    canonicalNameHash: label === "reject" ? H("2") : H("3"),
    canonicalNormalizedNameHash: label === "reject" ? H("4") : H("5"),
    decisionHash: label === "reject" ? H("6") : H("7"),
    sourceEvidenceHashes: [label === "reject" ? H("8") : H("9")],
    sourceSetHash: label === "reject" ? H("a") : H("b"),
  };
  return corpusCase;
}

function corpusSnapshot(
  cases: SemanticPointerCorpusCase[],
): SemanticPointerPromotionCatalogSnapshot {
  return {
    conflictIndex: cases.map((corpusCase) => ({
      activeClaimPointerIds: [],
      canonicalProductId: corpusCase.canonicalProductId,
      generatedCandidateClaims: [
        {
          candidateHash: H("1"),
          canonicalEvidenceHash: H("2"),
          pointerId: "frozen_fish",
          sourceEvidenceHash: H("3"),
          specHash: H("4"),
        },
      ],
    })),
    conflictIndexHash: H("2"),
    entries: cases.map((corpusCase) => ({
      aggregateStatus: corpusCase.expectedStatus,
      canonicalName: corpusCase.canonicalName,
      canonicalNameConflict: corpusCase.expectedStatus === "review_required",
      canonicalNameHash: corpusCase.evidence.canonicalNameHash,
      canonicalNormalizedName: corpusCase.canonicalName,
      canonicalNormalizedNameHash:
        corpusCase.evidence.canonicalNormalizedNameHash,
      canonicalProductId: corpusCase.canonicalProductId,
      canonicalResult: corpusCase.canonicalResult,
      decisionHash: corpusCase.evidence.decisionHash,
      importable: corpusCase.expectedImportable,
      quarantined: corpusCase.reasonCodes.includes("quarantined"),
      sourceAggregate: corpusCase.sourceAggregate,
      sourceEvidenceHashes: corpusCase.evidence.sourceEvidenceHashes,
      sourceSetHash: corpusCase.evidence.sourceSetHash,
      specHash: corpusCase.evidence.specHash,
      unresolvedPointerConflict: corpusCase.reasonCodes.includes(
        "unresolved_cross_pointer_conflict",
      ),
    })),
    hash: H("c"),
    pointerId: "frozen_fish",
    sourceOnlyDiscoveryKeys: [],
  };
}

function insightRow(input: {
  canonicalProductId: string;
  id: string;
}): PromotionInsightRow {
  return {
    active: true,
    canonical_product_id: input.canonicalProductId,
    id: input.id,
    metadata: {},
    row_snapshot: {},
    source_key: "generated:v1:exact_product:cp_chocolate_13089:x:y",
  };
}
