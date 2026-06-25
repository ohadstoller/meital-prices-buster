import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const scriptPath = path.join(process.cwd(), "scripts/db/backfill-shufersal-store-metadata.mjs");
const tempRoots: string[] = [];

afterEach(() => {
  for (const tempRoot of tempRoots.splice(0)) {
    rmSync(tempRoot, { force: true, recursive: true });
  }
});

describe("Shufersal store metadata backfill CLI", () => {
  it("parses branch labels into store metadata without writing", () => {
    const tempRoot = createTempRoot();
    const listingPath = path.join(tempRoot, "listing.html");
    writeFileSync(listingPath, buildListingHtml(), "utf8");

    const result = runScript(["--listing-html", listingPath, "--report-detail", "full"]);

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    const report = JSON.parse(result.stdout);
    expect(report).toMatchObject({
      artifactKind: "shufersal_store_metadata_backfill_report",
      mode: "dry-run",
      status: "dry_run_valid",
      counts: {
        detectedPortalPages: 22,
        parsedPortalStores: 2,
      },
      capabilityFlags: {
        storeMetadataWritten: false,
      },
    });
    expect(report.portalStores).toEqual([
      expect.objectContaining({
        externalStoreId: "133",
        portalBranchLabel: 'יש חסד ביתר עילית- הר"ן',
        name: 'שופרסל יש חסד הר"ן',
        city: "ביתר עילית",
        address: 'הר"ן',
      }),
      expect.objectContaining({
        externalStoreId: "176",
        portalBranchLabel: "שערי רווחה ירושלים",
        name: "שופרסל שערי רווחה",
        city: "ירושלים",
        address: null,
      }),
    ]);
  });

  it("requires a database target before write mode", () => {
    const tempRoot = createTempRoot();
    const listingPath = path.join(tempRoot, "listing.html");
    writeFileSync(listingPath, buildListingHtml(), "utf8");

    const result = runScript(["--listing-html", listingPath, "--write"], {
      DATABASE_URL: undefined,
      TEST_DATABASE_URL: undefined,
    });

    expect(result.status).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain(
      "Set TEST_DATABASE_URL or DATABASE_URL before running Shufersal store metadata write/verify mode.",
    );
  });
});

function createTempRoot() {
  const tempRoot = mkdtempSync(path.join(tmpdir(), "meital-shufersal-store-metadata-"));
  tempRoots.push(tempRoot);
  return tempRoot;
}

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

function buildListingHtml() {
  return `
    <table class="webgrid">
      <tfoot>
        <tr>
          <td colspan="8">
            <a href="/FileObject/UpdateCategory?catID=2&amp;page=1">&lt;&lt;</a>
            <a href="/FileObject/UpdateCategory?catID=2&amp;page=22">&gt;&gt;</a>
          </td>
        </tr>
      </tfoot>
      <tbody>
        <tr>
          <td><a href="https://pricesprodpublic.blob.core.windows.net/pricefull/PriceFull7290027600007-003-176-20260624-030000.gz">לחץ להורדה</a></td>
          <td>6/24/2026 3:00:00 AM</td>
          <td>489.38 KB</td>
          <td>GZ</td>
          <td>pricefull</td>
          <td>176 - שערי רווחה ירושלים</td>
          <td>PriceFull7290027600007-003-176-20260624-030000</td>
          <td>1</td>
        </tr>
        <tr>
          <td><a href="https://pricesprodpublic.blob.core.windows.net/pricefull/PriceFull7290027600007-006-133-20260624-030000.gz">לחץ להורדה</a></td>
          <td>6/24/2026 3:00:00 AM</td>
          <td>315.87 KB</td>
          <td>GZ</td>
          <td>pricefull</td>
          <td>133 - יש חסד ביתר עילית-  הר&quot;ן</td>
          <td>PriceFull7290027600007-006-133-20260624-030000</td>
          <td>2</td>
        </tr>
      </tbody>
    </table>
  `;
}
