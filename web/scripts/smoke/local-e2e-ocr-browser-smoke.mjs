#!/usr/bin/env node

import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WEB_ROOT = path.resolve(__dirname, "../..");
const REPO_ROOT = path.resolve(WEB_ROOT, "..");
const DEFAULT_DATABASE_URL = "postgresql:///meital_runtime_candidate_e2e_20260619_2008";
const DEFAULT_RECEIPT_PATH = path.join(
  REPO_ROOT,
  "receipts/receipt-sample-20260610-05-rami-levy-long-327.jpg",
);
const DEFAULT_PORT = 3011;
const LOCAL_HOST = "127.0.0.1";
const LOCAL_RECEIPT_REF = "local_test_receipt_uploaded";
const SERVER_READY_TIMEOUT_MS = 60_000;

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const baseUrl = `http://${LOCAL_HOST}:${options.port}`;
  const env = buildEnv(options.databaseUrl);
  const report = buildCommandReport({ baseUrl, env, options });

  if (options.printCommand) {
    printJson(sanitizeCommandReport(report));
    return;
  }

  const dbAccess = await runJsonCommand({
    args: ["web/scripts/db/local-e2e-db.mjs", "--database-url", options.databaseUrl],
    command: process.execPath,
    env,
  });

  let serverProcess = null;
  const serverOutput = createOutputCapture();
  try {
    if (!options.useExistingServer) {
      serverProcess = spawn(report.server_command[0], report.server_command.slice(1), {
        cwd: WEB_ROOT,
        env,
        stdio: ["ignore", "pipe", "pipe"],
      });
      serverProcess.stdout.on("data", (chunk) => serverOutput.push(chunk));
      serverProcess.stderr.on("data", (chunk) => serverOutput.push(chunk));
      serverProcess.once("exit", (code) => {
        serverOutput.push(`\n[local server exited with code ${code}]\n`);
      });
    }

    await waitForHealth(baseUrl, serverOutput);
    const smoke = await runJsonCommand({
      args: report.smoke_command.slice(1),
      command: report.smoke_command[0],
      env,
    });

    printJson({
      artifact: "local_e2e_ocr_browser_smoke",
      status: "passed",
      base_url: baseUrl,
      command_report: sanitizeCommandReport(report),
      local_db: dbAccess,
      smoke,
    });
  } finally {
    if (serverProcess) {
      serverProcess.kill("SIGTERM");
      await new Promise((resolve) => {
        serverProcess.once("exit", resolve);
        setTimeout(resolve, 5_000);
      });
    }
  }
}

