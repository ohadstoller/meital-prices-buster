import { readFileSync } from "node:fs";
import path from "node:path";

import type { SourceResolutionEvidenceArtifact } from "./barcode-blocker-resolution";

export function sourceResolutionEvidenceArtifactPath(cwd = process.cwd()): string {
  return path.join(cwd, "..", "docs/data/mvp-source-resolution-evidence.json");
}

export function loadSourceResolutionEvidenceArtifact(
  filePath = sourceResolutionEvidenceArtifactPath(),
): SourceResolutionEvidenceArtifact {
  const parsed = parseSourceResolutionEvidenceJson(filePath);

  validateSourceResolutionEvidenceArtifact(parsed, filePath);

  return parsed as SourceResolutionEvidenceArtifact;
}

function parseSourceResolutionEvidenceJson(filePath: string): unknown {
  const json = readFileSync(filePath, "utf8");

  try {
    return JSON.parse(json) as unknown;
  } catch (error) {
    throw new Error(
      `Invalid source-resolution evidence JSON at ${filePath}: ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
  }
}

function validateSourceResolutionEvidenceArtifact(value: unknown, filePath: string): void {
  if (!isRecord(value)) {
    throw new Error(`Invalid source-resolution evidence artifact at ${filePath}: expected object.`);
  }

  if (value.artifact_version !== "1.3") {
    throw new Error(
      `Unsupported source-resolution evidence artifact_version at ${filePath}: ${String(
        value.artifact_version,
      )}`,
    );
  }

  if (value.scope_status !== "partial_source_evidence_collected") {
    throw new Error(
      `Unsupported source-resolution evidence scope_status at ${filePath}: ${String(
        value.scope_status,
      )}`,
    );
  }

  if (!Array.isArray(value.barcode_replacements)) {
    throw new Error(
      `Invalid source-resolution evidence artifact at ${filePath}: missing barcode_replacements array.`,
    );
  }

  if (!isRecord(value.validation_summary)) {
    throw new Error(
      `Invalid source-resolution evidence artifact at ${filePath}: missing validation_summary.`,
    );
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
