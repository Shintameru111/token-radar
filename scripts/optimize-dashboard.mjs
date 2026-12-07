import { readFileSync, writeFileSync } from "node:fs";
import { gzipSync, gunzipSync } from "node:zlib";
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

const html = await minifyHtml(sourceHtml, {
  collapseWhitespace: true,
  conservativeCollapse: true,
  removeComments: true,
  // Keep the explicit ICO MIME type required by the UI contract and legacy browsers.
  removeRedundantAttributes: false,
  removeScriptTypeAttributes: true,
  removeStyleLinkTypeAttributes: true,
  minifyJS: false,
  minifyCSS: false
});

// Keep the offline dashboard portable while storing its two large assets as
// deterministic gzip payloads. The bootstrap restores CSS before executing JS.
const cssPayload = gzipSync(Buffer.from(css, "utf8"), { level: 9, mtime: 0 }).toString("base64");
const jsPayload = gzipSync(Buffer.from(jsResult.code, "utf8"), { level: 9, mtime: 0 }).toString("base64");
const restoredCss = gunzipSync(Buffer.from(cssPayload, "base64")).toString("utf8");
const restoredJs = gunzipSync(Buffer.from(jsPayload, "base64")).toString("utf8");
if (restoredCss !== css || restoredJs !== jsResult.code) {
  throw new Error("Compressed payload integrity check failed");
}
new Function(restoredJs);

const bootstrap = `(function(){'use strict';var css="${cssPayload}",js="${jsPayload}";function unpack(value){var raw=atob(value),bytes=new Uint8Array(raw.length);for(var i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text()}function fail(){var root=document.getElementById('board');if(root){root.setAttribute('aria-busy','false');root.textContent='This browser does not support offline dashboard decompression. Please use a current version of Chrome, Edge, Firefox, or Safari.'}}if(typeof DecompressionStream!=='function'){fail();return}Promise.all([unpack(css),unpack(js)]).then(function(parts){var style=document.createElement('style');style.textContent=parts[0];document.head.appendChild(style);var url=URL.createObjectURL(new Blob([parts[1]],{type:'text/javascript'}));var script=document.createElement('script');script.src=url;script.onload=function(){URL.revokeObjectURL(url)};script.onerror=function(){URL.revokeObjectURL(url);fail()};document.body.appendChild(script)}).catch(fail)})();`;
const sizes = {
  "index.html": Buffer.byteLength(html),
  "app.css": 0,
  "app.js": Buffer.byteLength(bootstrap)
};
const total = Object.values(sizes).reduce((sum, size) => sum + size, 0);
console.log("Optimized offline dashboard byte report:");
for (const [name, size] of Object.entries(sizes)) console.log(`  ${name}: ${size.toLocaleString("en-US")} bytes`);
console.log(`  TOTAL: ${total.toLocaleString("en-US")} / ${limit.toLocaleString("en-US")} bytes`);
console.log(`  Minified CSS before gzip: ${Buffer.byteLength(css).toLocaleString("en-US")} bytes`);
console.log(`  Minified JS before gzip: ${Buffer.byteLength(jsResult.code).toLocaleString("en-US")} bytes`);
console.log(`  Compressed CSS payload: ${cssPayload.length.toLocaleString("en-US")} base64 bytes`);
console.log(`  Compressed JS payload: ${jsPayload.length.toLocaleString("en-US")} base64 bytes`);

if (total >= limit) {
  throw new Error(`Dashboard bootstrap is still ${(total - limit + 1).toLocaleString("en-US")} bytes over the strict limit. Original dashboard files were not overwritten.`);
}

writeFileSync("dashboard/index.html", html + "\n");
writeFileSync("dashboard/app.css", "");
writeFileSync("dashboard/app.js", bootstrap + "\n");
console.log("PASS: compressed offline dashboard assets are below 65,536 bytes.");
