import { describe, expect, it } from "vitest";

import seededManifestJson from "../../../../../docs/data/insight-pointer-semantic-v2-2026-07-12/quarantine-manifest.json";
import {
  buildSemanticPointerPairKey,
  buildSemanticPointerQuarantineEntryHash,
  buildSemanticPointerQuarantineIndex,
  buildSemanticPointerQuarantineManifestHash,
  isSemanticPointerPairQuarantined,
  validateSemanticPointerQuarantineManifest,
  type SemanticPointerQuarantineEntry,
  type SemanticPointerQuarantineManifest,
  type SemanticPointerReleaseEvidenceHashes,
} from "../semantic-pointer-quarantine";
import { semanticPointerHash } from "../semantic-pointer-classifier";

const releasedEvidence: SemanticPointerReleaseEvidenceHashes = {
  canonicalNameHash: `canonical_raw_sha256_${"a".repeat(64)}`,
  hostileCorpusHash: `sha256:${"b".repeat(64)}`,
  sourceSetHash: `source_set_sha256_${"c".repeat(64)}`,
  specHash: `spec_sha256_${"d".repeat(64)}`,
};

describe("semantic pointer exact-pair quarantine", () => {
  it("validates the committed exact-pair manifest and its four frozen-fish hostile controls", () => {
    const validation = validateSemanticPointerQuarantineManifest(
      seededManifestJson,
    );

    expect(validation).toMatchObject({ valid: true, errors: [] });
    expect(
      buildSemanticPointerQuarantineManifestHash(seededManifest()),
    ).toBe(seededManifest().manifestHash);

    const index = buildSemanticPointerQuarantineIndex(seededManifestJson);
    expect(buildSemanticPointerPairKey("frozen_fish", "25989")).toBe(
      "frozen_fish:25989",
    );
    expect(
      isSemanticPointerPairQuarantined(index, "frozen_fish", "25989"),
    ).toBe(true);
    expect(
      isSemanticPointerPairQuarantined(index, "frozen_fish", "10113"),
    ).toBe(true);
    expect(
      isSemanticPointerPairQuarantined(index, "frozen_fish", "20175"),
    ).toBe(true);
    expect(
      isSemanticPointerPairQuarantined(index, "frozen_fish", "11389"),
    ).toBe(true);
    expect(
      isSemanticPointerPairQuarantined(index, "frozen_fish", "25990"),
    ).toBe(false);
    expect(
      isSemanticPointerPairQuarantined(index, "cp_frozen_fish", "25989"),
    ).toBe(false);
  });

  it("rejects tampering and refuses to build an index from an invalid manifest", () => {
    const tampered = seededManifest();
    tampered.entries[0].canonicalProductId = "25990";

    const validation = validateSemanticPointerQuarantineManifest(tampered);
    expect(validation.valid).toBe(false);
    expect(validation.errors).toEqual([
      expect.stringContaining("manifestHash mismatch"),
    ]);
    expect(() => buildSemanticPointerQuarantineIndex(tampered)).toThrow(
      "Invalid semantic pointer quarantine manifest",
    );
  });

  it.each(["025989", "0", "-25989", "cp_25989"])(
    "rejects non-canonical canonicalProductId text %s",
    (canonicalProductId) => {
      const manifest = seededManifest();
      manifest.entries[0].canonicalProductId = canonicalProductId;
      rehash(manifest);

      expect(validateSemanticPointerQuarantineManifest(manifest).errors).toContain(
        "entries[0].canonicalProductId must be canonical positive bigint text",
      );
      expect(
        isSemanticPointerPairQuarantined(
          buildSemanticPointerQuarantineIndex(seededManifest()),
          "frozen_fish",
          canonicalProductId,
        ),
      ).toBe(true);
    },
  );

  it("binds the quarantine lifecycle to the exact canonical name and actor", () => {
    const renamed = seededManifest();
    renamed.entries[0].canonicalName = "פילה סלמון קפוא";
    rehash(renamed);

    expect(validateSemanticPointerQuarantineManifest(renamed).errors).toContain(
      "entries[0].canonicalNameHash must match canonicalName",
    );

    const anonymous = seededManifest() as unknown as Record<string, unknown>;
    const entries = anonymous.entries as Array<Record<string, unknown>>;
    entries[0].quarantinedBy = "";
    expect(validateSemanticPointerQuarantineManifest(anonymous).errors).toContain(
      "entries[0].quarantinedBy must be a non-blank string",
    );
  });

  it("fails closed for malformed or forward-unknown manifest fields without throwing", () => {
    const malformed = seededManifest() as unknown as Record<string, unknown>;
    const entries = malformed.entries as Array<Record<string, unknown>>;
    delete entries[0].evidenceRefs;
    malformed.allowExpiredRelease = true;

    expect(() =>
      validateSemanticPointerQuarantineManifest(malformed),
    ).not.toThrow();
    expect(validateSemanticPointerQuarantineManifest(malformed)).toEqual({
      valid: false,
      errors: expect.arrayContaining([
        "manifest has unsupported field: allowExpiredRelease",
        "entries[0] is missing required field: evidenceRefs",
        "entries[0].evidenceRefs must be a non-empty array of non-blank strings",
      ]),
    });
  });

  it("never treats a reached review date as an automatic release", () => {
    const manifest = seededManifest();
    manifest.revision = 2;
    manifest.effectiveAt = "2030-01-01T00:00:00.000Z";
    manifest.entries[0].reviewDueAt = "2026-07-12T00:00:00.000Z";
    rehash(manifest);

    const index = buildSemanticPointerQuarantineIndex(manifest);
    expect(
      isSemanticPointerPairQuarantined(index, "frozen_fish", "25989"),
    ).toBe(true);
  });

  it("requires an explicit reviewed release and exact current evidence hashes", () => {
    const manifest = releasedManifest();
    const index = buildSemanticPointerQuarantineIndex(manifest);

    expect(
      isSemanticPointerPairQuarantined(index, "frozen_fish", "25989"),
    ).toBe(true);
    expect(
      isSemanticPointerPairQuarantined(index, "frozen_fish", "25989", {
        ...releasedEvidence,
        sourceSetHash: `source_set_sha256_${"e".repeat(64)}`,
      }),
    ).toBe(true);
    expect(
      isSemanticPointerPairQuarantined(
        index,
        "frozen_fish",
        "25989",
        releasedEvidence,
      ),
    ).toBe(false);
  });

  it("keeps an append-only release history and uses only the latest release for the pair", () => {
    const manifest = releasedManifest();
    const latestEvidence: SemanticPointerReleaseEvidenceHashes = {
      ...releasedEvidence,
      sourceSetHash: `source_set_sha256_${"e".repeat(64)}`,
    };
    manifest.revision = 3;
    manifest.effectiveAt = "2026-07-21T00:00:00.000Z";
    manifest.releaseRecords.push({
      ...manifest.releaseRecords[0],
      evidenceHashPreconditions: latestEvidence,
      rationale: "A later human review approved the newer evidence snapshot.",
      releaseId: "release_frozen_fish_25989_r3",
      reviewedAt: "2026-07-21T00:00:00.000Z",
      reviewedBy: "human:second_semantic_reviewer",
    });
    rehash(manifest);

    expect(validateSemanticPointerQuarantineManifest(manifest)).toMatchObject({
      valid: true,
      errors: [],
    });
    const index = buildSemanticPointerQuarantineIndex(manifest);
    expect(index.releasesByPairKey.get("frozen_fish:25989")?.releaseId).toBe(
      "release_frozen_fish_25989_r3",
    );
    expect(
      isSemanticPointerPairQuarantined(
        index,
        "frozen_fish",
        "25989",
        releasedEvidence,
      ),
    ).toBe(true);
    expect(
      isSemanticPointerPairQuarantined(
        index,
        "frozen_fish",
        "25989",
        latestEvidence,
      ),
    ).toBe(false);
  });

  it("rejects release history inserted out of chronological append order", () => {
    const manifest = releasedManifest();
    manifest.revision = 3;
    manifest.effectiveAt = "2026-07-21T00:00:00.000Z";
    manifest.releaseRecords.push({
      ...manifest.releaseRecords[0],
      releaseId: "release_frozen_fish_25989_older",
      reviewedAt: "2026-07-19T00:00:00.000Z",
      reviewedBy: "human:earlier_semantic_reviewer",
    });
    rehash(manifest);

    expect(validateSemanticPointerQuarantineManifest(manifest).errors).toContain(
      "release records must be appended in strictly increasing reviewedAt order for quarantine pair: frozen_fish:25989",
    );
  });

  it("rejects release records without review identity or complete hash preconditions", () => {
    const manifest = releasedManifest() as unknown as Record<string, unknown>;
    const releases = manifest.releaseRecords as Array<Record<string, unknown>>;
    releases[0].reviewedBy = "";
    const evidenceHashes = releases[0]
      .evidenceHashPreconditions as Record<string, unknown>;
    delete evidenceHashes.specHash;

    const validation = validateSemanticPointerQuarantineManifest(manifest);
    expect(validation.valid).toBe(false);
    expect(validation.errors).toEqual(
      expect.arrayContaining([
        "releaseRecords[0].reviewedBy must be a non-blank string",
        "releaseRecords[0].evidenceHashPreconditions is missing required field: specHash",
        "releaseRecords[0].evidenceHashPreconditions.specHash must be a deterministic evidence hash",
      ]),
    );
  });

  it.each([
    "deterministic_rule:semantic_v2",
    "deterministic-rule-semantic-v2",
    "copy-reviewer",
    "pointer_copy_review",
    "bot",
    "system",
    "human:release_bot",
  ])("rejects pseudo-human release reviewer %s", (reviewedBy) => {
    const manifest = releasedManifest();
    manifest.releaseRecords[0].reviewedBy = reviewedBy;
    rehash(manifest);

    expect(validateSemanticPointerQuarantineManifest(manifest).errors).toContain(
      "releaseRecords[0].reviewedBy must identify an independent human reviewer as human:<reviewer-id>",
    );
  });

  it("requires release evidence to name the semantic-v2 classifier", () => {
    const manifest = releasedManifest() as unknown as Record<string, unknown>;
    const releases = manifest.releaseRecords as Array<Record<string, unknown>>;
    releases[0].classifierVersion = "semantic_v1";

    expect(validateSemanticPointerQuarantineManifest(manifest).errors).toContain(
      "releaseRecords[0].classifierVersion must be semantic_v2",
    );
  });

  it("binds a release to the exact reviewed quarantine entry", () => {
    const manifest = releasedManifest();
    manifest.releaseRecords[0].expectedQuarantineEntryHash =
      "sha256:0000000000000000000000000000000000000000000000000000000000000000";
    rehash(manifest);

    expect(
      validateSemanticPointerQuarantineManifest(manifest).errors,
    ).toContainEqual(
      expect.stringContaining("release record entry hash mismatch"),
    );
  });

  it("computes the same content hash regardless of entry or evidence-ref order", () => {
    const left = seededManifest();
    left.revision = 2;
    left.entries.push(secondEntry());

    const right = clone(left);
    right.entries.reverse();
    right.entries[1].evidenceRefs.reverse();

    expect(buildSemanticPointerQuarantineManifestHash(left)).toBe(
      buildSemanticPointerQuarantineManifestHash(right),
    );

    right.revision = 3;
    expect(buildSemanticPointerQuarantineManifestHash(right)).not.toBe(
      buildSemanticPointerQuarantineManifestHash(left),
    );
  });
});

