import { readdirSync, rmSync } from "node:fs";
import { defineConfig, type Plugin } from "vite";

// Content Security Policy for the built site only (the dev server needs inline scripts for hot reload).
const csp = (): Plugin => ({
  name: "csp", apply: "build",
  transformIndexHtml: html => html.replace("<head>",
    `<head>\n  <meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; media-src 'self' blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'">`),
});
export default defineConfig({ base: "./", plugins: [{
    // public/ is copied into the build, so take the private recordings back out: a build may be put on a public website
    name: "leave-out-recordings", apply: "build", closeBundle() { try { for (const f of readdirSync("dist/loops")) if (f.endsWith(".wav")) rmSync(`dist/loops/${f}`); } catch { /* no recordings */ } },
  }, csp()], build: { target: "es2022" }, test: { include: ["tests/**/*.test.ts"] } });
