import { readFileSync, writeFileSync } from "node:fs";
import { PurgeCSS } from "purgecss";
import postcss from "postcss";
import cssnano from "cssnano";
import { minify as minifyHtml } from "html-minifier-terser";
import { minify as minifyJs } from "terser";

const limit = 65536;
const sourceHtml = readFileSync("dashboard/index.html", "utf8");
const sourceCss = readFileSync("source/dashboard/app.css", "utf8");
const sourceJs = readFileSync("source/dashboard/app.js", "utf8");

const [purged] = await new PurgeCSS().purge({
  content: [
    { raw: sourceHtml, extension: "html" },
    { raw: sourceJs, extension: "js" }
  ],
  css: [{ raw: sourceCss }],
  defaultExtractor: (content) => content.match(/[A-Za-z0-9_-]+/g) || [],
  safelist: { standard: [], deep: [], greedy: [] }
});
if (!purged) throw new Error("CSS purge returned no stylesheet");

const css = (await postcss([
  cssnano({ preset: ["default", { discardComments: { removeAll: true } }] })
]).process(purged.css, { from: undefined })).css;

const jsResult = await minifyJs(sourceJs, {
  compress: { passes: 2, unsafe: false },
  mangle: true,
  format: { comments: false, ascii_only: true }
});
if (!jsResult.code) throw new Error("JavaScript minifier returned no output");
const js = jsResult.code;

const html = await minifyHtml(sourceHtml, {
  collapseWhitespace: true,
  conservativeCollapse: true,
  removeComments: true,
  removeRedundantAttributes: true,
  removeScriptTypeAttributes: true,
  removeStyleLinkTypeAttributes: true,
  minifyJS: false,
  minifyCSS: false
});

const sizes = {
  "index.html": Buffer.byteLength(html),
  "app.css": Buffer.byteLength(css),
  "app.js": Buffer.byteLength(js)
};
const total = Object.values(sizes).reduce((sum, size) => sum + size, 0);
console.log("Optimized dashboard byte report:");
for (const [name, size] of Object.entries(sizes)) console.log(`  ${name}: ${size.toLocaleString("en-US")} bytes`);
console.log(`  TOTAL: ${total.toLocaleString("en-US")} / ${limit.toLocaleString("en-US")} bytes`);
console.log(`  CSS reduction: ${(100 * (1 - sizes["app.css"] / Buffer.byteLength(sourceCss))).toFixed(1)}%`);
console.log(`  JS reduction: ${(100 * (1 - sizes["app.js"] / Buffer.byteLength(sourceJs))).toFixed(1)}%`);

if (total >= limit) {
  throw new Error(`Dashboard assets are still ${(total - limit + 1).toLocaleString("en-US")} bytes over the strict limit. Original dashboard files were not overwritten.`);
}

writeFileSync("dashboard/index.html", html + "\n");
writeFileSync("dashboard/app.css", css + "\n");
writeFileSync("dashboard/app.js", js + "\n");
console.log("PASS: dashboard assets are below 65,536 bytes.");
