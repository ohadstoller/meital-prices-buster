import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

import {
  buildStaticSourceOfTruthIndex,
  evaluateStaticSourceOfTruthReadiness,
  inspectInactiveBarcodeAliasCandidate,
  lookupCanonicalProductByKey,
  lookupSourceRow,
  type StaticCanonicalSeedFixture,
  type StaticSourceOfTruthArtifacts,
  type StaticSourceOfTruthMappingContract,
  type StaticSourceProductRow,
} from "..";
import {
  loadStaticSourceOfTruthArtifacts,
  staticSourceOfTruthFixturePath,
  staticSourceOfTruthMappingContractPath,
} from "../source-of-truth-artifact-node";

const artifacts = loadStaticSourceOfTruthArtifacts();
const index = buildStaticSourceOfTruthIndex(artifacts);

function cloneArtifacts(): StaticSourceOfTruthArtifacts {
  return JSON.parse(JSON.stringify(artifacts)) as StaticSourceOfTruthArtifacts;
}

function cloneFixture(): StaticCanonicalSeedFixture {
  return cloneArtifacts().fixture;
}

function cloneMappingContract(): StaticSourceOfTruthMappingContract {
  return cloneArtifacts().mappingContract;
}

function writeTempJson(fileName: string, value: unknown): string {
  const tempDir = mkdtempSync(path.join(tmpdir(), "mvp-source-of-truth-"));
  const filePath = path.join(tempDir, fileName);

  writeFileSync(filePath, JSON.stringify(value), "utf8");

  return filePath;
}

function cleanupTempPath(filePath: string): void {
  rmSync(path.dirname(filePath), { recursive: true, force: true });
}

function sourceTuple(row: StaticSourceProductRow) {
  return {
    chainKey: row.chain_key,
    storeRef: row.store_ref,
    sourceItemCode: row.source_item_code,
  };
}

describe("static source-of-truth artifact loader", () => {
  it("loads canonical fixture and mapping contract through Node-only paths", () => {
    expect(staticSourceOfTruthFixturePath()).toBe(
      path.join(process.cwd(), "..", "docs/data/mvp-canonical-seed-fixture.json"),
    );
    expect(staticSourceOfTruthMappingContractPath()).toBe(
      path.join(
        process.cwd(),
        "..",
        "docs/data/mvp-canonical-seed-import-mapping-contract.json",
      ),
    );
    expect(artifacts.fixture).toMatchObject({
      artifact_version: "1.0",
      status: "draft_seed_fixture_not_import_ready",
    });
    expect(artifacts.mappingContract).toMatchObject({
      artifact_version: "1.0",
      artifact_kind: "db_independent_mapping_contract",
      status: "draft_mapping_not_seed_ready",
    });
    expect(artifacts.fixture.canonical_products).toHaveLength(10);
    expect(artifacts.fixture.source_product_rows).toHaveLength(20);
    expect(artifacts.fixture.barcode_alias_candidates).toHaveLength(10);
  });

  it("rejects duplicate canonical keys and source row refs", () => {
    const duplicateCanonicalFixture = cloneFixture();
    duplicateCanonicalFixture.canonical_products = [
      duplicateCanonicalFixture.canonical_products[0],
      {
        ...duplicateCanonicalFixture.canonical_products[1],
        canonical_key: duplicateCanonicalFixture.canonical_products[0].canonical_key,
      },
      ...duplicateCanonicalFixture.canonical_products.slice(2),
    ];
    const duplicateCanonicalPath = writeTempJson(
      "duplicate-canonical-fixture.json",
      duplicateCanonicalFixture,
    );
    const duplicateSourceFixture = cloneFixture();
    duplicateSourceFixture.source_product_rows = [
      duplicateSourceFixture.source_product_rows[0],
      {
        ...duplicateSourceFixture.source_product_rows[1],
        source_row_ref: duplicateSourceFixture.source_product_rows[0].source_row_ref,
      },
      ...duplicateSourceFixture.source_product_rows.slice(2),
    ];
    const duplicateSourcePath = writeTempJson(
      "duplicate-source-fixture.json",
      duplicateSourceFixture,
    );
    const duplicateAliasFixture = cloneFixture();
    duplicateAliasFixture.barcode_alias_candidates = [
      duplicateAliasFixture.barcode_alias_candidates[0],
      {
        ...duplicateAliasFixture.barcode_alias_candidates[1],
        normalized_alias: duplicateAliasFixture.barcode_alias_candidates[0].normalized_alias,
      },
      ...duplicateAliasFixture.barcode_alias_candidates.slice(2),
    ];
    const duplicateAliasPath = writeTempJson(
      "duplicate-alias-fixture.json",
      duplicateAliasFixture,
    );

    try {
      expect(() =>
        loadStaticSourceOfTruthArtifacts({ fixturePath: duplicateCanonicalPath }),
      ).toThrow(/duplicate canonical_key/u);
      expect(() =>
        loadStaticSourceOfTruthArtifacts({ fixturePath: duplicateSourcePath }),
      ).toThrow(/duplicate source_row_ref/u);
      expect(() =>
        loadStaticSourceOfTruthArtifacts({ fixturePath: duplicateAliasPath }),
      ).toThrow(/duplicate normalized_alias/u);
    } finally {
      cleanupTempPath(duplicateCanonicalPath);
      cleanupTempPath(duplicateSourcePath);
      cleanupTempPath(duplicateAliasPath);
    }
  });

  it("rejects readiness and count drift before evaluator use", () => {
    const promotedFixture = cloneFixture();
    promotedFixture.readiness = {
      ...promotedFixture.readiness,
      ready_for_runtime_matching: true as false,
    };
    const promotedFixturePath = writeTempJson("promoted-fixture.json", promotedFixture);
    const driftedMappingContract = cloneMappingContract();
    driftedMappingContract.validation_summary = {
      ...driftedMappingContract.validation_summary,
      source_product_rows_expected: 15,
    };
    const driftedMappingPath = writeTempJson(
      "drifted-mapping-contract.json",
      driftedMappingContract,
    );

    try {
      expect(() =>
        loadStaticSourceOfTruthArtifacts({ fixturePath: promotedFixturePath }),
      ).toThrow(/ready_for_runtime_matching must be false/u);
      expect(() =>
        loadStaticSourceOfTruthArtifacts({ mappingContractPath: driftedMappingPath }),
      ).toThrow(/source_product_rows_expected/u);
    } finally {
      cleanupTempPath(promotedFixturePath);
      cleanupTempPath(driftedMappingPath);
    }
  });
});

