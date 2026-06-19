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

function main() {
  const options = parseArgs(process.argv.slice(2));
  const inputs = loadJson(options.inputsPath);
  const markdown = buildWorksheet(inputs, options.inputsPath);
  console.log(markdown);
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

function buildWorksheet(inputs, inputsPath) {
  assert(
    inputs?.artifactKind === "selected_store_source_review_decision_inputs",
    "Input must be selected_store_source_review_decision_inputs.",
  );
  const rows = inputs.rows ?? [];
  assert(Array.isArray(rows), "Input decision artifact must include rows array.");

  const lines = [
    "# Selected-Store Source-Review Human Worksheet",
    "",
    "Date: 2026-06-19",
    "",
    `Input artifact: [${repoRelativeOrSanitized(inputsPath)}](./${path.basename(inputsPath)})`,
    "",
    "## How To Review",
    "",
    "For each candidate, pick one option:",
    "",
    "- A: approve same product after metadata normalization",
    "- B: reject as different product/package",
    "- C: keep pending / need external evidence",
    "",
    "This worksheet is for human review only. It records no decisions, approves no imports, writes no DB rows, activates no aliases, enables no fuzzy matching, and promotes no live proof.",
    "",
    "## Summary",
    "",
    `- total candidates: \`${rows.length}\``,
    `- pending rows: \`${inputs.summary?.pendingDecisionRows ?? rows.length}\``,
    "- decisions recorded here: `0`",
    "- import-eligible rows now: `0`",
    "",
    "## Candidates",
    "",
  ];

  rows.forEach((row, index) => {
    lines.push(`### ${index + 1}. ${row.item_code}`);
    lines.push("");
    lines.push(`- code shape: \`${row.code_shape ?? "unknown"}\``);
    lines.push(`- decision state: \`${row.decision_state ?? "pending"}\``);
    lines.push(`- identity risks: ${formatList(row.identity_risks ?? [])}`);
    lines.push("");
    lines.push("Source rows:");
    lines.push("");
    for (const sourceRow of row.source_rows ?? []) {
      lines.push(
        `- ${sourceRow.chain_key ?? "unknown"} store \`${sourceRow.store_code ?? "unknown"}\`: ${sourceRow.item_name ?? "<missing name>"} | price \`${sourceRow.item_price ?? "unknown"}\` | quantity \`${sourceRow.quantity_value ?? "unknown"} ${sourceRow.quantity_unit ?? ""}\` | ref \`${sourceRow.source_row_ref ?? "missing"}\``,
      );
    }
    lines.push("");
    lines.push("Choose:");
    lines.push("");
    lines.push("- [ ] A - approve same product after metadata normalization");
    lines.push("- [ ] B - reject as different product/package");
    lines.push("- [ ] C - keep pending / need external evidence");
    lines.push("");
    lines.push("Notes:");
    lines.push("");
    lines.push("- ");
    lines.push("");
  });

  return lines.join("\n");
}

function formatList(values) {
  if (!values.length) return "`none`";
  return values.map((value) => `\`${value}\``).join(", ");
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
  console.log(`Usage: pnpm --dir web db:report:selected-store-source-review-human-worksheet [--inputs FILE]

Builds a human-readable worksheet for pending selected-store source-review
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
