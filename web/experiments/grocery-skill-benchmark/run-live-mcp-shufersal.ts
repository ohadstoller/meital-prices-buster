import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { gunzipSync } from "node:zlib";

import {
  buildGrocerySkillBenchmarkReport,
  type GrocerySkillLookupCandidate,
  type GrocerySkillLookupResults,
} from "./lib/grocery-skill-benchmark";

interface CliOptions {
  inputPath: string;
  outputLookupPath: string;
  outputBenchmarkPath: string | null;
  limit: number;
  fileLimit: number;
}

interface ReceiptProbeRow {
  rowId: string;
  barcode: string | null;
  productName: string;
}

interface PriceFullFile {
  url: string;
  redactedUrl: string;
}

const DEFAULT_INPUT =
  "experiments/vlm-receipt-intake/output/shufersal-online-85900705011-page1.json";
const DEFAULT_LOOKUP_OUTPUT =
  "experiments/grocery-skill-benchmark/output/live-shufersal-mcp-lookup.json";
const DEFAULT_FILE_LIMIT = 20;
const DEFAULT_ROW_LIMIT = 20;
const MCP_PACKAGE = "@skills-il/supermarket-prices-mcp@1.0.1";

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const sourceReport = (await readJson(options.inputPath)) as Record<string, unknown>;
  const rows = extractAcceptedRows(sourceReport).slice(0, options.limit);
  const mcp = new MinimalMcpClient("npx", ["-y", MCP_PACKAGE]);
  await mcp.connect();

  try {
    const filesResult = await mcp.callTool("get_chain_files", {
      chain: "shufersal",
      file_type: "pricesfull",
      limit: options.fileLimit,
    });
    const files = parseMcpPriceFullFiles(toolText(filesResult));
    const searchProductsProbeError = await probeSearchProductsTool(mcp, files, rows);
    const lookupResults = await buildLookupResultsFromFiles({
      files,
      rows,
      searchProductsProbeError,
    });

    await writeJson(options.outputLookupPath, lookupResults);
    console.log(`Wrote MCP lookup results to ${path.resolve(process.cwd(), options.outputLookupPath)}`);

    if (options.outputBenchmarkPath) {
      const benchmark = buildGrocerySkillBenchmarkReport({
        sourceReport,
        lookupResults,
        scope: "accepted",
        limit: options.limit,
      });
      await writeJson(options.outputBenchmarkPath, benchmark);
      console.log(
        `Wrote MCP benchmark report to ${path.resolve(process.cwd(), options.outputBenchmarkPath)}`,
      );
    }
  } finally {
    mcp.close();
  }
}

