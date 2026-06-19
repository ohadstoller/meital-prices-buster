#!/usr/bin/env node

import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "../../..");

const DEFAULT_INPUTS_PATH = path.join(
  REPO_ROOT,
  "docs/data/selected-store-source-review-decision-inputs-2026-06-19.json",
);

const HEBREW_STOP_WORDS = new Set([
  "עם",
  "ל",
  "של",
  "את",
  "על",
  "יחידה",
  "יחידות",
  "גרם",
  "גרמים",
  "מיליליטר",
  "ליטר",
  "לא",
  "ידוע",
]);

function main() {
  const options = parseArgs(process.argv.slice(2));
  const inputs = loadJson(options.inputsPath);
  const report = buildPrecheckReport(inputs, options.inputsPath);
  console.log(JSON.stringify(report, null, 2));
}

function parseArgs(args) {
  const options = {
    inputsPath: DEFAULT_INPUTS_PATH,
  };

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--") continue;

    if (arg === "--inputs") {
      options.inputsPath = path.resolve(requireNextArg(args, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--help" || arg === "-h") {
      printHelp();
      process.exit(0);
    }

    throw new Error(`Unsupported argument: ${arg}`);
  }

  return options;
}

function buildPrecheckReport(inputs, inputsPath) {
  assert(
    inputs?.artifactKind === "selected_store_source_review_decision_inputs",
    "Input must be selected_store_source_review_decision_inputs.",
  );
  const rows = inputs.rows ?? [];
  assert(Array.isArray(rows), "Input decision artifact must include rows array.");

  const precheckRows = rows.map((row) => buildPrecheckRow(row));

  return {
    artifactKind: "selected_store_source_review_precheck",
    artifactVersion: "1.0",
    status: "precheck_only_source_review_still_pending",
    generatedAt: new Date().toISOString(),
    inputRefs: {
      decisionInputsRef: repoRelativeOrSanitized(inputsPath),
      snapshotId: inputs.inputRefs?.snapshotId ?? null,
      snapshotDate: inputs.inputRefs?.snapshotDate ?? null,
    },
    summary: {
      totalCandidates: precheckRows.length,
      pendingDecisionRows: precheckRows.length,
      approvedDecisionRows: 0,
      importEligibleNow: 0,
      humanMayConsiderA: precheckRows.filter(
        (row) => row.precheck_bucket === "human_may_consider_a_with_evidence",
      ).length,
      keepPendingNeedEvidence: precheckRows.filter(
        (row) => row.precheck_bucket === "keep_pending_need_human_or_external_evidence",
      ).length,
      likelyReject: precheckRows.filter(
        (row) => row.precheck_bucket === "reject_likely_different_product_or_package",
      ).length,
    },
    rows: precheckRows,
    capabilityFlags: {
      aliasActivationAllowed: false,
      canonicalWritesAllowed: false,
      evaluatorPromotionAllowed: false,
      fuzzyMatchingAllowed: false,
      liveProofPromoted: false,
      productAliasesWritten: false,
      sourceProductsWritten: false,
      sourceTruthWritesAllowed: false,
      storePricesWritten: false,
    },
    blockers: [
      "precheck_is_not_human_source_review",
      "source_review_decisions_not_recorded",
      "controlled_import_slice_required_after_approved_decisions",
      "db_evaluator_required_before_truth_or_alias_promotion",
    ],
  };
}

function buildPrecheckRow(row) {
  const sourceRows = row.source_rows ?? [];
  assert(sourceRows.length === 2, `Expected exactly 2 source rows for ${row.item_code}.`);
  const [first, second] = sourceRows;
  const firstName = String(first.item_name ?? "");
  const secondName = String(second.item_name ?? "");
  const firstTokens = tokenizeName(firstName);
  const secondTokens = tokenizeName(secondName);
  const sharedTokens = [...firstTokens].filter((token) => secondTokens.has(token)).sort();
  const tokenOverlap = computeOverlap(firstTokens, secondTokens);
  const firstQuantity = extractComparableQuantity(firstName, first);
  const secondQuantity = extractComparableQuantity(secondName, second);
  const quantitySignal = classifyQuantitySignal(firstQuantity, secondQuantity);
  const packageConflict = hasPackageConflict(firstName, secondName);
  const distinguishingVariantMissing = hasDistinguishingVariantMissing(firstName, secondName);
  const precheckBucket = classifyPrecheckBucket({
    distinguishingVariantMissing,
    packageConflict,
    quantitySignal,
    sharedTokens,
    tokenOverlap,
  });

  return {
    item_code: row.item_code,
    selected_review_option: null,
    decision_state: row.decision_state ?? "pending",
    precheck_bucket: precheckBucket,
    precheck_hint: buildPrecheckHint(precheckBucket),
    name_similarity: {
      first_normalized_name: normalizeName(firstName),
      second_normalized_name: normalizeName(secondName),
      first_tokens: [...firstTokens].sort(),
      second_tokens: [...secondTokens].sort(),
      shared_tokens: sharedTokens,
      token_overlap_ratio: round(tokenOverlap),
    },
    quantity_signal: quantitySignal,
    package_conflict_detected: packageConflict,
    distinguishing_variant_missing: distinguishingVariantMissing,
    identity_risks: row.identity_risks ?? [],
    source_rows: sourceRows,
    import_gate: {
      may_import_now: false,
      reason: "precheck_only_waiting_for_human_source_review_and_evaluator",
    },
  };
}

function classifyPrecheckBucket({
  distinguishingVariantMissing,
  packageConflict,
  quantitySignal,
  sharedTokens,
  tokenOverlap,
}) {
  if (packageConflict) return "reject_likely_different_product_or_package";
  if (distinguishingVariantMissing) return "keep_pending_need_human_or_external_evidence";

  const hasStrongNameEvidence = sharedTokens.length >= 2 || tokenOverlap >= 0.5;
  const quantitySupportsReview =
    quantitySignal === "compatible_quantity" || quantitySignal === "one_side_quantity_unknown";

  if (hasStrongNameEvidence && quantitySupportsReview) {
    return "human_may_consider_a_with_evidence";
  }

  return "keep_pending_need_human_or_external_evidence";
}

function buildPrecheckHint(bucket) {
  if (bucket === "human_may_consider_a_with_evidence") {
    return "Human reviewer can consider A, but this report records no approval.";
  }
  if (bucket === "reject_likely_different_product_or_package") {
    return "Human reviewer should inspect likely package or variant conflict before any approval.";
  }
  return "Keep pending unless a reviewer has stronger external identity evidence.";
}

function tokenizeName(value) {
  const normalized = normalizeName(value);
  return new Set(
    normalized
      .split(" ")
      .map((token) => token.trim())
      .filter((token) => token.length >= 2)
      .filter((token) => !/^\d+(?:[.]\d+)?$/u.test(token))
      .filter((token) => !HEBREW_STOP_WORDS.has(token)),
  );
}

function normalizeName(value) {
  return String(value)
    .replace(/[״׳"']/gu, "")
    .replace(/[+]/gu, " ")
    .replace(/([א-ת])(\d)/gu, "$1 $2")
    .replace(/(\d)([א-ת])/gu, "$1 $2")
    .replace(/[^\p{L}\p{N}.]+/gu, " ")
    .replace(/\s+/gu, " ")
    .trim()
    .toLowerCase();
}

function computeOverlap(firstTokens, secondTokens) {
  const smallerSize = Math.min(firstTokens.size, secondTokens.size);
  if (smallerSize === 0) return 0;
  let shared = 0;
  for (const token of firstTokens) {
    if (secondTokens.has(token)) shared += 1;
  }
  return shared / smallerSize;
}

function extractComparableQuantity(name, sourceRow) {
  const fromName = extractQuantityFromName(name);
  if (fromName) return fromName;

  const value = Number(sourceRow.quantity_value);
  const unit = normalizeUnit(sourceRow.quantity_unit);
  if (Number.isFinite(value) && value > 0 && unit !== "unknown") {
    return { unit, value };
  }
  return null;
}

function extractQuantityFromName(name) {
  const normalized = String(name).replace(/[״"]/gu, "\"");
  const countMatch = normalized.match(/(\d+(?:[.,]\d+)?)\s*(?:יח|יחידות)\b/u);
  if (countMatch) return { unit: "unit_count", value: parseNumber(countMatch[1]) };

  const weightMatch = normalized.match(/(\d+(?:[.,]\d+)?)\s*(?:גרם|גרמים|גר|ג)\b/u);
  if (weightMatch) return { unit: "gram", value: parseNumber(weightMatch[1]) };

  const volumeMlMatch = normalized.match(/(\d+(?:[.,]\d+)?)\s*(?:מ["']?ל|מל|מיליליטר)\b/u);
  if (volumeMlMatch) return { unit: "milliliter", value: parseNumber(volumeMlMatch[1]) };

  const volumeLiterMatch = normalized.match(/(\d+(?:[.,]\d+)?)\s*(?:ליטר|ל)\b/u);
  if (volumeLiterMatch) return { unit: "milliliter", value: parseNumber(volumeLiterMatch[1]) * 1000 };

  const packMatch = normalized.match(/(\d+)\s*[*xX]\s*(\d+)/u);
  if (packMatch) {
    return { unit: "unit_count", value: Number(packMatch[1]) * Number(packMatch[2]) };
  }

  return null;
}

function normalizeUnit(unit) {
  const value = String(unit ?? "").trim();
  if (value === "גרם" || value === "גרמים") return "gram";
  if (value === "מיליליטר") return "milliliter";
  if (value === "ליטר") return "milliliter";
  if (value === "יחידה" || value === "יחידות") return "unit_count";
  return "unknown";
}

function classifyQuantitySignal(first, second) {
  if (!first || !second) return "one_side_quantity_unknown";
  if (first.unit !== second.unit) return "quantity_unit_conflict";
  if (Math.abs(first.value - second.value) > 0.001) return "quantity_value_conflict";
  return "compatible_quantity";
}

function hasPackageConflict(firstName, secondName) {
  const first = extractQuantityFromName(firstName);
  const second = extractQuantityFromName(secondName);
  if (!first || !second) return false;
  return first.unit !== second.unit || Math.abs(first.value - second.value) > 0.001;
}

function hasDistinguishingVariantMissing(firstName, secondName) {
  const first = normalizeName(firstName);
  const second = normalizeName(secondName);
  if (hasOneSidedToken(first, second, "מידה")) return true;
  if (hasOneSidedPattern(String(firstName), String(secondName), /\d\+/u)) return true;
  return false;
}

function hasOneSidedToken(first, second, token) {
  const firstHasToken = first.split(" ").includes(token);
  const secondHasToken = second.split(" ").includes(token);
  return firstHasToken !== secondHasToken;
}

function hasOneSidedPattern(first, second, pattern) {
  const firstHasPattern = pattern.test(first);
  const secondHasPattern = pattern.test(second);
  return firstHasPattern !== secondHasPattern;
}

function parseNumber(value) {
  return Number(String(value).replace(",", "."));
}

function round(value) {
  return Math.round(value * 1000) / 1000;
}

function loadJson(filePath) {
  assert(existsSync(filePath), `Missing input file: ${repoRelativeOrSanitized(filePath)}`);
  return JSON.parse(readFileSync(filePath, "utf8"));
}

function requireNextArg(args, index, flag) {
  const value = args[index + 1];
  if (!value || value.startsWith("--")) {
    throw new Error(`${flag} requires a value.`);
  }
  return value;
}

function repoRelativeOrSanitized(filePath) {
  const absolutePath = path.resolve(filePath);
  const relativePath = path.relative(REPO_ROOT, absolutePath);
  if (!relativePath.startsWith("..") && !path.isAbsolute(relativePath)) {
    return relativePath;
  }
  return "local_tmp_sanitized_input";
}

function printHelp() {
  console.log(`Usage: pnpm --dir web db:report:selected-store-source-review-precheck [--inputs FILE]

Builds a conservative precheck report for pending selected-store source-review
decisions. It records no decisions and approves no imports.`);
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

try {
  main();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}