describe("static source-of-truth exact lookup scaffold", () => {
  it("builds a valid index with expected counts", () => {
    expect(index.integrityFailures).toEqual([]);
    expect(index.canonicalByKey.size).toBe(10);
    expect(index.sourceRowByRef.size).toBe(20);
    expect(index.sourceRowByTuple.size).toBe(20);
    expect(index.aliasCandidateByNormalizedAlias.size).toBe(10);
  });

  it("resolves canonical products by exact canonical key only", () => {
    const result = lookupCanonicalProductByKey(index, "cp_tnuva_milk_3pct_1l");

    expect(result.status).toBe("found");
    expect(result).toMatchObject({
      canonicalProduct: {
        canonical_key: "cp_tnuva_milk_3pct_1l",
        canonical_name: "חלב תנובה 3% 1 ליטר",
        shared_global_barcode: "7290004131074",
      },
    });
    expect(result.status === "found" ? result.sourceRows : []).toHaveLength(2);
    expect(lookupCanonicalProductByKey(index, "cp_missing")).toEqual({
      status: "not_found",
      reason: "canonical_key_not_in_fixture",
    });
    expect(lookupCanonicalProductByKey(index, " ")).toEqual({
      status: "invalid_query",
      reason: "canonical_key_required",
    });
  });

  it("resolves source rows by exact source row ref", () => {
    const sourceRowRef =
      "PriceFull7290027600007-007-179-20260610-030000.gz#row=1007&ItemCode=7290004131074";
    const result = lookupSourceRow(index, { sourceRowRef });

    expect(result.status).toBe("found");
    expect(result).toMatchObject({
      sourceRow: {
        canonical_key: "cp_tnuva_milk_3pct_1l",
        chain_key: "shufersal",
        store_ref: "store_shufersal_express_ramat_gan_haraa_152",
        source_item_code: "7290004131074",
      },
      canonicalProduct: {
        canonical_key: "cp_tnuva_milk_3pct_1l",
      },
    });
  });

  it("resolves source rows by full chain/store/code tuple", () => {
    const result = lookupSourceRow(index, {
      chainKey: "rami_levy",
      storeRef: "store_rami_levy_ramat_hahayal_dvora_127",
      sourceItemCode: "7290004131074",
    });

    expect(result.status).toBe("found");
    expect(result).toMatchObject({
      sourceRow: {
        canonical_key: "cp_tnuva_milk_3pct_1l",
        chain_key: "rami_levy",
        store_ref: "store_rami_levy_ramat_hahayal_dvora_127",
        source_item_code: "7290004131074",
      },
    });
  });

  it("fails closed for source-code-only and conflicting source lookup inputs", () => {
    const [firstRow, secondRow] = artifacts.fixture.source_product_rows;

    expect(
      lookupSourceRow(index, {
        sourceItemCode: firstRow.source_item_code,
      }),
    ).toEqual({
      status: "invalid_query",
      reason: "source_item_code_alone_not_allowed",
    });
    expect(
      lookupSourceRow(index, {
        sourceRowRef: firstRow.source_row_ref,
        ...sourceTuple(secondRow),
      }),
    ).toEqual({
      status: "invalid_query",
      reason: "conflicting_source_lookup_inputs",
    });
    expect(
      lookupSourceRow(index, {
        sourceRowRef: firstRow.source_row_ref,
        chainKey: secondRow.chain_key,
      }),
    ).toEqual({
      status: "invalid_query",
      reason: "conflicting_source_lookup_inputs",
    });
    expect(
      lookupSourceRow(index, {
        sourceRowRef: firstRow.source_row_ref,
        storeRef: secondRow.store_ref,
      }),
    ).toEqual({
      status: "invalid_query",
      reason: "conflicting_source_lookup_inputs",
    });
    expect(
      lookupSourceRow(index, {
        sourceRowRef: firstRow.source_row_ref,
        sourceItemCode: "not-the-row-code",
      }),
    ).toEqual({
      status: "invalid_query",
      reason: "conflicting_source_lookup_inputs",
    });
    expect(
      lookupSourceRow(index, {
        sourceRowRef: firstRow.source_row_ref,
        chainKey: firstRow.chain_key,
      }).status,
    ).toBe("found");
    expect(
      lookupSourceRow(index, {
        sourceRowRef: firstRow.source_row_ref,
        ...sourceTuple(firstRow),
      }).status,
    ).toBe("found");
    expect(
      lookupSourceRow(index, {
        sourceRowRef: "PriceFull7290027600007-007-179-missing.gz#row=1",
      }),
    ).toEqual({
      status: "not_found",
      reason: "source_row_ref_not_in_fixture",
    });
  });

  it("inspects inactive barcode alias candidates without granting runtime use", () => {
    const result = inspectInactiveBarcodeAliasCandidate(index, "7290004131074");

    expect(result.status).toBe("found");
    expect(result).toMatchObject({
      aliasCandidate: {
        canonical_key: "cp_tnuva_milk_3pct_1l",
        alias_type: "barcode",
        alias_creation_method: "barcode_global",
        normalized_alias: "7290004131074",
        barcode_kind: "global_ean13",
        runtime_active: false,
      },
      canonicalProduct: {
        canonical_key: "cp_tnuva_milk_3pct_1l",
      },
      mayActivate: false,
      mayAutoAccept: false,
      mayMatchRuntime: false,
      mayPromoteLiveProof: false,
    });
    expect(result.status === "found" ? result.blockedReasons : []).toEqual(
      expect.arrayContaining([
        "db_seed_not_implemented",
        "alias_review_not_promoted",
        "gold_set_review_pending",
        "receipt_inputs_missing",
        "evaluator_live_proof_pending",
      ]),
    );
    expect(inspectInactiveBarcodeAliasCandidate(index, "7299999999999")).toEqual({
      status: "not_found",
      reason: "inactive_barcode_alias_candidate_not_in_fixture",
    });
  });

  it("does not fuzzy-match near-miss names or non-fixture inputs", () => {
    expect(lookupCanonicalProductByKey(index, "milk 3%")).toEqual({
      status: "not_found",
      reason: "canonical_key_not_in_fixture",
    });
    expect(
      lookupSourceRow(index, {
        chainKey: "shufersal",
        storeRef: "store_shufersal_express_ramat_gan_haraa_152",
        sourceItemCode: "milk 3%",
      }),
    ).toEqual({
      status: "not_found",
      reason: "source_tuple_not_in_fixture",
    });
    expect(inspectInactiveBarcodeAliasCandidate(index, "חלב תנובה 3%")).toEqual({
      status: "not_found",
      reason: "inactive_barcode_alias_candidate_not_in_fixture",
    });
  });

  it("reports readiness as blocked static scaffold only", () => {
    const report = evaluateStaticSourceOfTruthReadiness(index);

    expect(report).toMatchObject({
      status: "blocked_static_fixture_scaffold",
      maySeedDb: false,
      mayRunImportScript: false,
      mayActivateAliases: false,
      mayMatchRuntime: false,
      mayEvaluate: false,
      mayPromoteLiveProof: false,
      counts: {
        canonicalProducts: 10,
        sourceProductRows: 20,
        inactiveBarcodeAliasCandidates: 10,
        storePriceRowsExpected: 0,
      },
      integrityFailures: [],
    });
    expect(Object.values(report.fixtureReadiness).every((value) => value === false)).toBe(
      true,
    );
    expect(Object.values(report.mappingReadiness).every((value) => value === false)).toBe(
      true,
    );
    expect(report.promotionGates).toHaveProperty("alias_activation");
    expect(report.blockedReasons).toEqual(
      expect.arrayContaining([
        "db_seed_script_implementation",
        "receipt_inputs_collection",
        "gold_set_human_review",
        "source_of_truth_evaluator_live_proof",
        "active_aliases_promoted",
      ]),
    );
  });

  it("returns invalid_fixture from pure lookup paths when indexes have integrity failures", () => {
    const badArtifacts = cloneArtifacts();
    badArtifacts.fixture.validation_summary.source_product_row_count = 15;
    const badIndex = buildStaticSourceOfTruthIndex(badArtifacts);

    expect(badIndex.integrityFailures).toContain(
      "fixture source_product_row_count does not match rows",
    );
    expect(lookupCanonicalProductByKey(badIndex, "cp_tnuva_milk_3pct_1l")).toMatchObject({
      status: "invalid_fixture",
      reason: "static_fixture_integrity_failed",
      integrityFailures: expect.arrayContaining([
        "fixture source_product_row_count does not match rows",
      ]),
    });
    expect(evaluateStaticSourceOfTruthReadiness(badIndex)).toMatchObject({
      status: "invalid_fixture",
      mayEvaluate: false,
      mayMatchRuntime: false,
    });
  });
});
