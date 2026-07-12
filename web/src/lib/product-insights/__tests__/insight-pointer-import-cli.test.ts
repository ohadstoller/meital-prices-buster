import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  findActiveQuarantinedRows,
  rowClaimsSemanticQuarantineEntry,
  type ActiveQuarantineVerificationRow,
} from "../../../../scripts/product-insights/import-generated-pointer-insights";

import {
  buildSemanticPointerQuarantineEntryHash,
  buildSemanticPointerQuarantineManifestHash,
  type SemanticPointerQuarantineManifest,
  type SemanticPointerReleaseEvidenceHashes,
} from "../semantic-pointer-quarantine";

const importerPath = path.join(
  process.cwd(),
  "scripts/product-insights/import-generated-pointer-insights.ts",
);
const generatorPath = path.join(
  process.cwd(),
  "scripts/product-insights/generate-insight-pointer-proof.ts",
);
const runtimeSmokePath = path.join(
  process.cwd(),
  "scripts/product-insights/runtime-pointer-insight-smoke.ts",
);
const scanSmokePath = path.join(
  process.cwd(),
  "scripts/product-insights/scan-pointer-insight-smoke.ts",
);
const defaultQuarantineManifestPath = path.join(
  process.cwd(),
  "../docs/data/insight-pointer-semantic-v2-2026-07-12/quarantine-manifest.json",
);
const tempRoots: string[] = [];
const releaseEvidence: SemanticPointerReleaseEvidenceHashes = {
  canonicalNameHash: `canonical_raw_sha256_${"a".repeat(64)}`,
  hostileCorpusHash: `sha256:${"b".repeat(64)}`,
  sourceSetHash: `source_set_sha256_${"c".repeat(64)}`,
  specHash: `spec_sha256_${"d".repeat(64)}`,
};

interface ParsedImporterReport {
  acceptedRows: Array<{ canonical_product_id: string | null }>;
  blockedRows: Array<{ reasons: string[] }>;
  counts: {
    acceptedRows: number;
    blockedRows: number;
    quarantineBlockedRows: number;
  };
  quarantine: {
    blockedSourceRowCount: number;
    exactPairCount: number;
    manifestHash: string;
    releaseRecordCount: number;
    revision: number;
    stillQuarantinedExactPairCount: number;
    stillQuarantinedExactPairs: Array<{
      canonicalProductId: string;
      pointerId: string;
    }>;
  };
  source: {
    sourceKeyPrefix: string;
  };
}

afterEach(() => {
  for (const tempRoot of tempRoots.splice(0)) {
    rmSync(tempRoot, { force: true, recursive: true });
  }
});

