import { execFileSync } from "node:child_process";
import path from "node:path";
import { describe, expect, it } from "vitest";

const REPO_ROOT = path.join(process.cwd(), "..");
const SCRIPT_PATH = path.join(
  REPO_ROOT,
  "web/scripts/smoke/local-e2e-ocr-browser-smoke.mjs",
);

describe("local E2E OCR/browser smoke wrapper", () => {
  it("prints a sanitized local server and smoke command without connecting", () => {
    const output = execFileSync(
      process.execPath,
      [
        SCRIPT_PATH,
        "--print-command",
        "--port",
        "4011",
        "--database-url",
        "postgresql://local_user:secret_password@localhost:5432/meital_local",
        "--receipt",
        "../receipts/receipt-sample-20260610-05-rami-levy-long-327.jpg",
        "--expect-products",
        "3",
        "--expect-unmatched",
        "4",
      ],
      {
        cwd: REPO_ROOT,
        encoding: "utf8",
      },
    );
    const report = JSON.parse(output);

    expect(report).toMatchObject({
      artifact: "local_e2e_ocr_browser_smoke_command",
      status: "command_ready",
      base_url: "http://127.0.0.1:4011",
      database_ref: "postgresql://local_user:***@localhost:5432/meital_local",
      expect_no_db_read: false,
      output_sanitized: true,
      recommended_env: {
        ENABLE_TEST_ONLY_GOOGLE_VISION_OCR: "true",
        NEXT_PUBLIC_ENABLE_MOCKS: "false",
        OCR_GOOGLE_VISION_TEST_ONLY_ENABLE_EXECUTION: "true",
        RUNTIME_CANDIDATE_GUARDRAIL_ACCEPTED: "true",
        RUNTIME_CANDIDATE_MATCHING_ENABLED: "true",
        OCR_NAME_ONLY_RUNTIME_FEED_ENABLED: "true",
      },
      server_command: [
        "node",
        "node_modules/next/dist/bin/next",
        "dev",
        "-H",
        "127.0.0.1",
        "-p",
        "4011",
      ],
      smoke_command: [
        "node",
        "web/scripts/smoke/live-railway-smoke.mjs",
        "--base-url",
        "http://127.0.0.1:4011",
        "--receipt",
        "local_test_receipt_uploaded",
        "--expect-ocr",
        "--expect-live-price-comparison",
        "--expect-products",
        "3",
        "--expect-unmatched",
        "4",
        "--browser",
      ],
    });
    expect(report.recommended_env.DATABASE_URL).toBe(report.database_ref);
    expect(output).not.toContain("secret_password");
    expect(output).not.toContain(REPO_ROOT);
    expect(output).not.toContain("/Users/");
    expect(output).not.toContain("receipt-sample-20260610-05-rami-levy-long-327.jpg");
  });

  it("prints a filtered-only API smoke command for safe non-customer-facing matches", () => {
    const output = execFileSync(
      process.execPath,
      [
        SCRIPT_PATH,
        "--print-command",
        "--port",
        "4012",
        "--receipt",
        "receipts/receipt-online-grocery-20260614-03-shufersal-85900812314-page1-redacted.jpg",
        "--expect-products",
        "0",
        "--expect-unmatched",
        "2",
        "--expect-unmatched-reason",
        "matched_runtime_candidate_not_cheaper=1",
        "--expect-filtered-only",
      ],
      {
        cwd: REPO_ROOT,
        encoding: "utf8",
      },
    );
    const report = JSON.parse(output);

    expect(report.expect_filtered_only).toBe(true);
    expect(report.smoke_command).toEqual([
      "node",
      "web/scripts/smoke/live-railway-smoke.mjs",
      "--base-url",
      "http://127.0.0.1:4012",
      "--receipt",
      "local_test_receipt_uploaded",
      "--expect-ocr",
      "--expect-filtered-only",
      "--expect-products",
      "0",
      "--expect-unmatched",
      "2",
      "--expect-unmatched-reason",
      "matched_runtime_candidate_not_cheaper=1",
    ]);
    expect(report.smoke_command).not.toContain("--expect-live-price-comparison");
    expect(report.smoke_command).toContain("--expect-filtered-only");
    expect(report.smoke_command).not.toContain("--browser");
    expect(output).not.toContain("receipt-online-grocery-20260614-03-shufersal-85900812314-page1-redacted.jpg");
  });

  it("can pass through explicit OCR-only no-match expectations", () => {
    const output = execFileSync(
      process.execPath,
      [
        SCRIPT_PATH,
        "--print-command",
        "--port",
        "4015",
        "--receipt",
        "receipts/receipt-online-grocery-20260614-15-osher-ad-20240112-page1-redacted.jpg",
        "--expect-products",
        "0",
        "--expect-unmatched",
        "7",
        "--expect-unmatched-reason",
        "no_seed_source_match=7",
        "--expect-filtered-only",
        "--expect-no-db-read",
      ],
      {
        cwd: REPO_ROOT,
        encoding: "utf8",
      },
    );
    const report = JSON.parse(output);

    expect(report.expect_filtered_only).toBe(true);
    expect(report.expect_no_db_read).toBe(true);
    expect(report.smoke_command).toContain("--expect-no-db-read");
    expect(report.smoke_command).not.toContain("--expect-live-price-comparison");
    expect(output).not.toContain("receipt-online-grocery-20260614-15-osher-ad-20240112-page1-redacted.jpg");
  });

  it("can opt filtered-only smokes into the browser zero-cheaper UI proof", () => {
    const output = execFileSync(
      process.execPath,
      [
        SCRIPT_PATH,
        "--print-command",
        "--port",
        "4013",
        "--receipt",
        "receipts/receipt-online-grocery-20260614-03-shufersal-85900812314-page1-redacted.jpg",
        "--expect-products",
        "0",
        "--expect-unmatched",
        "2",
        "--expect-unmatched-reason",
        "matched_runtime_candidate_not_cheaper=1",
        "--expect-filtered-only",
        "--browser",
      ],
      {
        cwd: REPO_ROOT,
        encoding: "utf8",
      },
    );
    const report = JSON.parse(output);

    expect(report.smoke_command).not.toContain("--expect-live-price-comparison");
    expect(report.smoke_command).toContain("--expect-filtered-only");
    expect(report.smoke_command).toContain("--browser");
  });

  it("can pass through sanitized scan detail evidence mode", () => {
    const output = execFileSync(
      process.execPath,
      [
        SCRIPT_PATH,
        "--print-command",
        "--port",
        "4014",
        "--receipt",
        "receipts/receipt-sample-20260610-05-rami-levy-long-327.jpg",
        "--expect-products",
        "3",
        "--expect-unmatched",
        "4",
        "--include-scan-details",
      ],
      {
        cwd: REPO_ROOT,
        encoding: "utf8",
      },
    );
    const report = JSON.parse(output);

    expect(report.smoke_command).toContain("--include-scan-details");
    expect(report.smoke_command).toContain("local_test_receipt_uploaded");
    expect(output).not.toContain("receipt-sample-20260610-05-rami-levy-long-327.jpg");
  });
});
