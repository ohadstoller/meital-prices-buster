import { spawnSync } from "node:child_process";

import { describe, expect, it } from "vitest";

const webRoot = process.cwd();

const entrypoints = [
  {
    expectedHelp: "Build a target-bound semantic pointer v2 promotion packet",
    packageScript: "insights:build:pointer-v2-packet",
  },
  {
    expectedHelp: "Semantic pointer v2 promotion migration",
    packageScript: "insights:promote:pointer-v2",
  },
  {
    expectedHelp: "Local semantic-pointer quarantine containment",
    packageScript: "insights:quarantine:pointers",
  },
  {
    expectedHelp: "Insight pointer proof generator",
    packageScript: "insights:proof:pointers",
  },
  {
    expectedHelp: "Generated pointer insight importer",
    packageScript: "insights:import:pointers",
  },
  {
    expectedHelp: "Usage:",
    packageScript: "insights:smoke:pointer-v2",
  },
] as const;

describe("semantic pointer CLI entrypoints", () => {
  it.each(entrypoints)(
    "executes $packageScript through its package-script path",
    ({ expectedHelp, packageScript }) => {
      const result = spawnSync(
        "pnpm",
        ["run", packageScript, "--help"],
        {
          cwd: webRoot,
          encoding: "utf8",
          env: process.env,
          timeout: 10_000,
        },
      );

      expect(result.error).toBeUndefined();
      expect(result.status, result.stderr).toBe(0);
      expect(result.stdout).toContain(expectedHelp);
    },
    15_000,
  );
});
