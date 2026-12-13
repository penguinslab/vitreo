// Starts the playground, screenshots each state with Playwright, and fails on console errors.
// Output: <repo>/.verify/react/*.png
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, "..", "..", "..", ".verify", "react");
mkdirSync(out, { recursive: true });

const server = await createServer({ configFile: join(here, "vite.config.ts"), logLevel: "warn" });
await server.listen();
const base = server.resolvedUrls.local[0];

// --enable-blink-features=CanvasDrawElement turns on HTML-in-Canvas refraction where the browser has it.
const refraction = process.argv.includes("--refraction");
const browser = await chromium.launch({ args: refraction ? ["--enable-blink-features=CanvasDrawElement"] : [] });

const SHOTS = [
  { name: "page-dark", query: "", scroll: true },
  { name: "page-light", query: "theme=light", scroll: true },
  { name: "modal", query: "open=modal" },
  { name: "sheet", query: "open=sheet" },
  { name: "confirm", query: "open=confirm" },
  { name: "datepicker", query: "", click: "button:has-text('Inline DatePicker')" },
  { name: "datefield", query: "", click: "button[aria-label^='Due:']" },
  { name: "menu", query: "", click: "button:has-text('More')" },
  { name: "select", query: "", click: "button[aria-label='Plan: Basic']" },
  { name: "mobile-dark", query: "", viewport: { width: 390, height: 844 }, scroll: true },
];

const errors = [];
for (const shot of SHOTS) {
  const context = await browser.newContext({ viewport: shot.viewport ?? { width: 1280, height: 900 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`${shot.name}: ${m.text()}`);
  });
  page.on("pageerror", (e) => errors.push(`${shot.name}: ${e.message}`));
  await page.goto(`${base}?${shot.query}`, { waitUntil: "networkidle" });
  if (shot.scrollTo) await page.locator(shot.scrollTo).first().scrollIntoViewIfNeeded();
  if (shot.click) {
    const el = page.locator(shot.click).first();
    await el.scrollIntoViewIfNeeded();
    await el.click();
  }
  await page.waitForTimeout(700); // springs settle
  if (shot.scroll) {
    // The page scrolls inside <main> (the stage), so step through it viewport by viewport.
    for (let i = 0; ; i++) {
      const file = join(out, `${shot.name}-${i + 1}.png`);
      await page.screenshot({ path: file });
      console.log(file);
      const more = await page.evaluate(() => {
        const m = document.querySelector("main");
        if (!m || m.scrollTop + m.clientHeight >= m.scrollHeight - 1) return false;
        m.scrollTop += m.clientHeight - 80;
        return true;
      });
      if (!more || i > 8) break;
      await page.waitForTimeout(400);
    }
  } else {
    const file = join(out, `${shot.name}.png`);
    await page.screenshot({ path: file });
    console.log(file);
  }
  await context.close();
}

await browser.close();
await server.close();
if (errors.length) {
  console.error(`console errors:\n${errors.join("\n")}`);
  process.exit(1);
}
console.log("no console errors");
