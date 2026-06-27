import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { REPORT_CLI_TEST_TIMEOUT_MS } from "../../../test-utils/report-cli";

describe(
  "chain short-code candidate materializer CLI",
  { timeout: REPORT_CLI_TEST_TIMEOUT_MS },
  () => {
    it("requires an explicit database target", () => {
      const env = { ...process.env };
      delete env.DATABASE_URL;
      delete env.TEST_DATABASE_URL;

      const result = spawnSync(
        process.execPath,
        ["node_modules/tsx/dist/cli.mjs", "scripts/db/materialize-chain-short-code-candidates.ts", "--dry-run"],
        {
          cwd: process.cwd(),
          encoding: "utf8",
          env,
        },
      );

      expect(result.status).toBe(1);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain(
        "Set DATABASE_URL or pass --database-url before materializing chain short-code candidates.",
      );
    });
  },
);
