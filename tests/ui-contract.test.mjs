import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const app = read("../dashboard/app.js");
const css = read("../dashboard/app.css");
const version = app.match(/var APP_VERSION = '([^']+)'/)?.[1];

test("both entry points use the same displayed app and asset version", () => {
  assert.ok(version, "dashboard must declare APP_VERSION");
  for (const path of ["../index.html", "../dashboard/index.html"]) {
    const html = read(path);
    const cssVersion = html.match(/href="(?:dashboard\\/)?app\\.css\\?v=([^"]+)"/)?.[1];
    const jsVersion = html.match(/src="(?:dashboard\\/)?app\\.js\\?v=([^"]+)"/)?.[1];
    assert.equal(cssVersion, version, `${path} CSS cache version`);
    assert.equal(jsVersion, version, `${path} JS cache version`);
    assert.ok(html.includes("resignal-logo.png?v="), `${path} must use the official ReSignal favicon`);
  }
});

test("sidebar uses the supplied ReSignal logo asset", () => {
  assert.ok(app.includes("new URL('../assets/resignal-logo.png'"));
});

test("Feedback & Privacy heading aligns with the unchanged action inset on desktop and mobile", () => {
  assert.match(css, /\\.page-help \\.help-panel:last-child > \\.panel-head\\s*\\{\\s*padding-left:\\s*36px !important;/);
  assert.match(css, /\\.page-help \\.feedback-content\\s*\\{[^}]*padding-left:\\s*36px !important;/s);
  assert.match(css, /@media \\(max-width: 640px\\)\\s*\\{\\s*\\.page-help \\.help-panel:last-child > \\.panel-head\\s*\\{\\s*padding-left:\\s*16px !important;/);
});
