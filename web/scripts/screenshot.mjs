// Screenshot every route at iPhone, tablet, and desktop viewports.
// Walks the actual user flow so session-gated screens (preview, chat, share)
// can be captured with real state.
//
// Usage: pnpm exec node scripts/screenshot.mjs [base_url] [out_dir]

import { chromium } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const BASE = process.argv[2] ?? "http://localhost:3000";
const OUT = process.argv[3] ?? "/tmp/meital-shots";

const viewports = [
  { name: "mobile", width: 375, height: 812 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "desktop", width: 1280, height: 800 },
];

await mkdir(OUT, { recursive: true });

// Minimal 1×1 PNG payload for the upload step.
const PNG_BYTES = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64"
);
const tmpUpload = join(tmpdir(), "meital-fake-receipt.png");
await writeFile(tmpUpload, PNG_BYTES);

const browser = await chromium.launch();
const results = [];

async function shot(page, label, vpName) {
  const file = `${OUT}/${label}__${vpName}.png`;
  // Brief pause so motion entrances settle.
  await page.waitForTimeout(900);
  await page.screenshot({ path: file, fullPage: false });
  results.push({ label, vpName, file, ok: true });
  return file;
}

for (const vp of viewports) {
  const ctx = await browser.newContext({
    locale: "he-IL",
    viewport: { width: vp.width, height: vp.height },
    deviceScaleFactor: 2,
  });
  const page = await ctx.newPage();

  // ── A. Landing ─────────────────────────────────────────────────────────
  await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
  await shot(page, "landing", vp.name);

  // ── B. Upload picker ───────────────────────────────────────────────────
  await page.goto(`${BASE}/scan`, { waitUntil: "networkidle" });
  await shot(page, "upload", vp.name);

  // ── C. Preview — upload a file via the hidden input ────────────────────
  // The camera input has accept="image/*" + capture="environment" so we
  // target the first hidden file input.
  const fileInput = page.locator('input[type="file"]').first();
  await fileInput.setInputFiles(tmpUpload);
  await page.waitForURL("**/scan/preview", { timeout: 5000 });
  await shot(page, "preview", vp.name);

  // ── D. Processing — click ניתוח, screenshot before redirect to /chat ──
  const analyseBtn = page.getByRole("button", { name: /ניתוח/ });
  await analyseBtn.click();
  await page.waitForURL("**/scan/processing", { timeout: 5000 });
  // Capture during the active processing step (MSW delays scan by 1500ms).
  await page.waitForTimeout(500);
  await shot(page, "processing", vp.name);

  // ── E. Chat (intro phase) ───────────────────────────────────────────────
  await page.waitForURL("**/chat", { timeout: 8000 });
  // Wait for the intro sequence to settle so the summary card is visible.
  await page.waitForTimeout(7000);
  await shot(page, "chat-intro", vp.name);

  // ── F. Chat (progressive — first reveal page) ───────────────────────────
  const introCta = page.getByRole("button", { name: /גלי לי הכל/ });
  if ((await introCta.count()) > 0) {
    await introCta.first().click();
    // The progressive page reveals 2 products with insights — give the
    // typing/sequence time to finish.
    await page.waitForTimeout(10000);
    await shot(page, "chat-progressive", vp.name);
  }

  // ── G. Chat (summary) ──────────────────────────────────────────────────
  const skipBtn = page.getByRole("button", { name: /דלגי לסיכום/ });
  if ((await skipBtn.count()) > 0) {
    await skipBtn.first().click();
    await page.waitForTimeout(6000);
    await shot(page, "chat-summary", vp.name);
  }

  // ── H. Share ───────────────────────────────────────────────────────────
  const shareBtn = page.getByRole("button", { name: /שתפי את זה/ });
  if ((await shareBtn.count()) > 0) {
    await shareBtn.first().click();
    await page.waitForURL("**/share", { timeout: 6000 });
    await page.waitForTimeout(2500);
    await shot(page, "share-inline", vp.name);

    // Open the share bottom-sheet.
    const wappBtn = page.getByRole("button", { name: /וואטסאפ/ });
    if ((await wappBtn.count()) > 0) {
      await wappBtn.first().click();
      await page.waitForTimeout(800);
      await shot(page, "share-sheet", vp.name);
    }
  }

  // ── I. Error screens ───────────────────────────────────────────────────
  for (const code of ["BAD_PHOTO", "NO_PRODUCTS", "OFFLINE", "RATE_LIMITED"]) {
    await page.goto(`${BASE}/error?code=${code}`, { waitUntil: "networkidle" });
    await shot(page, `error-${code.toLowerCase()}`, vp.name);
  }

  await ctx.close();
}

await browser.close();

for (const r of results) {
  const tag = r.ok ? "OK " : "ERR";
  console.log(`${tag}  [${r.vpName}] ${r.label}  →  ${r.file}`);
}