async function buildLookupResultsFromFiles({
  files,
  rows,
  searchProductsProbeError,
}: {
  files: PriceFullFile[];
  rows: ReceiptProbeRow[];
  searchProductsProbeError: string | null;
}): Promise<GrocerySkillLookupResults & Record<string, unknown>> {
  const wantedCodes = new Set(rows.map((row) => row.barcode).filter(Boolean));
  const wantedTokensByRow = new Map(
    rows.map((row) => [row.rowId, nameTokens(row.productName)]),
  );
  const candidatesByRow = new Map<string, GrocerySkillLookupCandidate[]>(
    rows.map((row) => [row.rowId, []]),
  );
  const fetchedFiles: Record<string, unknown>[] = [];

  for (const file of files) {
    let xml: string;
    try {
      const response = await fetch(file.url, {
        headers: { "User-Agent": "meital-price-evidence-benchmark/0.1" },
      });
      const bytes = Buffer.from(await response.arrayBuffer());
      xml = gunzipSync(bytes).toString("utf8");
      fetchedFiles.push({
        url: file.redactedUrl,
        status: response.status,
        bytes: bytes.length,
      });
    } catch (error) {
      fetchedFiles.push({
        url: file.redactedUrl,
        error: error instanceof Error ? error.message : String(error),
      });
      continue;
    }

    const chainCode = extractFirst(xml, "ChainId") ?? extractFirst(xml, "ChainID");
    const storeId = extractFirst(xml, "StoreId") ?? extractFirst(xml, "StoreID");

    for (const itemXml of extractBlocks(xml, "Item")) {
      const itemCode = extractFirst(itemXml, "ItemCode");
      const itemName = extractFirst(itemXml, "ItemName");
      if (!itemCode || !itemName) continue;

      const itemPrice = numberOrNull(extractFirst(itemXml, "ItemPrice"));
      const legalUnitPrice = numberOrNull(extractFirst(itemXml, "UnitOfMeasurePrice"));
      const manufacturer = extractFirst(itemXml, "ManufacturerName");
      const updatedAt = extractFirst(itemXml, "PriceUpdateDate");
      const baseCandidate = {
        source: "supermarket_prices_mcp_shufersal_pricefull",
        itemCode,
        itemName,
        chainCode,
        chainName: "Shufersal",
        storeId,
        storeName: null,
        price: itemPrice,
        unitPrice: legalUnitPrice,
        updatedAt,
        manufacturerName: manufacturer,
      };

      if (wantedCodes.has(itemCode)) {
        for (const row of rows.filter((row) => row.barcode === itemCode)) {
          candidatesByRow.get(row.rowId)?.push({
            ...baseCandidate,
            matchKind: "exact_barcode",
          });
        }
      }

      for (const row of rows) {
        if (row.barcode === itemCode) continue;
        const overlap = tokenOverlap(
          wantedTokensByRow.get(row.rowId) ?? [],
          nameTokens(itemName),
        );
        if (overlap >= 3) {
          const list = candidatesByRow.get(row.rowId);
          if (list && list.length < 10) {
            list.push({
              ...baseCandidate,
              matchKind: "name_fuzzy",
            });
          }
        }
      }
    }
  }

  return {
    artifact: "grocery_skill_lookup_results",
    source: "supermarket_prices_mcp_get_chain_files_plus_local_gzip_xml_parse",
    generatedAt: new Date().toISOString(),
    mcpPackage: MCP_PACKAGE,
    mcpToolsCalled: ["get_chain_files", "search_products_probe"],
    searchProductsProbeError,
    filesDiscovered: files.length,
    filesFetched: fetchedFiles,
    rows: rows.map((row) => ({
      ...row,
      candidates: dedupeCandidates(candidatesByRow.get(row.rowId) ?? []),
    })),
  };
}

