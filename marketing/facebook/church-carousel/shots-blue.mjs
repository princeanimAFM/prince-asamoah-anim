import { createRequire } from "node:module"; import { pathToFileURL } from "node:url";
const require = createRequire(import.meta.url); const { chromium } = require("/opt/node-tools/node_modules/playwright");
const [stage, out] = process.argv.slice(2);
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 2 });
await p.goto(pathToFileURL(stage).href); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(400);
await p.evaluate(() => {
  scene("app"); document.querySelector("#cap").style.display = "none";
  // keep sample names neutral (no country hints) for the carousel
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) { const n = walker.currentNode; n.nodeValue = n.nodeValue.replace(/Kwesi D\./g, "James D.").replace(/Kofi/g, "Tom"); }
  const c = document.querySelector("#v-post .compose"); if (c) c.textContent = "Sunday service starts at 10am this week. Stay for lunch, and bring a friend! 🙏";
  document.querySelectorAll(".wk div").forEach((d) => d.classList.add("show")); const h = document.querySelector("#heart"); if (h) h.classList.add("show");
});
for (const v of ["v-home", "v-events", "v-care", "v-post", "v-sermons", "v-prayer", "v-serve", "v-week", "v-visit"]) {
  await p.evaluate((id) => view(id), v); await p.waitForTimeout(500);
  await (await p.$(".screen")).screenshot({ path: `${out}/${v}.png` });
}
await b.close();
