import { spawnSync, type SpawnSyncReturns } from "node:child_process";
import { createRequire } from "node:module";

export type ReportCliEnvOverrides = Record<string, string | undefined>;

export const REPORT_CLI_CHILD_TIMEOUT_MS = 30_000;
export const REPORT_CLI_TEST_TIMEOUT_MS = 90_000;

interface RunReportCliOptions {
  args?: string[];
  envOverrides?: ReportCliEnvOverrides;
  timeoutMs?: number;
}

export function runReportCli(
  scriptPath: string,
  {
    args = [],
    envOverrides = {},
    timeoutMs = REPORT_CLI_CHILD_TIMEOUT_MS,
  }: RunReportCliOptions = {},
): SpawnSyncReturns<string> {
  const env: NodeJS.ProcessEnv = { ...process.env, ...envOverrides };

  for (const [key, value] of Object.entries(envOverrides)) {
    if (value === undefined) {
      delete env[key];
    }
  }

  return spawnSync(process.execPath, [resolveTsxCliPath(), scriptPath, ...args], {
    cwd: process.cwd(),
    encoding: "utf8",
    env,
    maxBuffer: 10 * 1024 * 1024,
    timeout: timeoutMs,
  });
}

export function createReportCliRunner(scriptPath: string) {
  return (
    args: string[] = [],
    envOverrides: ReportCliEnvOverrides = {},
  ): SpawnSyncReturns<string> =>
    runReportCli(scriptPath, {
      args,
      envOverrides,
    });
}

function resolveTsxCliPath(): string {
  return createRequire(import.meta.url).resolve("tsx/cli");
}
