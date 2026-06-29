import { spawnSync } from "node:child_process";
import path from "node:path";
import { describe, expect, it } from "vitest";

const scriptPath = path.join(process.cwd(), "scripts/db/apply-eilat-store-comparison-exclusions.mjs");

describe("Eilat store comparison exclusions CLI", () => {
  it("lists only reviewed Carrefour, Shufersal, and Mahsanei Hashuk Eilat store targets without DB access", () => {
    const result = runScript(["--reviewed-targets-only"]);

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    const report = JSON.parse(result.stdout);
    expect(report).toMatchObject({
      artifactKind: "eilat_store_comparison_exclusion_reviewed_targets",
      reason: "tax_free_eilat",
      counts: {
        reviewedTargets: 12,
        rejectedCandidates: 3,
      },
    });
    expect(report.reviewedTargets).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          chainKey: "carrefour",
          externalStoreId: "030",
        }),
        expect.objectContaining({
          chainKey: "shufersal",
          externalStoreId: "118",
        }),
        expect.objectContaining({
          chainKey: "mahsani_hashuk",
          externalStoreId: "098",
        }),
        expect.objectContaining({
          chainKey: "mahsani_hashuk",
          externalStoreId: "274",
        }),
      ]),
    );
    expect(report.reviewedTargets).not.toEqual(
      expect.arrayContaining([
        expect.objectContaining({ chainKey: "carrefour", externalStoreId: "329" }),
        expect.objectContaining({ chainKey: "shufersal", externalStoreId: "313" }),
        expect.objectContaining({ chainKey: "mahsani_hashuk", externalStoreId: "096" }),
      ]),
    );
    expect(report.rejectedCandidates).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          chainKey: "carrefour",
          externalStoreId: "329",
          rejectionReason: "street_or_address_mentions_eilat_not_eilat_city_store",
        }),
        expect.objectContaining({
          chainKey: "shufersal",
          externalStoreId: "313",
          rejectionReason: "street_or_address_mentions_eilat_not_eilat_city_store",
        }),
        expect.objectContaining({
          chainKey: "mahsani_hashuk",
          externalStoreId: "096",
          rejectionReason: "ambiguous_online_eilat_label_blank_city_review_only",
        }),
      ]),
    );
  });

  it("requires an explicit DB target for dry-run or apply mode", () => {
    const result = runScript([], {
      DATABASE_URL: undefined,
      TEST_DATABASE_URL: undefined,
    });

    expect(result.status).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain(
      "Set TEST_DATABASE_URL or DATABASE_URL before running Eilat store comparison exclusions.",
    );
  });
});

function runScript(args: string[], env: Record<string, string | undefined> = {}) {
  return spawnSync(process.execPath, [scriptPath, ...args], {
    cwd: process.cwd(),
    encoding: "utf8",
    env: {
      ...process.env,
      ...env,
    },
  });
}
