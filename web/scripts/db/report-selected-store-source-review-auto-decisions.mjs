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

const SELECTED_STORES = {
  rami_levy: "055",
  shufersal: "179",
};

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

const MATERIAL_VARIANT_TOKENS = new Set([
  "אגוזים",
  "אולטימ",
  "בושם",
  "בננה",
  "בריח",
  "ורוד",
  "חלב",
  "לבנדר",
  "לבן",
  "מבושם",
  "מריר",
  "קפה",
  "תפוחי",
]);

function main() {
  const options = parseArgs(process.argv.slice(2));
  const inputs = loadJson(options.inputsPath);
  const report = buildAutoDecisionReport(inputs, options.inputsPath);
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

function buildAutoDecisionReport(inputs, inputsPath) {
  assert(
    inputs?.artifactKind === "selected_store_source_review_decision_inputs",
    "Input must be selected_store_source_review_decision_inputs.",
  );
  const inputRows = inputs.rows ?? [];
  assert(Array.isArray(inputRows), "Input decision artifact must include rows array.");

  const itemCodes = new Set();
  for (const row of inputRows) {
    assert(row.item_code, "Every row must include item_code.");
    assert(!itemCodes.has(row.item_code), `Duplicate item_code in input: ${row.item_code}`);
    itemCodes.add(row.item_code);
  }

  const rows = inputRows.map((row) => buildAutoDecisionRow(row));
  const autoAcceptedRows = rows.filter(
    (row) => row.automated_decision === "auto_accept_same_product_candidate",
  );
  const autoRejectedRows = rows.filter(
    (row) => row.automated_decision === "auto_reject_identity_conflict",
  );
  const blockedRows = rows.filter((row) => row.automated_decision === "blocked_need_more_evidence");

  return {
    artifactKind: "selected_store_source_review_auto_decisions",
    artifactVersion: "1.0",
    status:
      autoAcceptedRows.length > 0
        ? "auto_decisions_ready_for_separate_controlled_import_plan"
        : "auto_decisions_blocked_no_import_candidates",
    generatedAt: new Date().toISOString(),
    inputRefs: {
      decisionInputsRef: repoRelativeOrSanitized(inputsPath),
      snapshotId: inputs.inputRefs?.snapshotId ?? null,
      snapshotDate: inputs.inputRefs?.snapshotDate ?? null,
    },
    summary: {
      totalCandidates: rows.length,
      autoAcceptedCandidateRows: autoAcceptedRows.length,
      autoRejectedRows: autoRejectedRows.length,
      blockedNeedMoreEvidenceRows: blockedRows.length,
      importEligibleInSeparateControlledSlice: autoAcceptedRows.length,
      canonicalWritesByThisReport: 0,
      sourceProductsWrittenByThisReport: 0,
      storePricesWrittenByThisReport: 0,
      aliasesWrittenByThisReport: 0,
    },
    rows,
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
    blockers: buildReportBlockers(autoAcceptedRows.length),
  };
}

function buildReportBlockers(autoAcceptedCount) {
  const blockers = [
    "auto_decision_report_only_no_db_writes",
    "controlled_import_slice_required_for_auto_accepted_candidates",
    "db_evaluator_required_before_truth_or_alias_promotion",
    "runtime_fuzzy_matching_remains_disabled",
  ];
  if (autoAcceptedCount === 0) blockers.push("no_auto_accepted_candidates");
  return blockers;
}

function buildAutoDecisionRow(row) {
  const sourceRows = row.source_rows ?? [];
  const structuralBlockers = validateCandidateStructure(row, sourceRows);
  const sourceEvidence = buildSourceEvidence(sourceRows);
  const identitySignals =
    sourceRows.length === 2
      ? buildIdentitySignals(sourceRows[0], sourceRows[1])
      : buildEmptyIdentitySignals();
  const decision = classifyAutomatedDecision({
    identitySignals,
    row,
    structuralBlockers,
  });

  return {
    item_code: row.item_code,
    code_shape: row.code_shape ?? "unknown_shape",
    automated_decision: decision.automated_decision,
    decision_reason: decision.decision_reason,
    decision_blockers: decision.decision_blockers,
    confidence: decision.confidence,
    identity_risks: row.identity_risks ?? [],
    identity_signals: identitySignals,
    source_evidence: sourceEvidence,
    source_rows: sourceRows,
    import_gate: {
      may_import_in_separate_controlled_slice:
        decision.automated_decision === "auto_accept_same_product_candidate",
      may_import_now: false,
      required_before_import: [
        "controlled_import_script_accepts_this_artifact",
        "dry_run_report_reviewed",
        "db_write_report_generated",
        "db_source_of_truth_evaluator_zero_false_positives",
      ],
    },
  };
}

function validateCandidateStructure(row, sourceRows) {
  const blockers = [];
  if (row.code_shape !== "global_ean13_shape") blockers.push("unsupported_code_shape");
  if (sourceRows.length !== 2) blockers.push("expected_exactly_two_source_rows");

  const seenSelectedStores = new Set();
  for (const sourceRow of sourceRows) {
    const selectedStoreCode = SELECTED_STORES[sourceRow.chain_key];
    if (!selectedStoreCode) {
      blockers.push(`unsupported_chain_${sourceRow.chain_key ?? "missing"}`);
      continue;
    }
    if (String(sourceRow.store_code) !== selectedStoreCode) {
      blockers.push(`not_selected_store_${sourceRow.chain_key}_${sourceRow.store_code ?? "missing"}`);
      continue;
    }
    seenSelectedStores.add(sourceRow.chain_key);
    if (!sourceRow.source_row_ref) blockers.push(`missing_source_row_ref_${sourceRow.chain_key}`);
    if (!Number.isFinite(Number(sourceRow.item_price)) || Number(sourceRow.item_price) <= 0) {
      blockers.push(`invalid_price_${sourceRow.chain_key}`);
    }
  }

  for (const chainKey of Object.keys(SELECTED_STORES)) {
    if (!seenSelectedStores.has(chainKey)) blockers.push(`missing_selected_store_${chainKey}`);
  }

  return [...new Set(blockers)].sort();
}

function buildSourceEvidence(sourceRows) {
  return {
    selected_store_rows_present:
      sourceRows.length === 2 &&
      sourceRows.every(
        (row) => SELECTED_STORES[row.chain_key] && String(row.store_code) === SELECTED_STORES[row.chain_key],
      ),
    source_refs: sourceRows.map((row) => row.source_row_ref ?? null),
    prices: sourceRows.map((row) => ({
      chain_key: row.chain_key ?? null,
      item_price: Number.isFinite(Number(row.item_price)) ? Number(row.item_price) : null,
      price_update_date: row.price_update_date ?? null,
      store_code: row.store_code ?? null,
    })),
  };
}

function buildIdentitySignals(first, second) {
  const firstName = String(first.item_name ?? "");
  const secondName = String(second.item_name ?? "");
  const firstTokens = tokenizeName(firstName);
  const secondTokens = tokenizeName(secondName);
  const sharedTokens = [...firstTokens].filter((token) => secondTokens.has(token)).sort();
  const tokenOverlap = computeOverlap(firstTokens, secondTokens);
  const firstQuantity = extractComparableQuantity(firstName, first);
  const secondQuantity = extractComparableQuantity(secondName, second);
  const quantitySignal = classifyQuantitySignal(firstQuantity, secondQuantity);
  const packageConflict = hasPackageConflict(firstQuantity, secondQuantity);
  const variantConflicts = findVariantConflicts(firstName, secondName, firstTokens, secondTokens);
  const strongNameEvidence = hasStrongNameEvidence(sharedTokens, tokenOverlap);

  return {
    first_normalized_name: normalizeName(firstName),
    second_normalized_name: normalizeName(secondName),
    first_tokens: [...firstTokens].sort(),
    second_tokens: [...secondTokens].sort(),
    shared_tokens: sharedTokens,
    token_overlap_ratio: round(tokenOverlap),
    first_quantity: firstQuantity,
    second_quantity: secondQuantity,
    quantity_signal: quantitySignal,
    package_conflict_detected: packageConflict,
    variant_conflicts: variantConflicts,
    strong_name_evidence: strongNameEvidence,
  };
}

function buildEmptyIdentitySignals() {
  return {
    first_normalized_name: null,
    second_normalized_name: null,
    first_tokens: [],
    second_tokens: [],
    shared_tokens: [],
    token_overlap_ratio: 0,
    first_quantity: null,
    second_quantity: null,
    quantity_signal: "missing_source_rows",
    package_conflict_detected: false,
    variant_conflicts: [],
    strong_name_evidence: false,
  };
}

function classifyAutomatedDecision({ identitySignals, row, structuralBlockers }) {
  if (structuralBlockers.length > 0) {
    return blockedDecision("candidate_structure_incomplete", structuralBlockers);
  }

  if (identitySignals.package_conflict_detected) {
    return rejectDecision("package_or_quantity_conflict", ["package_or_quantity_conflict"]);
  }

  if (identitySignals.variant_conflicts.length > 0) {
    return rejectDecision("one_sided_material_variant_conflict", identitySignals.variant_conflicts);
  }

  if (!isQuantityCompatibleForAutoAccept(identitySignals.quantity_signal)) {
    return blockedDecision("quantity_evidence_not_compatible", [identitySignals.quantity_signal]);
  }

  if (!identitySignals.strong_name_evidence) {
    return blockedDecision("name_evidence_below_auto_accept_threshold", [
      `shared_tokens_${identitySignals.shared_tokens.length}`,
      `token_overlap_${identitySignals.token_overlap_ratio}`,
    ]);
  }

  const identityRisks = row.identity_risks ?? [];
  const unsupportedRisks = identityRisks.filter(
    (risk) => !["normalized_name_disagreement", "quantity_unit_disagreement"].includes(risk),
  );
  if (unsupportedRisks.length > 0) {
    return blockedDecision("unsupported_identity_risks", unsupportedRisks);
  }

  return {
    automated_decision: "auto_accept_same_product_candidate",
    decision_reason:
      "same_global_code_two_selected_store_rows_strong_name_evidence_no_package_or_variant_conflict",
    decision_blockers: [],
    confidence: "high",
  };
}

function blockedDecision(reason, blockers) {
  return {
    automated_decision: "blocked_need_more_evidence",
    decision_reason: reason,
    decision_blockers: [...new Set(blockers)].sort(),
    confidence: "low",
  };
}

function rejectDecision(reason, blockers) {
  return {
    automated_decision: "auto_reject_identity_conflict",
    decision_reason: reason,
    decision_blockers: [...new Set(blockers)].sort(),
    confidence: "high",
  };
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

function hasStrongNameEvidence(sharedTokens, tokenOverlap) {
  return sharedTokens.length >= 3 && tokenOverlap >= 0.75;
}

function isQuantityCompatibleForAutoAccept(quantitySignal) {
  return quantitySignal === "compatible_quantity" || quantitySignal === "one_side_quantity_unknown";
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

  const packWeightMatch = normalized.match(
    /(\d+(?:[.,]\d+)?)\s*[*xX]\s*(\d+(?:[.,]\d+)?)\s*(?:גרם|גרמים|גר|ג)(?![\p{L}\p{N}])/u,
  );
  if (packWeightMatch) {
    return {
      unit: "gram",
      value: parseNumber(packWeightMatch[1]) * parseNumber(packWeightMatch[2]),
    };
  }

  const packCountMatch = normalized.match(/(\d+(?:[.,]\d+)?)\s*[*xX]\s*(\d+(?:[.,]\d+)?)/u);
  if (packCountMatch) {
    return {
      unit: "unit_count",
      value: parseNumber(packCountMatch[1]) * parseNumber(packCountMatch[2]),
    };
  }

  const countMatch = normalized.match(/(?:מארז\s*)?(\d+(?:[.,]\d+)?)\s*(?:יח|יחידות)(?![\p{L}\p{N}])/u);
  if (countMatch) return { unit: "unit_count", value: parseNumber(countMatch[1]) };

  const packWordCountMatch = normalized.match(/מארז\s*(\d+(?:[.,]\d+)?)/u);
  if (packWordCountMatch) return { unit: "unit_count", value: parseNumber(packWordCountMatch[1]) };

  const weightMatch = normalized.match(/(\d+(?:[.,]\d+)?)\s*(?:גרם|גרמים|גר|ג)(?![\p{L}\p{N}])/u);
  if (weightMatch) return { unit: "gram", value: parseNumber(weightMatch[1]) };

  const volumeMlMatch = normalized.match(/(\d+(?:[.,]\d+)?)\s*(?:מ["']?ל|מל|מיליליטר)(?![\p{L}\p{N}])/u);
  if (volumeMlMatch) return { unit: "milliliter", value: parseNumber(volumeMlMatch[1]) };

  const volumeLiterMatch = normalized.match(/(\d+(?:[.,]\d+)?)\s*(?:ליטר|ל)(?![\p{L}\p{N}])/u);
  if (volumeLiterMatch) return { unit: "milliliter", value: parseNumber(volumeLiterMatch[1]) * 1000 };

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

function hasPackageConflict(firstQuantity, secondQuantity) {
  if (!firstQuantity || !secondQuantity) return false;
  return (
    firstQuantity.unit !== secondQuantity.unit ||
    Math.abs(firstQuantity.value - secondQuantity.value) > 0.001
  );
}

function findVariantConflicts(firstName, secondName, firstTokens, secondTokens) {
  const conflicts = [];
  if (hasOneSidedToken(firstTokens, secondTokens, "מידה")) conflicts.push("one_sided_size_token");
  if (hasOneSidedPattern(String(firstName), String(secondName), /\d\+/u)) {
    conflicts.push("one_sided_plus_size_marker");
  }

  for (const token of MATERIAL_VARIANT_TOKENS) {
    if (hasOneSidedToken(firstTokens, secondTokens, token)) {
      conflicts.push(`one_sided_variant_token_${token}`);
    }
  }

  return [...new Set(conflicts)].sort();
}

function hasOneSidedToken(firstTokens, secondTokens, token) {
  return firstTokens.has(token) !== secondTokens.has(token);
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
  console.log(`Usage: pnpm --dir web db:report:selected-store-source-review-auto-decisions [--inputs FILE]

Builds a read-only automated source-decision report for selected-store
source-expansion candidates. It does not write DB rows, activate aliases,
enable fuzzy matching, or promote live proof.`);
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
