#!/usr/bin/env node
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const IMAGE_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".heic", ".webp"]);
const HASH_PREFIX_LENGTH = 12;
const SMALL_FILE_BYTES = 100_000;
const LARGE_FILE_BYTES = 2_000_000;

const IMAGE_SIGNATURES = [
  { profile: "jpeg_binary", bytes: [0xff, 0xd8, 0xff] },
  { profile: "png_binary", bytes: [0x89, 0x50, 0x4e, 0x47] },
  { profile: "webp_binary", asciiAt: [8, "WEBP"] },
  { profile: "heic_binary", asciiAt: [4, "ftyp"] },
];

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

function readImageBuffer(filePath) {
  return readFileSync(filePath);
}

function detectImageProfile(buffer) {
  for (const signature of IMAGE_SIGNATURES) {
    if (
      "bytes" in signature &&
      signature.bytes.every((byte, index) => buffer[index] === byte)
    ) {
      return signature.profile;
    }

    if ("asciiAt" in signature) {
      const [offset, marker] = signature.asciiAt;
      if (buffer.subarray(offset, offset + marker.length).toString("ascii") === marker) {
        return signature.profile;
      }
    }
  }

  return "unsupported_or_unknown_binary";
}

function getByteSizeBucket(byteLength) {
  if (byteLength < SMALL_FILE_BYTES) {
    return "small_under_100kb";
  }
  if (byteLength >= LARGE_FILE_BYTES) {
    return "large_2mb_or_more";
  }
  return "medium_100kb_to_under_2mb";
}

function incrementCount(record, key) {
  record[key] = (record[key] ?? 0) + 1;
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

function buildPreprocessingReadiness(imagePaths, tesseractStatus) {
  const profileCounts = {};
  const byteSizeBucketCounts = {
    small_under_100kb: 0,
    medium_100kb_to_under_2mb: 0,
    large_2mb_or_more: 0,
  };
  let supportedHeaderCount = 0;
  let unsupportedHeaderCount = 0;

  for (const imagePath of imagePaths) {
    const buffer = readImageBuffer(imagePath);
    const profile = detectImageProfile(buffer);

    incrementCount(profileCounts, profile);
    incrementCount(byteSizeBucketCounts, getByteSizeBucket(buffer.byteLength));

    if (profile === "unsupported_or_unknown_binary") {
      unsupportedHeaderCount += 1;
    } else {
      supportedHeaderCount += 1;
    }
  }

  const preprocessingCandidateProfiles = Object.entries(profileCounts)
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([profile, count], index) => ({
      profile_ordinal: index + 1,
      profile,
      image_count: count,
    }));

  return {
    schema_version: "1.0",
    analysis_attempted: true,
    image_header_profile_count: preprocessingCandidateProfiles.length,
    supported_header_count: supportedHeaderCount,
    unsupported_header_count: unsupportedHeaderCount,
    small_file_count: byteSizeBucketCounts.small_under_100kb,
    large_file_count: byteSizeBucketCounts.large_2mb_or_more,
    byte_size_bucket_counts: byteSizeBucketCounts,
    preprocessing_candidate_profiles: preprocessingCandidateProfiles,
    recommended_next_local_action: getRecommendedLocalAction({
      receipt_file_count: imagePaths.length,
      unsupported_header_count: unsupportedHeaderCount,
      ...tesseractStatus,
    }),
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

function getRecommendedLocalAction({
  receipt_file_count,
  tesseract_available,
  hebrew_traineddata_available,
  unsupported_header_count,
}) {
  if (receipt_file_count === 0) {
    return "add_local_receipt_images_before_preprocessing_smoke";
  }
  if (unsupported_header_count > 0) {
    return "review_local_image_formats_before_preprocessing_smoke";
  }
  if (!tesseract_available) {
    return "install_tesseract_before_local_ocr_readiness";
  }
  if (!hebrew_traineddata_available) {
    return "install_hebrew_traineddata_before_ocr";
  }
  return "ready_for_non_text_preprocessing_smoke";
}

function buildReport(options) {
  const imagePaths = listReceiptImages(options.receiptsDir);
  const imageSummary = summarizeImages(imagePaths);
  const tesseractStatus = getTesseractStatus();
  const preprocessingReadiness = buildPreprocessingReadiness(imagePaths, tesseractStatus);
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
    preprocessing_readiness: preprocessingReadiness,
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
