import { createRequire } from "node:module"; import { pathToFileURL } from "node:url";
const require = createRequire(import.meta.url); const { chromium } = require("/opt/node-tools/node_modules/playwright");
const [stage, out] = process.argv.slice(2);
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 2 });
await p.goto(pathToFileURL(stage).href); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(400);
await p.evaluate(() => { scene("app"); document.querySelector("#cap").style.display = "none"; });
for (const v of ["v-home", "v-events", "v-prayer", "v-care", "v-week"]) {
  await p.evaluate((id) => view(id), v); await p.waitForTimeout(500);
  await (await p.$(".screen")).screenshot({ path: `${out}/${v}.png` });
}
await b.close();