async function probeSearchProductsTool(
  mcp: MinimalMcpClient,
  files: PriceFullFile[],
  rows: ReceiptProbeRow[],
): Promise<string | null> {
  const firstUrl = files[0]?.url;
  const firstQuery = rows.find((row) => row.barcode)?.barcode ?? rows[0]?.productName;
  if (!firstUrl || !firstQuery) return null;
  try {
    const result = await mcp.callTool("search_products", {
      xml_url: firstUrl,
      query: firstQuery,
      limit: 3,
    });
    return isRecord(result) && result.isError ? toolText(result) : null;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

class MinimalMcpClient {
  private child: ChildProcessWithoutNullStreams | null = null;
  private nextId = 1;
  private buffer = Buffer.alloc(0);
  private pending = new Map<
    number,
    {
      resolve: (value: unknown) => void;
      reject: (error: Error) => void;
    }
  >();

  constructor(
    private readonly command: string,
    private readonly args: string[],
  ) {}

  async connect(): Promise<void> {
    this.child = spawn(this.command, this.args, {
      stdio: ["pipe", "pipe", "pipe"],
    });
    this.child.stdout.on("data", (chunk: Buffer) => this.onData(chunk));
    this.child.stderr.on("data", (chunk: Buffer) => {
      const text = chunk.toString("utf8").trim();
      if (text) console.error(`[supermarket-prices-mcp] ${text}`);
    });
    this.child.on("exit", (code) => {
      for (const pending of this.pending.values()) {
        pending.reject(new Error(`MCP server exited with code ${code}`));
      }
      this.pending.clear();
    });

    await this.request("initialize", {
      protocolVersion: "2024-11-05",
      capabilities: {},
      clientInfo: {
        name: "meital-grocery-skill-benchmark",
        version: "0.1.0",
      },
    });
    this.notify("notifications/initialized", {});
  }

  async callTool(name: string, args: Record<string, unknown>): Promise<unknown> {
    return this.request("tools/call", {
      name,
      arguments: args,
    });
  }

  close(): void {
    this.child?.kill();
  }

  private request(method: string, params: Record<string, unknown>): Promise<unknown> {
    const id = this.nextId++;
    const message = {
      jsonrpc: "2.0",
      id,
      method,
      params,
    };
    const promise = new Promise<unknown>((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
    });
    this.writeMessage(message);
    return promise;
  }

  private notify(method: string, params: Record<string, unknown>): void {
    this.writeMessage({
      jsonrpc: "2.0",
      method,
      params,
    });
  }

  private writeMessage(message: Record<string, unknown>): void {
    if (!this.child) throw new Error("MCP client is not connected.");
    this.child.stdin.write(`${JSON.stringify(message)}\n`);
  }

  private onData(chunk: Buffer): void {
    this.buffer = Buffer.concat([this.buffer, chunk]);
    while (true) {
      const lineEnd = this.buffer.indexOf("\n");
      if (lineEnd === -1) return;
      const body = this.buffer.toString("utf8", 0, lineEnd).replace(/\r$/, "");
      this.buffer = this.buffer.subarray(lineEnd + 1);
      const message = JSON.parse(body) as {
        id?: number;
        result?: unknown;
        error?: { message?: string };
      };
      if (typeof message.id !== "number") continue;
      const pending = this.pending.get(message.id);
      if (!pending) continue;
      this.pending.delete(message.id);
      if (message.error) {
        pending.reject(new Error(message.error.message ?? "MCP request failed."));
      } else {
        pending.resolve(message.result);
      }
    }
  }
}

function parseMcpPriceFullFiles(text: string): PriceFullFile[] {
  return [...text.matchAll(/^  URL: (.+)$/gm)].map((match) => {
    const url = match[1].replaceAll("&amp;", "&");
    return {
      url,
      redactedUrl: stripSignedUrl(url),
    };
  });
}

function extractAcceptedRows(sourceReport: Record<string, unknown>): ReceiptProbeRow[] {
  const rows = getNestedArray(sourceReport, ["rows", "accepted"]) ?? [];
  return rows.map((row, index) => {
    const record = isRecord(row) ? row : {};
    const rowIndex = numberOrNull(record.rowIndex) ?? index + 1;
    return {
      rowId:
        nullableString(record.id) ??
        `receipt_row_${String(rowIndex).padStart(3, "0")}`,
      barcode:
        nullableString(record.barcode) ??
        nullableString(record.code) ??
        nullableString(record.itemCode),
      productName:
        nullableString(record.name) ??
        nullableString(record.productName) ??
        nullableString(record.rawName) ??
        "",
    };
  });
}

async function readJson(inputPath: string): Promise<unknown> {
  return JSON.parse(await readFile(path.resolve(process.cwd(), inputPath), "utf8"));
}

async function writeJson(outputPath: string, value: unknown): Promise<void> {
  const absolutePath = path.resolve(process.cwd(), outputPath);
  await mkdir(path.dirname(absolutePath), { recursive: true });
  await writeFile(absolutePath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

function toolText(value: unknown): string {
  if (!isRecord(value) || !Array.isArray(value.content)) return "";
  return value.content
    .map((entry) =>
      isRecord(entry) && entry.type === "text" && typeof entry.text === "string"
        ? entry.text
        : "",
    )
    .filter(Boolean)
    .join("\n");
}

function extractBlocks(xml: string, tag: string): string[] {
  const blocks: string[] = [];
  const regex = new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`, "gi");
  let match: RegExpExecArray | null;
  while ((match = regex.exec(xml))) blocks.push(match[1]);
  return blocks;
}

function extractFirst(xml: string, tag: string): string | null {
  const regex = new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`, "i");
  const match = regex.exec(xml);
  return match ? decodeXml(match[1].trim()) : null;
}

function decodeXml(value: string): string {
  return value
    .replaceAll("&amp;", "&")
    .replaceAll("&quot;", '"')
    .replaceAll("&apos;", "'")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">");
}

function dedupeCandidates(
  candidates: GrocerySkillLookupCandidate[],
): GrocerySkillLookupCandidate[] {
  const seen = new Set<string>();
  const result: GrocerySkillLookupCandidate[] = [];
  for (const candidate of candidates) {
    const key = [
      candidate.itemCode,
      candidate.itemName,
      candidate.storeId,
      candidate.price,
      candidate.unitPrice,
    ].join("|");
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(candidate);
  }
  return result
    .sort((left, right) => {
      if (left.matchKind !== right.matchKind) {
        return left.matchKind === "exact_barcode" ? -1 : 1;
      }
      return (
        (numberOrNull(left.price) ?? Number.POSITIVE_INFINITY) -
        (numberOrNull(right.price) ?? Number.POSITIVE_INFINITY)
      );
    })
    .slice(0, 20);
}

function nameTokens(value: string): string[] {
  return normalizeName(value)
    .replace(/[+"'׳״*.,]/g, " ")
    .split(/\s+/)
    .filter((token) => token.length > 1 && !/^\d+(?:[.,]\d+)?$/u.test(token));
}

function tokenOverlap(left: string[], right: string[]): number {
  const rightSet = new Set(right);
  return [...new Set(left)].filter((token) => rightSet.has(token)).length;
}

function normalizeName(value: string): string {
  return value.trim().replace(/\s+/g, " ").toLocaleLowerCase("he");
}

function getNestedArray(
  value: Record<string, unknown>,
  pathParts: string[],
): unknown[] | null {
  let current: unknown = value;
  for (const part of pathParts) {
    if (!isRecord(current)) return null;
    current = current[part];
  }
  return Array.isArray(current) ? current : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function nullableString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function numberOrNull(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value !== "string" || !value.trim()) return null;
  const parsed = Number(value.replace(",", "."));
  return Number.isFinite(parsed) ? parsed : null;
}

function stripSignedUrl(url: string): string {
  return url.replace(/([?&](sig|se|sv|sr|sp)=)[^&]+/gi, "$1<redacted>");
}

function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    inputPath: DEFAULT_INPUT,
    outputLookupPath: DEFAULT_LOOKUP_OUTPUT,
    outputBenchmarkPath: null,
    limit: DEFAULT_ROW_LIMIT,
    fileLimit: DEFAULT_FILE_LIMIT,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--input") {
      options.inputPath = requireNext(argv, ++index, arg);
      continue;
    }
    if (arg === "--out-lookup") {
      options.outputLookupPath = requireNext(argv, ++index, arg);
      continue;
    }
    if (arg === "--out-benchmark") {
      options.outputBenchmarkPath = requireNext(argv, ++index, arg);
      continue;
    }
    if (arg === "--limit") {
      options.limit = parsePositiveInteger(requireNext(argv, ++index, arg), arg);
      continue;
    }
    if (arg === "--file-limit") {
      options.fileLimit = parsePositiveInteger(requireNext(argv, ++index, arg), arg);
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

function parsePositiveInteger(value: string, flag: string): number {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`${flag} requires a positive integer.`);
  }
  return parsed;
}

function printHelp() {
  console.log(`Usage: pnpm --dir web exec tsx experiments/grocery-skill-benchmark/run-live-mcp-shufersal.ts [options]

Calls @skills-il/supermarket-prices-mcp to discover current Shufersal PriceFull
files, then locally fetches/decompresses/parses those signed gzip XML files into
the saved lookup JSON consumed by run.ts.

Options:
  --input PATH            Receipt experiment JSON. Default: ${DEFAULT_INPUT}
  --out-lookup PATH       Saved lookup JSON output. Default: ${DEFAULT_LOOKUP_OUTPUT}
  --out-benchmark PATH    Optional benchmark report output.
  --limit N               Max receipt rows to probe. Default: ${DEFAULT_ROW_LIMIT}
  --file-limit N          Max Shufersal PriceFull files to fetch. Default: ${DEFAULT_FILE_LIMIT}
  --help                  Show this help.`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