function releasedManifest(): SemanticPointerQuarantineManifest {
  const manifest = seededManifest();
  manifest.revision = 2;
  manifest.effectiveAt = "2026-07-20T00:00:00.000Z";
  manifest.releaseRecords = [
    {
      canonicalProductId: "25989",
      classifierVersion: "semantic_v2",
      decision: "release_after_review",
      evidenceHashPreconditions: { ...releasedEvidence },
      expectedQuarantineEntryHash: buildSemanticPointerQuarantineEntryHash(
        manifest.entries[0],
      ),
      pointerId: "frozen_fish",
      rationale:
        "A reviewer approved release only for the exact semantic-v2 evidence snapshot recorded here.",
      releaseId: "release_frozen_fish_25989_r2",
      reviewedAt: "2026-07-20T00:00:00.000Z",
      reviewedBy: "human:semantic_pointer_reviewer",
    },
  ];
  return rehash(manifest);
}

function secondEntry(): SemanticPointerQuarantineEntry {
  return {
    canonicalName: "Fixture product",
    canonicalNameHash: semanticPointerHash("canonical_raw", "Fixture product"),
    canonicalProductId: "27041",
    evidenceRefs: ["pointer:fruits", "canonical_product:27041"],
    pointerId: "fruits",
    quarantinedAt: "2026-07-12T00:00:00.000Z",
    quarantinedBy: "quarantine_fixture_builder",
    rationale: "Fixture used to prove canonical manifest ordering.",
    reasonCode: "test_fixture",
    reviewDueAt: null,
  };
}

function seededManifest(): SemanticPointerQuarantineManifest {
  return clone(
    seededManifestJson as unknown as SemanticPointerQuarantineManifest,
  );
}

function rehash(
  manifest: SemanticPointerQuarantineManifest,
): SemanticPointerQuarantineManifest {
  manifest.manifestHash = buildSemanticPointerQuarantineManifestHash(manifest);
  return manifest;
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}
