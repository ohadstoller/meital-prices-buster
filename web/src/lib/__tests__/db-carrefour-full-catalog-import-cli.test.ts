import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import {
  createReportCliRunner,
  REPORT_CLI_TEST_TIMEOUT_MS,
} from "../../../test-utils/report-cli";

const scriptRelativePath = "scripts/db/import-carrefour-full-catalog.ts";
const scriptPath = path.join(process.cwd(), scriptRelativePath);
const runCli = createReportCliRunner(scriptRelativePath);

describe(
  "Carrefour full catalog import CLI",
  { timeout: REPORT_CLI_TEST_TIMEOUT_MS },
  () => {
    it("rejects explicit write targets outside the local Carrefour DB allowlist", () => {
      const disallowedLocal = runCli(
        [
          "--write",
          "--database-url",
          "postgresql:///meital_production",
          "--site-url",
          "http://127.0.0.1:1",
        ],
        {
          DATABASE_URL: undefined,
          TEST_DATABASE_URL: undefined,
        },
      );

      expect(disallowedLocal.status).toBe(1);
      expect(disallowedLocal.stdout).toBe("");
      expect(disallowedLocal.stderr).toContain(
        'Refusing Carrefour write to database "meital_production"',
      );
      expect(disallowedLocal.stderr).not.toContain("fetch failed");
    });

    it("rejects explicit non-local write hosts even when the DB name is allowlisted", () => {
      const remote = runCli(
        [
          "--write",
          "--database-url",
          "postgres://prod.example.com/meital_carrefour_catalog_local_20260625",
          "--site-url",
          "http://127.0.0.1:1",
        ],
        {
          DATABASE_URL: undefined,
          TEST_DATABASE_URL: undefined,
        },
      );

      expect(remote.status).toBe(1);
      expect(remote.stdout).toBe("");
      expect(remote.stderr).toContain(
        'Refusing Carrefour write to non-local Postgres host "prod.example.com"',
      );
      expect(remote.stderr).not.toContain("fetch failed");
    });

    it("rejects connection-string query parameters that can override the Postgres target", () => {
      const remoteOverride = runCli(
        [
          "--write",
          "--database-url",
          "postgresql:///meital_carrefour_catalog_local_20260625?host=prod.example.com",
          "--site-url",
          "http://127.0.0.1:1",
        ],
        {
          DATABASE_URL: undefined,
          TEST_DATABASE_URL: undefined,
        },
      );

      expect(remoteOverride.status).toBe(1);
      expect(remoteOverride.stdout).toBe("");
      expect(remoteOverride.stderr).toContain(
        'Refusing Carrefour write database URL target override parameter "host"',
      );
      expect(remoteOverride.stderr).not.toContain("fetch failed");
    });

    it("rejects partial catalog write flags before network or DB work", () => {
      const partialWrite = runCli(
        [
          "--write",
          "--max-price-files",
          "1",
          "--database-url",
          "postgresql:///meital_carrefour_catalog_local_20260625",
          "--site-url",
          "http://127.0.0.1:1",
        ],
        {
          DATABASE_URL: undefined,
          TEST_DATABASE_URL: undefined,
        },
      );

      expect(partialWrite.status).toBe(1);
      expect(partialWrite.stdout).toBe("");
      expect(partialWrite.stderr).toContain(
        "Refusing Carrefour write with --max-price-files or --max-promo-files",
      );
      expect(partialWrite.stderr).not.toContain("fetch failed");
    });

    it("ignores ambient DATABASE_URL when write mode has no explicit database URL", () => {
      const result = runCli(
        ["--write", "--site-url", "http://127.0.0.1:1"],
        {
          DATABASE_URL: "postgres://prod.example.com/prod",
          TEST_DATABASE_URL: undefined,
        },
      );

      expect(result.status).toBe(1);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain("fetch failed");
      expect(result.stderr).not.toContain("Refusing Carrefour write");
      expect(result.stderr).not.toContain("prod.example.com");
    });

    it("replaces prior Carrefour operational prices before writing current rows", () => {
      const scriptSource = readFileSync(scriptPath, "utf8");
      const replaceCall = scriptSource.indexOf(
        "const replacedOperationalPrices = await cleanupCarrefourOperationalPrices",
      );
      const storePriceWriteCall = scriptSource.indexOf(
        "const storePriceCount = await upsertStorePrices",
      );

      expect(replaceCall).toBeGreaterThan(-1);
      expect(storePriceWriteCall).toBeGreaterThan(-1);
      expect(replaceCall).toBeLessThan(storePriceWriteCall);
      expect(scriptSource).toContain("DELETE FROM effective_store_prices");
      expect(scriptSource).toContain("DELETE FROM store_prices");
      expect(scriptSource).toContain("source_products.raw->>'import_policy' = $2");
      expect(scriptSource).toContain("replacedOperationalPrices");
    });
  },
);
