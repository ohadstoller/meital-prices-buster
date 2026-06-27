import { execFileSync } from "node:child_process";
import path from "node:path";
import { describe, expect, it } from "vitest";

const WEB_ROOT = process.cwd();
const CLI_PATH = path.join(WEB_ROOT, "scripts/db/local-e2e-db.mjs");

describe("local E2E DB access CLI", () => {
  it("prints sanitized local E2E environment without connecting to Postgres", () => {
    const output = execFileSync(
      process.execPath,
      [
        CLI_PATH,
        "--print-env",
        "--database-url",
        "postgresql://local_user:secret_password@localhost:5432/meital_local",
      ],
      {
        cwd: WEB_ROOT,
        encoding: "utf8",
      },
    );
    const report = JSON.parse(output);

    expect(report).toMatchObject({
      artifact: "local_e2e_db_access_path",
      status: "env_only",
      output_sanitized: true,
      recommended_env: {
        ENABLE_TEST_ONLY_GOOGLE_VISION_OCR: "true",
        NEXT_PUBLIC_ENABLE_MOCKS: "false",
        OCR_GOOGLE_VISION_TEST_ONLY_ENABLE_EXECUTION: "true",
        RUNTIME_CANDIDATE_GUARDRAIL_ACCEPTED: "true",
        RUNTIME_CANDIDATE_MATCHING_ENABLED: "true",
        OCR_NAME_ONLY_RUNTIME_FEED_ENABLED: "true",
      },
      counts: null,
      blockers: [],
    });
    expect(report.database_ref).toBe(
      "postgresql://local_user:***@localhost:5432/meital_local",
    );
    expect(report.recommended_env.DATABASE_URL).toBe(report.database_ref);
    expect(output).not.toContain("secret_password");
  });
});