function parseArgs(args) {
  const options = {
    databaseUrl:
      process.env.MEITAL_LOCAL_E2E_DATABASE_URL ||
      process.env.DATABASE_URL ||
      DEFAULT_DATABASE_URL,
    expectFilteredOnly: false,
    expectNoDbRead: false,
    expectProducts: null,
    expectUnmatched: null,
    expectUnmatchedReasonCounts: [],
    forceBrowser: false,
    includeScanDetails: false,
    port: DEFAULT_PORT,
    printCommand: false,
    receiptPath: DEFAULT_RECEIPT_PATH,
    useExistingServer: false,
  };

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--") continue;

    if (arg === "--database-url") {
      options.databaseUrl = requireValue(args, index, arg);
      index += 1;
      continue;
    }

    if (arg === "--expect-products") {
      options.expectProducts = parseNonNegativeInteger(requireValue(args, index, arg), arg);
      index += 1;
      continue;
    }

    if (arg === "--expect-filtered-only") {
      options.expectFilteredOnly = true;
      continue;
    }

    if (arg === "--expect-no-db-read") {
      options.expectNoDbRead = true;
      continue;
    }

    if (arg === "--expect-unmatched") {
      options.expectUnmatched = parseNonNegativeInteger(requireValue(args, index, arg), arg);
      index += 1;
      continue;
    }

    if (arg === "--expect-unmatched-reason") {
      options.expectUnmatchedReasonCounts.push(requireReasonCount(requireValue(args, index, arg), arg));
      index += 1;
      continue;
    }

    if (arg === "--browser") {
      options.forceBrowser = true;
      continue;
    }

    if (arg === "--include-scan-details") {
      options.includeScanDetails = true;
      continue;
    }

    if (arg === "--port") {
      options.port = parsePort(requireValue(args, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--print-command") {
      options.printCommand = true;
      continue;
    }

    if (arg === "--receipt") {
      options.receiptPath = path.resolve(REPO_ROOT, requireValue(args, index, arg));
      index += 1;
      continue;
    }

    if (arg === "--use-existing-server") {
      options.useExistingServer = true;
      continue;
    }

    if (arg === "--help" || arg === "-h") {
      printHelp();
      process.exit(0);
    }

    throw new Error(`Unsupported argument: ${arg}`);
  }

  if (options.expectNoDbRead && !options.expectFilteredOnly) {
    throw new Error("--expect-no-db-read requires --expect-filtered-only.");
  }

  return options;
}

function buildEnv(databaseUrl) {
  return {
    ...process.env,
    DATABASE_URL: databaseUrl,
    ENABLE_TEST_ONLY_GOOGLE_VISION_OCR: "true",
    NEXT_PUBLIC_ENABLE_MOCKS: "false",
    OCR_GOOGLE_VISION_TEST_ONLY_ENABLE_EXECUTION: "true",
    OCR_NAME_ONLY_RUNTIME_FEED_ENABLED: "true",
    RUNTIME_CANDIDATE_GUARDRAIL_ACCEPTED: "true",
    RUNTIME_CANDIDATE_MATCHING_ENABLED: "true",
  };
}

function buildCommandReport({ baseUrl, env, options }) {
  const smokeCommand = [
    "node",
    "web/scripts/smoke/live-railway-smoke.mjs",
    "--base-url",
    baseUrl,
    "--receipt",
    options.receiptPath,
    "--expect-ocr",
  ];
  if (!options.expectFilteredOnly) {
    smokeCommand.push("--expect-live-price-comparison");
  } else {
    smokeCommand.push("--expect-filtered-only");
  }
  if (options.expectNoDbRead) {
    smokeCommand.push("--expect-no-db-read");
  }
  if (options.expectProducts !== null) {
    smokeCommand.push("--expect-products", String(options.expectProducts));
  }
  if (options.expectUnmatched !== null) {
    smokeCommand.push("--expect-unmatched", String(options.expectUnmatched));
  }
  for (const reasonCount of options.expectUnmatchedReasonCounts) {
    smokeCommand.push("--expect-unmatched-reason", reasonCount);
  }
  if (options.includeScanDetails) {
    smokeCommand.push("--include-scan-details");
  }
  if (!options.expectFilteredOnly || options.forceBrowser) {
    smokeCommand.push("--browser");
  }

  return {
    artifact: "local_e2e_ocr_browser_smoke_command",
    status: "command_ready",
    base_url: baseUrl,
    database_ref: sanitizeDatabaseUrl(env.DATABASE_URL),
    expect_filtered_only: options.expectFilteredOnly,
    expect_no_db_read: options.expectNoDbRead,
    output_sanitized: true,
    recommended_env: {
      DATABASE_URL: sanitizeDatabaseUrl(env.DATABASE_URL),
      ENABLE_TEST_ONLY_GOOGLE_VISION_OCR:
        env.ENABLE_TEST_ONLY_GOOGLE_VISION_OCR,
      NEXT_PUBLIC_ENABLE_MOCKS: env.NEXT_PUBLIC_ENABLE_MOCKS,
      OCR_GOOGLE_VISION_TEST_ONLY_ENABLE_EXECUTION:
        env.OCR_GOOGLE_VISION_TEST_ONLY_ENABLE_EXECUTION,
      OCR_NAME_ONLY_RUNTIME_FEED_ENABLED: env.OCR_NAME_ONLY_RUNTIME_FEED_ENABLED,
      RUNTIME_CANDIDATE_GUARDRAIL_ACCEPTED:
        env.RUNTIME_CANDIDATE_GUARDRAIL_ACCEPTED,
      RUNTIME_CANDIDATE_MATCHING_ENABLED: env.RUNTIME_CANDIDATE_MATCHING_ENABLED,
    },
    server_command: [
      "node",
      "node_modules/next/dist/bin/next",
      "dev",
      "-H",
      LOCAL_HOST,
      "-p",
      String(options.port),
    ],
    smoke_command: smokeCommand,
  };
}

function sanitizeCommandReport(report) {
  return {
    ...report,
    server_command: [...report.server_command],
    smoke_command: sanitizeReceiptCommandArg(report.smoke_command),
    command_redactions: {
      receipt_path: LOCAL_RECEIPT_REF,
    },
  };
}

function sanitizeReceiptCommandArg(command) {
  const sanitized = [...command];
  for (let index = 0; index < sanitized.length - 1; index += 1) {
    if (sanitized[index] === "--receipt") {
      sanitized[index + 1] = LOCAL_RECEIPT_REF;
    }
  }
  return sanitized;
}

async function runJsonCommand({ args, command, env }) {
  const { stdout } = await runCommand({ args, command, env });
  return JSON.parse(stdout);
}

function runCommand({ args, command, env }) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: REPO_ROOT,
      env,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => {
      stdout += chunk.toString("utf8");
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString("utf8");
    });
    child.on("error", reject);
    child.on("exit", (code) => {
      if (code === 0) {
        resolve({ stderr, stdout });
        return;
      }
      reject(new Error(`${command} ${args.join(" ")} failed with ${code}: ${stderr}`));
    });
  });
}

