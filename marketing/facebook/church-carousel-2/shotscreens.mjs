import { createRequire } from "node:module"; import { pathToFileURL } from "node:url";
const require = createRequire(import.meta.url); const { chromium } = require("/opt/node-tools/node_modules/playwright");
const [html, out] = process.argv.slice(2);
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 400, height: 900 }, deviceScaleFactor: 4 });
await p.goto(pathToFileURL(html).href); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(500);
for (const el of await p.$$(".screen")) { const id = await el.getAttribute("id"); await el.screenshot({ path: `${out}/${id}.png` }); }
await b.close();