describe("generated pointer insight importer CLI", () => {
  it("refuses non-local databases by default before write mode can connect", () => {
    const sourceJsonl = writeJsonl(createTempRoot(), [buildAcceptedRow()]);

    const result = runImporter([
      "--database-url",
      "postgresql://user:secret@railway.internal:5432/railway",
      "--source-jsonl",
      sourceJsonl,
      "--write",
    ]);

    expect(result.status).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain(
      "Refusing to import generated pointer insights into a non-local database.",
    );
  });

  it("keeps writes frozen even after an explicit non-local override", () => {
    const sourceJsonl = writeJsonl(createTempRoot(), [
      { ...buildAcceptedRow(), source_key: "manual:bad" },
    ]);

    const result = runImporter([
      "--database-url",
      "postgresql://user:secret@railway.internal:5432/railway",
      "--source-jsonl",
      sourceJsonl,
      "--allow-non-local-db",
      "--write",
    ]);

    expect(result.status).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain(
      "Generated pointer insight writes are frozen while semantic pointer v2 is audit-only.",
    );
    expect(result.stderr).not.toContain("secret");
  });

  it("keeps local writes frozen before any database connection", () => {
    const sourceJsonl = writeJsonl(createTempRoot(), []);

    const result = runImporter([
      "--database-url",
      "postgresql:///meital_combined_top10_local_20260629",
      "--source-jsonl",
      sourceJsonl,
      "--write",
    ]);

    expect(result.status).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain(
      "Generated pointer insight writes are frozen while semantic pointer v2 is audit-only.",
    );
  });

  it("does not allow write and verify-only modes together", () => {
    const result = runImporter(["--write", "--verify-only"]);

    expect(result.status).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain("Use either --write or --verify-only, not both.");
  });

  it("blocks the known frozen-fish cereal pair and reports quarantine provenance", () => {
    const sourceJsonl = writeJsonl(createTempRoot(), [buildFrozenFishRow()]);

    const result = runImporter([
      "--source-jsonl",
      sourceJsonl,
      "--report-detail",
      "full",
    ]);

    expect(result.status).toBe(0);
    const report = parseReport(result.stdout);
    expect(report.counts).toMatchObject({
      acceptedRows: 0,
      blockedRows: 1,
      quarantineBlockedRows: 1,
    });
    expect(report.blockedRows[0]?.reasons).toContain(
      "quarantined_pointer_canonical_pair",
    );
    expect(report.quarantine).toMatchObject({
      blockedSourceRowCount: 1,
      exactPairCount: 4,
      manifestHash: expect.stringMatching(/^sha256:[a-f0-9]{64}$/u),
      releaseRecordCount: 0,
      revision: 1,
      stillQuarantinedExactPairCount: 4,
      stillQuarantinedExactPairs: [
        { canonicalProductId: "10113", pointerId: "frozen_fish" },
        { canonicalProductId: "11389", pointerId: "frozen_fish" },
        { canonicalProductId: "20175", pointerId: "frozen_fish" },
        { canonicalProductId: "25989", pointerId: "frozen_fish" },
      ],
    });
  });

  it("allows a nearby canonical product that is not the exact quarantined pair", () => {
    const sourceJsonl = writeJsonl(createTempRoot(), [
      buildFrozenFishRow({
        canonical_product_id: "25990",
        metadata: buildPointerMetadata(
          "frozen_fish",
          "25990",
          ["דג קפוא"],
        ),
        source_key:
          "generated:v1:exact_product:cp_frozen_fish_25990:import_tax:pointer_approved_copy_v1",
      }),
    ]);

    const result = runImporter([
      "--source-jsonl",
      sourceJsonl,
      "--report-detail",
      "full",
    ]);

    expect(result.status).toBe(0);
    const report = parseReport(result.stdout);
    expect(report.counts).toMatchObject({ acceptedRows: 1, blockedRows: 0 });
    expect(report.acceptedRows[0]?.canonical_product_id).toBe("25990");
  });

  it("fails closed when pointer provenance is missing or ambiguous", () => {
    const missingPointer = buildAcceptedRow();
    missingPointer.metadata.evidenceRefs = [];
    delete (missingPointer.metadata as Record<string, unknown>).anchorFamilyKey;
    const ambiguousPointer = buildAcceptedRow({
      canonical_product_id: "124",
      metadata: {
        ...buildPointerMetadata("coffee", "124", ["קפה"]),
        evidenceRefs: [
          "pointer:coffee",
          "pointer:tuna",
          "canonical_product:124",
        ],
      },
      source_key:
        "generated:v1:exact_product:cp_coffee_124:market_concentration:pointer_approved_copy_v1",
    });
    const sourceJsonl = writeJsonl(createTempRoot(), [
      missingPointer,
      ambiguousPointer,
    ]);

    const result = runImporter([
      "--source-jsonl",
      sourceJsonl,
      "--report-detail",
      "full",
    ]);

    expect(result.status).toBe(0);
    const report = parseReport(result.stdout);
    expect(report.counts).toMatchObject({ acceptedRows: 0, blockedRows: 2 });
    expect(report.blockedRows[0]?.reasons).toContain(
      "missing_pointer_provenance",
    );
    expect(report.blockedRows[1]?.reasons).toContain(
      "ambiguous_pointer_provenance",
    );
  });

  it("reconciles source-key, row, and metadata provenance before quarantine", () => {
    const metadataMismatch = buildFrozenFishRow();
    metadataMismatch.metadata.evidenceRefs = ["pointer:coffee"];
    const canonicalMismatch = buildAcceptedRow({
      source_key:
        "generated:v1:exact_product:cp_coffee_999:market_concentration:pointer_approved_copy_v1",
    });
    const sourceJsonl = writeJsonl(createTempRoot(), [
      metadataMismatch,
      canonicalMismatch,
    ]);

    const result = runImporter([
      "--source-jsonl",
      sourceJsonl,
      "--report-detail",
      "full",
    ]);

    expect(result.status).toBe(0);
    const report = parseReport(result.stdout);
    expect(report.counts).toMatchObject({ acceptedRows: 0, blockedRows: 2 });
    expect(report.blockedRows[0]?.reasons).toEqual(
      expect.arrayContaining([
        "ambiguous_pointer_provenance",
        "pointer_provenance_mismatch",
        "quarantined_pointer_canonical_pair",
      ]),
    );
    expect(report.blockedRows[1]?.reasons).toContain(
      "source_key_canonical_product_id_mismatch",
    );
  });

  it("canonicalizes bigint-equivalent IDs before exact-pair quarantine", () => {
    const leadingZero = buildFrozenFishRow({
      canonical_product_id: "025989",
      source_key:
        "generated:v1:exact_product:cp_frozen_fish_025989:import_tax:pointer_approved_copy_v1",
    });
    const sourceJsonl = writeJsonl(createTempRoot(), [leadingZero]);

    const result = runImporter([
      "--source-jsonl",
      sourceJsonl,
      "--report-detail",
      "full",
    ]);

    expect(result.status).toBe(0);
    const report = parseReport(result.stdout);
    expect(report.counts).toMatchObject({
      acceptedRows: 0,
      blockedRows: 1,
      quarantineBlockedRows: 1,
    });
    expect(report.blockedRows[0]?.reasons).toEqual(
      expect.arrayContaining([
        "non_canonical_canonical_product_id",
        "quarantined_pointer_canonical_pair",
      ]),
    );
  });

  it("keeps released pairs blocked in the legacy importer even when a v1 row claims matching hashes", () => {
    const tempRoot = createTempRoot();
    const quarantineManifest = writeReleasedManifest(tempRoot);
    const withoutEvidence = writeJsonl(tempRoot, [buildFrozenFishRow()]);

    const blocked = runImporter([
      "--source-jsonl",
      withoutEvidence,
      "--quarantine-manifest",
      quarantineManifest,
      "--report-detail",
      "full",
    ]);

    expect(blocked.status).toBe(0);
    expect(parseReport(blocked.stdout).blockedRows[0]?.reasons).toContain(
      "quarantined_pointer_canonical_pair",
    );

    const withEvidence = writeJsonl(tempRoot, [
      buildFrozenFishRow({
        metadata: {
          ...buildFrozenFishRow().metadata,
          quarantineEvidenceHashes: { ...releaseEvidence },
        },
      }),
    ]);
    const stillBlocked = runImporter([
      "--source-jsonl",
      withEvidence,
      "--quarantine-manifest",
      quarantineManifest,
      "--report-detail",
      "full",
    ]);

    expect(stillBlocked.status).toBe(0);
    const releasedReport = parseReport(stillBlocked.stdout);
    expect(releasedReport.counts).toMatchObject({
      acceptedRows: 0,
      blockedRows: 1,
      quarantineBlockedRows: 1,
    });
    expect(releasedReport.blockedRows[0]?.reasons).toContain(
      "quarantined_pointer_canonical_pair",
    );
    expect(releasedReport.quarantine).toMatchObject({
      releaseRecordCount: 1,
      revision: 2,
      stillQuarantinedExactPairCount: 4,
    });
  });

  it("rejects a tampered quarantine manifest before evaluating source rows", () => {
    const tempRoot = createTempRoot();
    const manifest = JSON.parse(
      readFileSync(defaultQuarantineManifestPath, "utf8"),
    ) as SemanticPointerQuarantineManifest;
    manifest.entries[0].canonicalProductId = "25990";
    const quarantineManifest = path.join(tempRoot, "tampered-manifest.json");
    writeFileSync(
      quarantineManifest,
      JSON.stringify(manifest, null, 2),
      "utf8",
    );
    const sourceJsonl = writeJsonl(tempRoot, [buildAcceptedRow()]);

    const result = runImporter([
      "--source-jsonl",
      sourceJsonl,
      "--quarantine-manifest",
      quarantineManifest,
    ]);

    expect(result.status).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain(
      "Invalid semantic pointer quarantine manifest",
    );
    expect(result.stderr).toContain("manifestHash mismatch");
  });

  it("keeps the importer source namespace v1-only", () => {
    const v2Row = buildFrozenFishRow({
      source_key:
        "generated:v2:exact_product:cp_frozen_fish_25989:import_tax:pointer_approved_copy_v1",
    });
    const sourceJsonl = writeJsonl(createTempRoot(), [v2Row]);

    const result = runImporter([
      "--source-jsonl",
      sourceJsonl,
      "--report-detail",
      "full",
    ]);

    expect(result.status).toBe(0);
    const report = parseReport(result.stdout);
    expect(report.source.sourceKeyPrefix).toBe("generated:v1:exact_product:");
    expect(report.blockedRows[0]?.reasons).toContain("non_pointer_source_key");
    expect(report.blockedRows[0]?.reasons).toContain(
      "quarantined_pointer_canonical_pair",
    );
  });

  it("contains quarantine in dry-run and leaves no partially safe write path", () => {
    const importer = readFileSync(importerPath, "utf8");

    expect(importer).toContain("POINTER_WRITE_FREEZE_REASON");
    expect(importer).toContain("assertGeneratedPointerWriteIsFrozen(options)");
    expect(importer).not.toContain("CREATE TABLE IF NOT EXISTS");
    expect(importer).not.toContain("UPDATE insights AS insight");
    expect(importer).not.toContain('client.query("COMMIT")');
  });

  it("finds active quarantined claims across metadata and canonical-drift provenance", async () => {
    const manifest = JSON.parse(
      readFileSync(defaultQuarantineManifestPath, "utf8"),
    ) as SemanticPointerQuarantineManifest;
    const entry = manifest.entries[0];
    const metadataPointer = verificationRow({
      canonicalProductId: entry.canonicalProductId,
      id: "1",
      metadata: { pointerId: entry.pointerId },
      sourceKey: null,
    });
    const semanticPointer = verificationRow({
      canonicalProductId: entry.canonicalProductId,
      id: "2",
      metadata: { semanticPointer: { pointerId: entry.pointerId } },
      sourceKey: null,
    });
    const sourceCanonicalDrift = verificationRow({
      canonicalProductId: "99999",
      id: "3",
      metadata: null,
      sourceKey: `generated:v1:exact_product:cp_${entry.pointerId}_${entry.canonicalProductId}:import_tax:pointer_approved_copy_v1`,
    });
    const evidenceCanonicalDrift = verificationRow({
      canonicalProductId: "99998",
      id: "4",
      metadata: {
        evidenceRefs: [
          `pointer:${entry.pointerId}`,
          `canonical_product:${entry.canonicalProductId}`,
        ],
      },
      sourceKey: null,
    });
    const unrelated = verificationRow({
      canonicalProductId: "123",
      id: "5",
      metadata: { pointerId: "coffee" },
      sourceKey: null,
    });
    const dbRows = [
      metadataPointer,
      semanticPointer,
      sourceCanonicalDrift,
      evidenceCanonicalDrift,
      unrelated,
    ];
    const query = vi.fn().mockResolvedValue({
      rowCount: dbRows.length,
      rows: dbRows,
    });

    expect(rowClaimsSemanticQuarantineEntry(metadataPointer, entry)).toBe(true);
    expect(rowClaimsSemanticQuarantineEntry(semanticPointer, entry)).toBe(true);
    expect(rowClaimsSemanticQuarantineEntry(sourceCanonicalDrift, entry)).toBe(
      true,
    );
    expect(
      rowClaimsSemanticQuarantineEntry(evidenceCanonicalDrift, entry),
    ).toBe(true);
    expect(rowClaimsSemanticQuarantineEntry(unrelated, entry)).toBe(false);

    const found = await findActiveQuarantinedRows(
      { query } as never,
      manifest,
    );
    expect(found.map((row) => row.id)).toEqual(["1", "2", "3", "4"]);
    expect(query).toHaveBeenCalledOnce();
    expect(query.mock.calls[0]?.[0]).toContain("WHERE active = true");
  });

  it("does not quarantine adjacent canonical or pointer ids by substring", () => {
    const entry = {
      canonicalProductId: "25989",
      pointerId: "frozen_fish",
    } as SemanticPointerQuarantineManifest["entries"][number];
    const adjacentCanonical = verificationRow({
      canonicalProductId: "259890",
      id: "adjacent-canonical",
      metadata: null,
      sourceKey:
        "generated:v1:exact_product:cp_frozen_fish_259890:import_tax:pointer_approved_copy_v1",
    });
    const adjacentPointer = verificationRow({
      canonicalProductId: "25989",
      id: "adjacent-pointer",
      metadata: null,
      sourceKey:
        "generated:v1:exact_product:cp_frozen_fish_extra_25989:import_tax:pointer_approved_copy_v1",
    });

    expect(rowClaimsSemanticQuarantineEntry(adjacentCanonical, entry)).toBe(
      false,
    );
    expect(rowClaimsSemanticQuarantineEntry(adjacentPointer, entry)).toBe(
      false,
    );
  });

  it("makes verify-only fail closed and scopes overlap checks to generated pointer rows", () => {
    const importer = readFileSync(importerPath, "utf8");

    expect(importer).toContain(
      "assertPersistedVerificationPassed(report.persisted)",
    );
    expect(importer).toContain("'%' || pair.anchor_family_key || '%'");
    expect(importer).toContain("WITH expected_pairs AS");
    expect(importer).toContain(
      "COALESCE(insight.source_key, '') = ANY($2::text[])",
    );
  });

  it("does not print raw database URLs from pointer smoke reports", () => {
    const runtimeSmoke = readFileSync(runtimeSmokePath, "utf8");
    const scanSmoke = readFileSync(scanSmokePath, "utf8");

    expect(runtimeSmoke).toContain("databaseUrlRedacted");
    expect(scanSmoke).toContain("databaseUrlRedacted");
    expect(runtimeSmoke).not.toMatch(/^\s*databaseUrl:/mu);
    expect(scanSmoke).not.toMatch(/^\s*databaseUrl:/mu);
  });

  it("redacts database URLs from generated proof command metadata", () => {
    const generator = readFileSync(generatorPath, "utf8");

    expect(generator).toContain("parseInsightPointerProofArgs(args)");
    expect(generator).toContain('"DATABASE_PUBLIC_URL"');
    expect(generator).toContain("assertProofDatabaseTarget");
    expect(generator).toContain("--allow-non-local-db");
    expect(generator).toContain("commandArgs: redactCommandArgs");
    expect(generator).toContain("function redactCommandArgs");
    expect(generator).toContain('args[index - 1] === "--database-url"');
  });
});

