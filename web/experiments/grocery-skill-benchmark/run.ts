import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import {
  buildGrocerySkillBenchmarkReport,
  buildGrocerySkillQueryBatch,
  type GrocerySkillBenchmarkScope,
  type GrocerySkillLookupResults,
} from "./lib/grocery-skill-benchmark";

interface CliOptions {
  inputPath: string;
  lookupResultsPath: string | null;
  outputPath: string | null;
  scope: GrocerySkillBenchmarkScope;
  limit: number;
}

const DEFAULT_INPUT =
  "experiments/vlm-receipt-intake/output/shufersal-online-85900705011-page1.json";
const DEFAULT_SCOPE: GrocerySkillBenchmarkScope = "accepted";
const DEFAULT_LIMIT = 50;

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const sourceReport = (await readJson(options.inputPath)) as Record<string, unknown>;
  const report = options.lookupResultsPath
    ? buildGrocerySkillBenchmarkReport({
        sourceReport,
        lookupResults: (await readJson(
          options.lookupResultsPath,
        )) as GrocerySkillLookupResults,
        scope: options.scope,
        limit: options.limit,
      })
    : buildGrocerySkillQueryBatch(sourceReport, {
        scope: options.scope,
        limit: options.limit,
      });
  const output = `${JSON.stringify(report, null, 2)}\n`;

  if (options.outputPath) {
    const outputPath = path.resolve(process.cwd(), options.outputPath);
    await mkdir(path.dirname(outputPath), { recursive: true });
    await writeFile(outputPath, output, "utf8");
    console.log(`Wrote grocery skill benchmark artifact to ${outputPath}`);
    return;
  }

  console.log(output);
}

async function readJson(inputPath: string): Promise<unknown> {
  return JSON.parse(await readFile(path.resolve(process.cwd(), inputPath), "utf8"));
}

function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    inputPath: DEFAULT_INPUT,
    lookupResultsPath: null,
    outputPath: null,
    scope: DEFAULT_SCOPE,
    limit: DEFAULT_LIMIT,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--input") {
      options.inputPath = requireNext(argv, ++index, arg);
      continue;
    }
    if (arg === "--lookup-results") {
      options.lookupResultsPath = requireNext(argv, ++index, arg);
      continue;
    }
    if (arg === "--out") {
      options.outputPath = requireNext(argv, ++index, arg);
      continue;
    }
    if (arg === "--scope") {
      options.scope = parseScope(requireNext(argv, ++index, arg));
      continue;
    }
    if (arg === "--limit") {
      options.limit = parsePositiveInteger(requireNext(argv, ++index, arg), arg);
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

function requireNext(argv: string[], index: number, flag: string): string {
  const value = argv[index];
  if (!value || value.startsWith("--")) {
    throw new Error(`${flag} requires a value.`);
  }
  return value;
}

function parseScope(value: string): GrocerySkillBenchmarkScope {
  if (
    value === "accepted" ||
    value === "no_safe_match" ||
    value === "unmatched_products"
  ) {
    return value;
  }
  throw new Error("--scope must be accepted, no_safe_match, or unmatched_products.");
}

function parsePositiveInteger(value: string, flag: string): number {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`${flag} requires a positive integer.`);
  }
  return parsed;
}

function printHelp() {
  console.log(`Usage: pnpm --dir web exec tsx experiments/grocery-skill-benchmark/run.ts [options]

Read-only benchmark for saved receipt rows plus Israeli grocery skill/MCP lookup
results. Without --lookup-results it emits a query batch you can feed to the
skill or MCP. With --lookup-results it scores the saved candidates against the
current receipt baseline.

Options:
  --input PATH              Receipt experiment JSON. Default: ${DEFAULT_INPUT}
  --lookup-results PATH     Saved skill/MCP lookup JSON. If omitted, emits query batch.
  --out PATH                Write JSON artifact to PATH instead of stdout.
  --scope VALUE             accepted | no_safe_match | unmatched_products. Default: accepted
  --limit N                 Max receipt rows to include. Default: ${DEFAULT_LIMIT}
  --help                    Show this help.

Lookup result shape:
  {
    "artifact": "grocery_skill_lookup_results",
    "rows": [
      {
        "rowId": "receipt_row_001",
        "barcode": "729...",
        "productName": "...",
        "candidates": [
          {
            "itemCode": "729...",
            "itemName": "...",
            "matchKind": "exact_barcode",
            "chainName": "Shufersal",
            "storeId": "413",
            "unitPrice": 12.9
          }
        ]
      }
    ]
  }`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
