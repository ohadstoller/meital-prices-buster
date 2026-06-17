// Verify: if the user scrolls up while the chat is revealing, the page does
// NOT yank them back to the bottom on the next reveal.
//
// Strategy: walk to /chat, wait for intro to mostly settle, scroll the chat
// pad up by 300px, then take screenshots over the next few seconds. If the
// fix is working, the scrollTop value stays put.
//
// Usage: node scripts/verify-stick-to-bottom.mjs

import { chromium } from "playwright";
import { writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const BASE = "http://localhost:3000";
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64"
);
const tmpFile = join(tmpdir(), "meital-fake.png");
await writeFile(tmpFile, PNG);

const browser = await chromium.launch();
const ctx = await browser.newContext({
  locale: "he-IL",
  viewport: { width: 375, height: 812 },
  deviceScaleFactor: 2,
});
const page = await ctx.newPage();

await page.goto(`${BASE}/scan`, { waitUntil: "networkidle" });
await page.locator('input[type="file"]').first().setInputFiles(tmpFile);
await page.waitForURL("**/scan/preview");
await page.getByRole("button", { name: /ניתוח/ }).click();
await page.waitForURL("**/chat");

// Wait for intro to mostly land — the summary card should be visible.
await page.waitForTimeout(9000);

// Press CTA to start progressive reveal (more typing & messages come in).
await page.getByRole("button", { name: /ספרי לי עוד/ }).first().click();

// Wait until the chat pad has enough content to actually scroll. Otherwise
// scrollTop stays clamped at 0 and we can't test the freeze behavior.
await page
  .locator("div.scroll-hide")
  .first()
  .evaluate(async (el) => {
    const start = Date.now();
    while (Date.now() - start < 25000) {
      if (el.scrollHeight > el.clientHeight + 200) return;
      await new Promise((r) => setTimeout(r, 250));
    }
  });

// Grab the chat ScrollPad. It uniquely has the .scroll-hide class with an
// overflow-y-auto computed style.
const padHandle = await page.evaluateHandle(() => {
  const els = document.querySelectorAll("div.scroll-hide");
  for (const el of els) {
    if (getComputedStyle(el).overflowY === "auto") return el;
  }
  return null;
});

if (!padHandle) {
  console.error("FAIL · couldn't locate scroll pad");
  process.exit(1);
}

// Snapshot 1: current scroll (should be ~at bottom)
const before = await padHandle.evaluate((el) => ({
  scrollTop: el.scrollTop,
  scrollHeight: el.scrollHeight,
  clientHeight: el.clientHeight,
}));
console.log("BEFORE scroll-up:", before);

// Scroll up by 300px to simulate user reading.
await padHandle.evaluate((el) => {
  el.scrollTo({ top: Math.max(0, el.scrollTop - 300), behavior: "auto" });
});
await page.waitForTimeout(150);

const justAfterUp = await padHandle.evaluate((el) => el.scrollTop);
console.log("Just after user scroll up:", justAfterUp);

// Now wait through more reveals — typing + new messages should NOT yank us.
const samples = [];
for (let i = 0; i < 6; i++) {
  await page.waitForTimeout(1500);
  const sample = await padHandle.evaluate((el) => ({
    scrollTop: el.scrollTop,
    scrollHeight: el.scrollHeight,
    diffFromBottom: el.scrollHeight - el.scrollTop - el.clientHeight,
  }));
  samples.push(sample);
  console.log(`t+${(i + 1) * 1.5}s  scrollTop=${sample.scrollTop}  diff=${sample.diffFromBottom}`);
}

// Verdict.
const finalDiff = samples[samples.length - 1].diffFromBottom;
if (finalDiff > 100) {
  console.log("\nPASS · stayed scrolled up (diffFromBottom = " + finalDiff + ")");
} else {
  console.log("\nFAIL · got dragged back to bottom (diffFromBottom = " + finalDiff + ")");
  process.exit(1);
}

await browser.close();