function buildAcceptedRow(
  overrides: Record<string, unknown> = {},
) {
  return {
    active: true,
    canonical_product_id: "123",
    category: "market_concentration",
    insight_text: "טקסט בדיקה",
    match_scope: "exact_only",
    metadata: buildPointerMetadata("coffee", "123", ["קפה"]),
    normalized_product_name: "קפה בדיקה",
    product_barcode: null,
    product_name: "קפה בדיקה",
    reason_category: "market_concentration",
    source_key:
      "generated:v1:exact_product:cp_coffee_123:market_concentration:pointer_approved_copy_v1",
    ...overrides,
  };
}

function buildFrozenFishRow(
  overrides: Record<string, unknown> = {},
) {
  return buildAcceptedRow({
    canonical_product_id: "25989",
    metadata: buildPointerMetadata("frozen_fish", "25989", ["דג קפוא"]),
    normalized_product_name: "פריכיות טעימות 3 דגנים 135",
    product_name: "פריכיות טעימות 3 דגנים 135",
    reason_category: "import_tax",
    source_key:
      "generated:v1:exact_product:cp_frozen_fish_25989:import_tax:pointer_approved_copy_v1",
    ...overrides,
  });
}

function buildPointerMetadata(
  pointerId: string,
  canonicalProductId: string,
  seedNames: string[],
) {
  return {
    anchorFamilyKey: `cp_${pointerId}_${canonicalProductId}`,
    evidenceRefs: [
      `pointer:${pointerId}`,
      `canonical_product:${canonicalProductId}`,
    ],
    reviewer: "test",
    scopeType: "exact_product",
    seedNames,
  };
}

