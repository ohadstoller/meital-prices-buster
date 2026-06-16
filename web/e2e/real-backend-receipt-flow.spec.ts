import {
  existsSync,
  lstatSync,
  readdirSync,
  realpathSync,
  statSync,
} from "node:fs";
import path from "node:path";
import { expect, test } from "playwright/test";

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
  if (envPath) {
    const absolute = path.resolve(envPath);
    if (isAllowedReceiptFile(absolute, receiptDir)) return absolute;
  }

  if (!existsSync(receiptDir)) return null;

  const candidates = readdirSync(receiptDir)
    .filter((entry) => IMAGE_EXTENSIONS.has(path.extname(entry).toLowerCase()))
    .sort();

  for (const candidate of candidates) {
    const absolute = path.join(receiptDir, candidate);
    if (isAllowedReceiptFile(absolute, receiptDir)) return absolute;
  }
  return null;
}

test.describe("real backend receipt smoke", () => {
  test("uploads a local receipt and reaches DB-backed MVP proof chat", async ({
    page,
  }) => {
    const receiptInput = resolveReceiptInput();
    if (!receiptInput) {
      test.skip(
        true,
        "local receipt image missing; set MEITAL_E2E_RECEIPT_PATH or add an ignored /receipts/ sample",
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
      };
    };
    expect(healthBody.database).toMatchObject({
      configured: true,
      reachable: true,
      schemaReady: true,
    });

    await page.goto("/");
    await page.getByRole("link", { name: "העלאת קבלה" }).click();
    await page.locator('input[type="file"]').last().setInputFiles(receiptInput);
    await expect(page).toHaveURL(/\/scan\/preview$/);

    await page.getByRole("button", { name: "ניתוח" }).click();
    await expect(page).toHaveURL(/\/chat$/, { timeout: 20_000 });
    await expect(page.getByText("MVP proof receipt")).toBeVisible({
      timeout: 30_000,
    });
    await expect(page.getByText("5 מוצרים")).toBeVisible();
    await expect(page.getByText(/₪\d/u).first()).toBeVisible();

    const revealButton = page.getByRole("button", { name: "גלי לי הכל" });
    await expect(revealButton).toBeEnabled({ timeout: 30_000 });
    await revealButton.click();

    await expect(page.getByText("חלב תנובה 3% 1 ליטר")).toBeVisible({
      timeout: 30_000,
    });
  });
});
