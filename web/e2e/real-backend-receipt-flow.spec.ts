import {
  existsSync,
  lstatSync,
  realpathSync,
  statSync,
} from "node:fs";
import path from "node:path";
import { expect, test } from "playwright/test";
import type { ScanResponse } from "../src/types/api";

const IMAGE_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".heic", ".heif"]);

function isInsideDirectory(filePath: string, directory: string): boolean {
  const relative = path.relative(directory, filePath);
  return relative !== "" && !relative.startsWith("..") && !path.isAbsolute(relative);
}

function isAllowedReceiptFile(filePath: string, receiptDir: string): boolean {
  if (!existsSync(receiptDir)) return false;
  if (!existsSync(filePath)) return false;
  if (lstatSync(filePath).isSymbolicLink()) return false;
  const realReceiptDir = realpathSync(receiptDir);
  const realFilePath = realpathSync(filePath);
  return (
    isInsideDirectory(realFilePath, realReceiptDir) &&
    IMAGE_EXTENSIONS.has(path.extname(realFilePath).toLowerCase()) &&
    statSync(realFilePath).isFile()
  );
}

function resolveReceiptInput(): string | null {
  const repoRoot = path.resolve(process.cwd(), "..");
  const receiptDir = path.join(repoRoot, "receipts");

  const envPath = process.env.MEITAL_E2E_RECEIPT_PATH;
  if (!envPath) return null;
  const absolute = path.resolve(envPath);
  if (isAllowedReceiptFile(absolute, receiptDir)) return absolute;
  return null;
}

test.describe("real backend receipt smoke", () => {
  test("uploads a controlled OCR receipt and reaches DB-backed UPC price proof", async ({
    page,
  }) => {
    test.setTimeout(120_000);

    const receiptInput = resolveReceiptInput();
    if (!receiptInput) {
      test.skip(
        true,
        "set MEITAL_E2E_RECEIPT_PATH to an ignored /receipts/ image for the controlled OCR proof",
      );
      return;
    }

    const health = await page.request.get("/api/health");
    expect(health.ok()).toBe(true);
    const healthBody = (await health.json()) as {
      database?: {
        configured: boolean;
        reachable: boolean;
        schemaReady: boolean;
        seedCounts?: {
          canonicalProducts: number;
          sourceProducts: number;
          storePrices: number;
        };
      };
    };
    expect(healthBody.database).toMatchObject({
      configured: true,
      reachable: true,
      schemaReady: true,
    });
    expect(healthBody.database?.seedCounts?.canonicalProducts).toBeGreaterThanOrEqual(10);
    expect(healthBody.database?.seedCounts?.sourceProducts).toBeGreaterThanOrEqual(20);
    expect(healthBody.database?.seedCounts?.storePrices).toBeGreaterThanOrEqual(18);

    await page.goto("/");
    await page.getByRole("link", { name: "העלאת קבלה" }).click();
    await page.locator('input[type="file"]').last().setInputFiles(receiptInput);
    await expect(page).toHaveURL(/\/scan\/preview$/);

    const scanResponsePromise = page.waitForResponse(
      (response) => {
        const url = new URL(response.url());
        return url.pathname === "/api/scan" && response.request().method() === "POST";
      },
      { timeout: 90_000 },
    );

    await page.getByRole("button", { name: "ניתוח" }).click();
    const scanResponse = await scanResponsePromise;
    expect(scanResponse.ok()).toBe(true);
    const scanBody = (await scanResponse.json()) as ScanResponse;
    expect(scanBody.products).toHaveLength(1);
    const matchedProduct = scanBody.products[0];
    expect(["barcode", "source_code", "active_alias"]).toContain(
      matchedProduct.matchType,
    );
    expect(matchedProduct.priceFair).toBeLessThan(matchedProduct.pricePaid);
    expect(matchedProduct.diff).toBeGreaterThan(0);
    expect(scanBody.intake).toMatchObject({
      mode: "google_vision_ocr_code_price_lines",
      ocrAttempted: true,
      evidenceStatus: "ocr_benchmark_accepted_exact_code_price_lines_only",
    });
    expect(scanBody.intake?.blockers).toEqual(
      expect.arrayContaining([
        "ocr_output_exact_code_price_lines_only",
        "live_price_comparison_first_subset_only_no_live_proof",
      ]),
    );
    expect(typeof scanBody.capabilityFlags?.activeAliasMatchingEnabled).toBe("boolean");
    expect(scanBody.capabilityFlags).toMatchObject({
      fuzzyMatchingEnabled: false,
      ocrProviderConfigured: true,
      ocrProviderExecutionAllowed: true,
      storePricesAvailable: true,
      livePriceComparisonReady: true,
    });

    await expect(page).toHaveURL(/\/chat$/, { timeout: 60_000 });
    await expect(page.getByText(/1 מוצרים/u)).toBeVisible({ timeout: 45_000 });
    await expect(page.getByText(/7 לא נמצאו/u)).toBeVisible({ timeout: 45_000 });
    await expect(page.getByText(/₪\d/u).first()).toBeVisible();

    const revealButton = page.getByRole("button", { name: "ספרי לי עוד" });
    await expect(revealButton).toBeEnabled({ timeout: 45_000 });
    await revealButton.click();

    await expect(page.getByText(matchedProduct.name)).toBeVisible({
      timeout: 45_000,
    });
    await expect(
      page.getByText(formatPrice(matchedProduct.pricePaid)).first(),
    ).toBeVisible();
    await expect(
      page.getByText(formatPrice(matchedProduct.priceFair)).first(),
    ).toBeVisible();

    const summaryButton = page.getByRole("button", { name: "לסיכום" });
    await expect(summaryButton).toBeEnabled({ timeout: 45_000 });
    await summaryButton.click();

    const shareButton = page.getByRole("button", { name: "שיתוף" });
    await expect(shareButton).toBeEnabled({ timeout: 45_000 });
    await shareButton.click();
    await expect(page).toHaveURL(/\/share$/, { timeout: 30_000 });
    await expect(page.getByText("הנה התמונה. שלחי אותה לקבוצה")).toBeVisible({
      timeout: 30_000,
    });
  });
});

function formatPrice(value: number): string {
  return `₪${value.toFixed(2)}`;
}
