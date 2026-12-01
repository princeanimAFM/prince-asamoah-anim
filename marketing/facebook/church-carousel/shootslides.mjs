import { createRequire } from "node:module"; import { pathToFileURL } from "node:url";
const require = createRequire(import.meta.url); const { chromium } = require("/opt/node-tools/node_modules/playwright");
const [html, outDir, n] = process.argv.slice(2);
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1080, height: 1350 } });
await p.goto(pathToFileURL(html).href); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(600);
for (let i = 1; i <= +n; i++) await (await p.$(`#s${i}`)).screenshot({ path: `${outDir}/slide-${String(i).padStart(2, "0")}.png` });
await b.close();