function verificationRow(input: {
  canonicalProductId: string;
  id: string;
  metadata: Record<string, unknown> | null;
  sourceKey: string | null;
}): ActiveQuarantineVerificationRow {
  return {
    canonical_product_id: input.canonicalProductId,
    id: input.id,
    metadata: input.metadata,
    product_name: "verification fixture",
    source_key: input.sourceKey,
  };
}

function createTempRoot() {
  const tempRoot = mkdtempSync(path.join(tmpdir(), "pointer-import-cli-"));
  tempRoots.push(tempRoot);
  return tempRoot;
}

function writeJsonl(tempRoot: string, rows: unknown[]) {
  const sourceJsonl = path.join(tempRoot, "rows.jsonl");
  writeFileSync(
    sourceJsonl,
    rows.map((row) => JSON.stringify(row)).join("\n"),
    "utf8",
  );
  return sourceJsonl;
}

function writeReleasedManifest(tempRoot: string) {
  const manifest = JSON.parse(
    readFileSync(defaultQuarantineManifestPath, "utf8"),
  ) as SemanticPointerQuarantineManifest;
  manifest.effectiveAt = "2026-07-20T00:00:00.000Z";
  manifest.revision = 2;
  manifest.releaseRecords = [
    {
      canonicalProductId: "25989",
      classifierVersion: "semantic_v2",
      decision: "release_after_review",
      evidenceHashPreconditions: { ...releaseEvidence },
      expectedQuarantineEntryHash: buildSemanticPointerQuarantineEntryHash(
        manifest.entries[0],
      ),
      pointerId: "frozen_fish",
      rationale: "Reviewed release fixture for exact current evidence hashes.",
      releaseId: "release_frozen_fish_25989_r2",
      reviewedAt: "2026-07-20T00:00:00.000Z",
      reviewedBy: "human:importer_test_reviewer",
    },
  ];
  manifest.manifestHash = buildSemanticPointerQuarantineManifestHash(manifest);

  const manifestPath = path.join(tempRoot, "quarantine-manifest.json");
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), "utf8");
  return manifestPath;
}

function parseReport(stdout: string): ParsedImporterReport {
  return JSON.parse(stdout) as ParsedImporterReport;
}

function runImporter(args: string[]) {
  return spawnSync(process.execPath, ["--import", "tsx", importerPath, ...args], {
    cwd: process.cwd(),
    encoding: "utf8",
    env: {
      ...process.env,
      DATABASE_URL: undefined,
      DATABASE_SSL: undefined,
      DATABASE_SSL_CA: undefined,
      DATABASE_SSL_INSECURE: undefined,
      PGSSLMODE: undefined,
    },
  });
}
