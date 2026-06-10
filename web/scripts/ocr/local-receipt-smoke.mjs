#!/usr/bin/env node
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const IMAGE_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".heic", ".webp"]);
const HASH_PREFIX_LENGTH = 12;

function getRepoRoot() {
  const scriptPath = fileURLToPath(import.meta.url);
  return path.resolve(path.dirname(scriptPath), "../../..");
}

function parseArgs(argv) {
  const options = {
    receiptsDir: path.join(getRepoRoot(), "receipts"),
    corpusMode: "default_ignored_local_folder",
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--receipts-dir") {
      const value = argv[index + 1];
      if (!value) {
        throw new Error("Missing value for --receipts-dir");
      }
      options.receiptsDir = path.resolve(value);
      options.corpusMode = "operator_override_unverified";
      index += 1;
      continue;
    }

    throw new Error(`Unknown argument: ${arg}`);
  }

  return options;
}

function listReceiptImages(receiptsDir) {
  if (!existsSync(receiptsDir)) {
    return [];
  }

  return readdirSync(receiptsDir)
    .map((name) => path.join(receiptsDir, name))
    .filter((candidatePath) => {
      const extension = path.extname(candidatePath).toLowerCase();
      return IMAGE_EXTENSIONS.has(extension) && statSync(candidatePath).isFile();
    })
    .sort((left, right) => left.localeCompare(right));
}

function hashFile(filePath) {
  return createHash("sha256").update(readFileSync(filePath)).digest("hex");
}

function summarizeImages(imagePaths) {
  const groups = new Map();

  for (const [index, imagePath] of imagePaths.entries()) {
    const hash = hashFile(imagePath);
    const group = groups.get(hash) ?? {
      hash,
      ordinals: [],
    };
    group.ordinals.push(index + 1);
    groups.set(hash, group);
  }

  const duplicateGroups = [...groups.values()]
    .filter((group) => group.ordinals.length > 1)
    .map((group, index) => ({
      duplicate_group_ordinal: index + 1,
      hash_prefix: group.hash.slice(0, HASH_PREFIX_LENGTH),
      file_ordinals: group.ordinals,
    }));

  return {
    receipt_file_count: imagePaths.length,
    unique_image_count: groups.size,
    duplicate_group_count: duplicateGroups.length,
    duplicate_groups: duplicateGroups,
  };
}

function getTesseractStatus() {
  const versionResult = spawnSync("tesseract", ["--version"], {
    encoding: "utf8",
  });

  if (versionResult.error || versionResult.status !== 0) {
    return {
      tesseract_available: false,
      tesseract_version: null,
      installed_languages: [],
      hebrew_traineddata_available: false,
    };
  }

  const languagesResult = spawnSync("tesseract", ["--list-langs"], {
    encoding: "utf8",
  });
  const languageLines =
    languagesResult.status === 0
      ? languagesResult.stdout
          .split(/\r?\n/)
          .map((line) => line.trim())
          .filter((line) => line && !line.startsWith("List of available languages"))
      : [];

  const installedLanguages = [...new Set(languageLines)].sort((left, right) =>
    left.localeCompare(right),
  );

  return {
    tesseract_available: true,
    tesseract_version: versionResult.stdout.split(/\r?\n/)[0]?.trim() || null,
    installed_languages: installedLanguages,
    hebrew_traineddata_available: installedLanguages.includes("heb"),
  };
}

function resolveReadinessStatus({ receipt_file_count, tesseract_available, hebrew_traineddata_available }) {
  if (receipt_file_count === 0) {
    return "blocked_missing_local_receipts";
  }
  if (!tesseract_available) {
    return "blocked_missing_tesseract";
  }
  if (!hebrew_traineddata_available) {
    return "blocked_missing_hebrew_traineddata";
  }
  return "ready_for_local_smoke_without_ocr_execution";
}

function buildReport(options) {
  const imagePaths = listReceiptImages(options.receiptsDir);
  const imageSummary = summarizeImages(imagePaths);
  const tesseractStatus = getTesseractStatus();
  const readiness_status = resolveReadinessStatus({
    receipt_file_count: imageSummary.receipt_file_count,
    ...tesseractStatus,
  });

  return {
    artifact: "local_receipt_ocr_smoke_readiness",
    artifact_version: "1.0",
    status: "local_only_not_evidence",
    readiness_status,
    corpus_mode: options.corpusMode,
    ocr_attempted: false,
    output_sanitized: true,
    local_corpus: imageSummary,
    ocr_prerequisites: tesseractStatus,
    evidence_boundaries: {
      mvp_proof_evidence: false,
      ocr_benchmark_evidence: false,
      matching_demo_input: false,
      evaluator_input: false,
      source_resolution_input: false,
      live_proof_input: false,
    },
  };
}

try {
  const report = buildReport(parseArgs(process.argv.slice(2)));
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
}
