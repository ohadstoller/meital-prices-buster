import { readFileSync } from "node:fs";
import path from "node:path";

import {
  buildStaticSourceOfTruthIndex,
  type StaticCanonicalSeedFixture,
  type StaticSourceOfTruthArtifacts,
  type StaticSourceOfTruthMappingContract,
} from "./source-of-truth-evaluator";

export interface StaticSourceOfTruthArtifactPaths {
  fixturePath?: string;
  mappingContractPath?: string;
}

export function staticSourceOfTruthFixturePath(cwd = process.cwd()): string {
  return path.join(cwd, "..", "docs/data/mvp-canonical-seed-fixture.json");
}

export function staticSourceOfTruthMappingContractPath(cwd = process.cwd()): string {
  return path.join(cwd, "..", "docs/data/mvp-canonical-seed-import-mapping-contract.json");
}

export function loadStaticSourceOfTruthArtifacts(
  paths: StaticSourceOfTruthArtifactPaths = {},
): StaticSourceOfTruthArtifacts {
  const fixturePath = paths.fixturePath ?? staticSourceOfTruthFixturePath();
  const mappingContractPath =
    paths.mappingContractPath ?? staticSourceOfTruthMappingContractPath();
  const fixture = parseJson(fixturePath);
  const mappingContract = parseJson(mappingContractPath);

  validateFixtureShape(fixture, fixturePath);
  validateMappingContractShape(mappingContract, mappingContractPath);
  validateFixtureIntegrity(
    {
      fixture: fixture as StaticCanonicalSeedFixture,
      mappingContract: mappingContract as StaticSourceOfTruthMappingContract,
    },
    fixturePath,
  );

  return {
    fixture: fixture as StaticCanonicalSeedFixture,
    mappingContract: mappingContract as StaticSourceOfTruthMappingContract,
  };
}

function parseJson(filePath: string): unknown {
  const json = readFileSync(filePath, "utf8");

  try {
    return JSON.parse(json) as unknown;
  } catch (error) {
    throw new Error(
      `Invalid source-of-truth JSON at ${filePath}: ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
  }
}

function validateFixtureShape(value: unknown, filePath: string): void {
  if (!isRecord(value)) {
    throw new Error(`Invalid canonical seed fixture at ${filePath}: expected object.`);
  }

  if (value.artifact_version !== "1.0") {
    throw new Error(
      `Unsupported canonical seed fixture artifact_version at ${filePath}: ${String(
        value.artifact_version,
      )}`,
    );
  }

  if (value.status !== "draft_seed_fixture_not_import_ready") {
    throw new Error(
      `Unsupported canonical seed fixture status at ${filePath}: ${String(value.status)}`,
    );
  }

  requireArray(value.canonical_products, filePath, "canonical_products");
  requireArray(value.source_product_rows, filePath, "source_product_rows");
  requireArray(value.barcode_alias_candidates, filePath, "barcode_alias_candidates");
  requireRecord(value.validation_summary, filePath, "canonical seed fixture", "validation_summary");
  requireArray(value.blocked_next_steps, filePath, "blocked_next_steps");
  requireFalseReadiness(
    value.readiness,
    filePath,
    [
      "ready_for_db_seed",
      "ready_for_alias_activation",
      "ready_for_runtime_matching",
      "ready_for_evaluator",
      "ready_for_live_proof",
    ],
    "canonical seed fixture",
  );
}

function validateMappingContractShape(value: unknown, filePath: string): void {
  if (!isRecord(value)) {
    throw new Error(`Invalid mapping contract at ${filePath}: expected object.`);
  }

  if (value.artifact_version !== "1.0") {
    throw new Error(
      `Unsupported mapping contract artifact_version at ${filePath}: ${String(
        value.artifact_version,
      )}`,
    );
  }

  if (value.artifact_kind !== "db_independent_mapping_contract") {
    throw new Error(
      `Unsupported mapping contract kind at ${filePath}: ${String(value.artifact_kind)}`,
    );
  }

  if (value.status !== "draft_mapping_not_seed_ready") {
    throw new Error(
      `Unsupported mapping contract status at ${filePath}: ${String(value.status)}`,
    );
  }

  if (!isRecord(value.promotion_gates)) {
    throw new Error(`Invalid mapping contract at ${filePath}: missing promotion_gates.`);
  }

  requireRecord(value.validation_summary, filePath, "mapping contract", "validation_summary");
  requireArray(value.blocked_next_steps, filePath, "blocked_next_steps");
  requireFalseReadiness(
    value.readiness,
    filePath,
    [
      "ready_for_db_seed",
      "ready_for_import_script",
      "ready_for_alias_activation",
      "ready_for_runtime_matching",
      "ready_for_evaluator",
      "ready_for_live_proof",
    ],
    "mapping contract",
  );
}

function validateFixtureIntegrity(
  artifacts: StaticSourceOfTruthArtifacts,
  filePath: string,
): void {
  const index = buildStaticSourceOfTruthIndex(artifacts);

  if (index.integrityFailures.length > 0) {
    throw new Error(
      `Invalid static source-of-truth artifacts at ${filePath}: ${index.integrityFailures.join(
        "; ",
      )}`,
    );
  }
}

function requireArray(value: unknown, filePath: string, key: string): void {
  if (!Array.isArray(value)) {
    throw new Error(`Invalid static source-of-truth artifact at ${filePath}: missing ${key} array.`);
  }
}

function requireRecord(value: unknown, filePath: string, label: string, key: string): void {
  if (!isRecord(value)) {
    throw new Error(`Invalid ${label} at ${filePath}: missing ${key}.`);
  }
}

function requireFalseReadiness(
  value: unknown,
  filePath: string,
  keys: string[],
  label: string,
): void {
  if (!isRecord(value)) {
    throw new Error(`Invalid ${label} at ${filePath}: missing readiness.`);
  }

  for (const key of keys) {
    if (value[key] !== false) {
      throw new Error(`Invalid ${label} at ${filePath}: ${key} must be false.`);
    }
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