async function waitForHealth(baseUrl, serverOutput) {
  const deadline = Date.now() + SERVER_READY_TIMEOUT_MS;
  let lastError = null;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`${baseUrl}/api/health`);
      if (response.ok) return;
      lastError = new Error(`health returned HTTP ${response.status}`);
    } catch (error) {
      lastError = error;
    }
    await new Promise((resolve) => setTimeout(resolve, 1_000));
  }
  throw new Error(
    `Local server did not become ready at ${baseUrl}: ${
      lastError instanceof Error ? lastError.message : String(lastError)
    }\nRecent local server output:\n${serverOutput.tail()}`,
  );
}

function createOutputCapture() {
  let output = "";
  return {
    push(chunk) {
      output += Buffer.isBuffer(chunk) ? chunk.toString("utf8") : String(chunk);
      if (output.length > 4_000) output = output.slice(-4_000);
    },
    tail() {
      return output.trim() || "(no local server output captured)";
    },
  };
}

function sanitizeDatabaseUrl(value) {
  try {
    const url = new URL(value);
    if (url.password) url.password = "***";
    return url.toString();
  } catch {
    return value.includes("@")
      ? value.replace(/:\/\/([^:@]+):[^@]+@/, "://$1:***@")
      : value;
  }
}

function parseNonNegativeInteger(value, flag) {
  const parsed = Number.parseInt(value, 10);
  if (!/^[0-9]+$/u.test(value) || !Number.isSafeInteger(parsed)) {
    throw new Error(`${flag} requires a non-negative integer.`);
  }
  return parsed;
}

function requireReasonCount(value, flag) {
  const separatorIndex = value.lastIndexOf("=");
  if (separatorIndex <= 0 || separatorIndex === value.length - 1) {
    throw new Error(`${flag} requires REASON=COUNT.`);
  }
  const countValue = value.slice(separatorIndex + 1);
  parseNonNegativeInteger(countValue, flag);
  return value;
}

function parsePort(value) {
  const parsed = parseNonNegativeInteger(value, "--port");
  if (parsed < 1 || parsed > 65535) {
    throw new Error("--port must be between 1 and 65535.");
  }
  return parsed;
}

function requireValue(args, index, flag) {
  const value = args[index + 1];
  if (!value || value.startsWith("--")) {
    throw new Error(`${flag} requires a value.`);
  }
  return value;
}

function printJson(value) {
  process.stdout.write(`${JSON.stringify(value, null, 2)}\n`);
}

function printHelp() {
  process.stdout.write(
    `Usage: pnpm smoke:local:e2e [--receipt PATH] [--port PORT] [--database-url URL] [--print-command] [--use-existing-server] [--expect-products N] [--expect-unmatched N] [--expect-unmatched-reason REASON=COUNT] [--expect-filtered-only] [--include-scan-details] [--browser]\n\nPass --include-scan-details to include sanitized matched/unmatched scan row evidence in the JSON report.\n`,
  );
}

main().catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(1);
});
