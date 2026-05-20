// Screenshot every error variant we haven't yet verified.
import { chromium } from "playwright";

const BASE = "http://localhost:3000";
const OUT = "/tmp/meital-shots";

const codes = [
  "PNG_RENDER",
  "FILE_TOO_LARGE",
  "SESSION_LOST",
  "INTERNAL",
];

const browser = await chromium.launch();
const ctx = await browser.newContext({
  locale: "he-IL",
  viewport: { width: 375, height: 812 },
  deviceScaleFactor: 2,
});
const page = await ctx.newPage();

for (const code of codes) {
  await page.goto(`${BASE}/error?code=${code}`, { waitUntil: "networkidle" });
  await page.waitForTimeout(700);
  const file = `${OUT}/error-${code.toLowerCase()}__mobile.png`;
  await page.screenshot({ path: file });
  console.log(`OK   ${code} → ${file}`);
}

await browser.close();
