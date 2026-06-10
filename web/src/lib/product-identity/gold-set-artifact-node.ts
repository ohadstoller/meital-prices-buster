import { readFileSync } from "node:fs";
import path from "node:path";

import type { GoldSetArtifact } from "./gold-set-evaluator";

export function goldSetArtifactPath(cwd = process.cwd()): string {
  return path.join(cwd, "..", "docs/data/mvp-gold-set.json");
}

export function loadGoldSetArtifact(
  filePath = goldSetArtifactPath(),
): GoldSetArtifact {
  const parsed = parseGoldSetJson(filePath);

  validateGoldSetArtifact(parsed, filePath);

  return parsed as GoldSetArtifact;
}

function parseGoldSetJson(filePath: string): unknown {
  const json = readFileSync(filePath, "utf8");

  try {
    return JSON.parse(json) as unknown;
  } catch (error) {
    throw new Error(
      `Invalid gold-set JSON at ${filePath}: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

function validateGoldSetArtifact(value: unknown, filePath: string): void {
  if (!isRecord(value)) {
    throw new Error(`Invalid gold-set artifact at ${filePath}: expected object.`);
  }

  if (value.artifact_version !== "1.0") {
    throw new Error(
      `Unsupported gold-set artifact_version at ${filePath}: ${String(value.artifact_version)}`,
    );
  }

  if (value.status !== "draft_review_required") {
    throw new Error(
      `Unsupported gold-set status at ${filePath}: ${String(value.status)}`,
    );
  }

  if (!Array.isArray(value.cases)) {
    throw new Error(`Invalid gold-set artifact at ${filePath}: missing cases array.`);
  }

  const seenCaseIds = new Set<string>();

  for (const [index, goldCase] of value.cases.entries()) {
    if (!isRecord(goldCase) || typeof goldCase.case_id !== "string") {
      throw new Error(
        `Invalid gold-set case at ${filePath} index ${index}: missing case_id.`,
      );
    }

    if (seenCaseIds.has(goldCase.case_id)) {
      throw new Error(
        `Invalid gold-set artifact at ${filePath}: duplicate case_id ${goldCase.case_id}.`,
      );
    }

    seenCaseIds.add(goldCase.case_id);
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
