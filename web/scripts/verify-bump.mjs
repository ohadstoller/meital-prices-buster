// Verify the chat reveal is smooth (no double-render / scroll bump).
// Records a video of the intro → progressive → summary flow, also samples
// rapid frames during the second reveal so we can inspect the transition.
//
// Outputs:
//   /tmp/meital-shots/bump-check/reveal.webm          (full video)
//   /tmp/meital-shots/bump-check/frame-NNNN.png       (10 fast frames during reveal)
//
// Usage: node scripts/verify-bump.mjs

import { chromium } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const BASE = "http://localhost:3000";
const OUT = "/tmp/meital-shots/bump-check";
await mkdir(OUT, { recursive: true });

const PNG_BYTES = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64"
);
const tmpUpload = join(tmpdir(), "meital-fake.png");
await writeFile(tmpUpload, PNG_BYTES);

const browser = await chromium.launch();
const ctx = await browser.newContext({
  locale: "he-IL",
  viewport: { width: 375, height: 812 },
  deviceScaleFactor: 2,
  recordVideo: { dir: OUT, size: { width: 375, height: 812 } },
});
const page = await ctx.newPage();

// Walk to /chat with a real session.
await page.goto(`${BASE}/scan`, { waitUntil: "networkidle" });
await page.locator('input[type="file"]').first().setInputFiles(tmpUpload);
await page.waitForURL("**/scan/preview", { timeout: 5000 });
await page.getByRole("button", { name: /ניתוח/ }).click();
await page.waitForURL("**/chat", { timeout: 10000 });
// Let intro fully reveal.
await page.waitForTimeout(7500);

// Now press "ספרי לי עוד" — this triggers progressive reveal of 2 products.
// We capture 10 rapid frames over ~6s spanning the reveal.
await page.getByRole("button", { name: /ספרי לי עוד/ }).first().click();

const frames = 14;
const intervalMs = 500;
for (let i = 0; i < frames; i++) {
  const f = `${OUT}/frame-${String(i).padStart(4, "0")}.png`;
  await page.screenshot({ path: f, fullPage: false });
  await page.waitForTimeout(intervalMs);
}

// Continue to summary to verify the long-form reveal too.
const skip = page.getByRole("button", { name: /דלגי לסיכום/ });
if (await skip.count()) {
  await skip.first().click();
  await page.waitForTimeout(6000);
}

await ctx.close();
await browser.close();

console.log(`Frames + video saved to ${OUT}`);
