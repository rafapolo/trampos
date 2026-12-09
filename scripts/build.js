#!/usr/bin/env bun
// Build (molde: swissviz): index.html com CSS e JS locais embutidos e minificados → dist/,
// mais sw.js com o cache nomeado pelo commit, dados/ e a página /tour/.
import { minify } from "html-minifier-terser";
import { cpSync, copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "fs";
import { join } from "path";

const RAIZ = new URL("..", import.meta.url).pathname;
const DIST = join(RAIZ, "dist");
rmSync(DIST, { recursive: true, force: true });
mkdirSync(DIST, { recursive: true });
const le = (f) => readFileSync(join(RAIZ, f), "utf-8");

// 1. embute os <link rel=stylesheet> e <script src> locais (os de CDN ficam como estão)
let html = le("index.html")
  .replace(/<link rel="stylesheet" href="(?!https?:)([^"]+)">/g, (_, f) => `<style>${le(f)}</style>`)
  .replace(/<script src="(?!https?:)([^"]+)"><\/script>/g, (_, f) => `<script>${le(f).replace(/<\/script/g, "<\\/script")}</script>`);

const min = await minify(html, {
  collapseWhitespace: true, removeComments: true, removeRedundantAttributes: true,
  removeScriptTypeAttributes: true, removeStyleLinkTypeAttributes: true, useShortDoctype: true,
  minifyCSS: true, minifyJS: { compress: { passes: 2 }, mangle: true, format: { comments: false } },
  sortAttributes: true,
});
writeFileSync(join(DIST, "index.html"), min);

// 2. service worker com o cache nomeado pelo commit: deploy novo troca o sw e apaga os caches velhos
const sha = (process.env.GITHUB_SHA || Bun.spawnSync(["git", "rev-parse", "HEAD"], { cwd: RAIZ }).stdout.toString().trim() || "dev").slice(0, 8);
const sw = le("sw.js").replace(/^const V = '[^']*';/m, `const V = 'trampos-${sha}';`);
if (!sw.includes(`trampos-${sha}`)) throw new Error("sw.js: nome do cache não encontrado");
writeFileSync(join(DIST, "sw.js"), sw);

// 3. dados e estáticos
cpSync(join(RAIZ, "dados"), join(DIST, "dados"), { recursive: true });
cpSync(join(RAIZ, "tour"), join(DIST, "tour"), { recursive: true });
for (const f of ["og.jpg", "og-tour.jpg", "favicon.svg", "apple-touch-icon.png"]) if (existsSync(join(RAIZ, f))) copyFileSync(join(RAIZ, f), join(DIST, f));

const ant = statSync(join(RAIZ, "index.html")).size + ["app.css", "tour.css", "canto.css", "som.js", "tour.js", "tour-trampos.js", "app.js"].reduce((s, f) => s + statSync(join(RAIZ, f)).size, 0);
const dep = statSync(join(DIST, "index.html")).size;
console.log(`index.html + css + js: ${(ant / 1024).toFixed(1)} KB → ${(dep / 1024).toFixed(1)} KB (−${(100 * (1 - dep / ant)).toFixed(1)}%), cache trampos-${sha}`);
